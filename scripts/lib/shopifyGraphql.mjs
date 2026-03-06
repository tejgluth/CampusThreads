import crypto from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";

function redactUrl(url) {
  try {
    const u = new URL(url);
    // Keep host + path only (avoid leaking query params if they ever include secrets)
    return `${u.origin}${u.pathname}`;
  } catch {
    return "<invalid-url>";
  }
}

function nonEmpty(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function getRequiredEnv(name) {
  const v = process.env[name];
  if (!nonEmpty(v)) throw new Error(`Missing required env var: ${name}`);
  return v.trim();
}

function normalizeStoreDomain(raw) {
  const v = raw.trim();
  const withProto = /^https?:\/\//i.test(v) ? v : `https://${v}`;
  const u = new URL(withProto);
  u.hash = "";
  u.search = "";
  u.pathname = "/";
  return u.toString();
}

function jitter(ms) {
  const delta = Math.floor(ms * 0.2);
  return ms + (Math.floor(Math.random() * (2 * delta + 1)) - delta);
}

async function fetchWithRetry(url, init, { retries = 5 } = {}) {
  let attempt = 0;
  while (true) {
    const res = await fetch(url, init);
    if (res.ok) return res;

    const retryable = res.status === 429 || (res.status >= 500 && res.status <= 599);
    if (!retryable || attempt >= retries) return res;

    const backoffMs = jitter(Math.min(10_000, 300 * 2 ** attempt));
    await sleep(backoffMs);
    attempt += 1;
  }
}

export function getShopifyEndpoint({
  storeDomain = process.env.SHOPIFY_STORE_DOMAIN,
  apiVersion = process.env.SHOPIFY_API_VERSION ?? "2026-01",
} = {}) {
  if (!nonEmpty(storeDomain)) throw new Error("Missing SHOPIFY_STORE_DOMAIN");
  const base = normalizeStoreDomain(storeDomain);
  return new URL(`/api/${apiVersion}/graphql.json`, base).toString();
}

export async function shopifyGraphql({
  query,
  variables,
  operationName,
  storeDomain,
  apiVersion,
  token,
  retries = 5,
}) {
  if (!nonEmpty(query)) throw new Error("shopifyGraphql: query is required");

  const endpoint = getShopifyEndpoint({ storeDomain, apiVersion });
  const accessToken = nonEmpty(token) ? token.trim() : getRequiredEnv("SHOPIFY_STOREFRONT_TOKEN");

  const body = JSON.stringify({ query, variables, operationName });
  const res = await fetchWithRetry(
    endpoint,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Shopify-Storefront-Access-Token": accessToken,
      },
      body,
    },
    { retries },
  );

  const requestId =
    res.headers.get("x-request-id") ??
    res.headers.get("x-shopify-request-id") ??
    res.headers.get("x-shopify-api-request-id");

  const text = await res.text();
  let payload;
  try {
    payload = JSON.parse(text);
  } catch (err) {
    const info = [
      `Shopify GraphQL returned non-JSON.`,
      `status=${res.status}`,
      requestId ? `requestId=${requestId}` : null,
      `endpoint=${redactUrl(endpoint)}`,
      `bodySample=${JSON.stringify(text.slice(0, 200))}`,
    ]
      .filter(Boolean)
      .join(" ");
    throw new Error(info, { cause: err });
  }

  if (!res.ok) {
    const hint =
      res.status === 401
        ? `hint=Invalid Storefront token or Storefront API not enabled. Ensure you're using a Storefront API access token (not an Admin API token) and that it belongs to this store.`
        : null;
    const msg = [
      `Shopify GraphQL request failed.`,
      `status=${res.status}`,
      requestId ? `requestId=${requestId}` : null,
      `endpoint=${redactUrl(endpoint)}`,
      hint,
      payload?.errors ? `errors=${JSON.stringify(payload.errors)}` : null,
    ]
      .filter(Boolean)
      .join(" ");
    throw new Error(msg);
  }

  if (payload?.errors?.length) {
    const msg = [
      `Shopify GraphQL responded with errors.`,
      requestId ? `requestId=${requestId}` : null,
      `endpoint=${redactUrl(endpoint)}`,
      `errors=${JSON.stringify(payload.errors)}`,
    ]
      .filter(Boolean)
      .join(" ");
    throw new Error(msg);
  }

  return payload.data;
}

export async function paginateConnection({
  pageSize = 100,
  fetchPage,
  getConnection,
  label = "connection",
}) {
  if (typeof fetchPage !== "function") throw new Error("paginateConnection: fetchPage is required");
  if (typeof getConnection !== "function")
    throw new Error("paginateConnection: getConnection is required");

  const nodes = [];
  let after = null;
  let page = 0;

  while (true) {
    page += 1;
    const data = await fetchPage({ first: pageSize, after });
    const conn = getConnection(data);
    if (!conn?.edges || !conn?.pageInfo) {
      throw new Error(`paginateConnection(${label}): missing edges/pageInfo on page ${page}`);
    }

    for (const edge of conn.edges) {
      if (edge?.node) nodes.push(edge.node);
    }

    if (!conn.pageInfo.hasNextPage) break;
    after = conn.pageInfo.endCursor;
    if (!after) throw new Error(`paginateConnection(${label}): missing endCursor on page ${page}`);
  }

  return nodes;
}

export function sha256Hex(input) {
  return crypto.createHash("sha256").update(input).digest("hex");
}
