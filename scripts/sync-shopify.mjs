import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { shopifyGraphql, paginateConnection, sha256Hex } from "./lib/shopifyGraphql.mjs";

const ROOT = process.cwd();
const REF_DIR = path.join(ROOT, "reference", "shopify-export");
const PUBLIC_MEDIA_DIR = path.join(ROOT, "public", "shopify-media");
const PUBLIC_DATA_DIR = path.join(ROOT, "public", "shopify-data");

const MENU_HANDLES = [
  "main-menu",
  "main",
  "header",
  "navigation",
  "primary",
  "footer",
  "footer-menu",
  "secondary",
  "top",
];

function nowIso() {
  return new Date().toISOString();
}

function nonEmpty(value) {
  return typeof value === "string" && value.trim().length > 0;
}

async function fileExists(p) {
  try {
    await stat(p);
    return true;
  } catch {
    return false;
  }
}

async function ensureDir(dir) {
  await mkdir(dir, { recursive: true });
}

async function writeJson(filePath, data) {
  await ensureDir(path.dirname(filePath));
  await writeFile(filePath, JSON.stringify(data, null, 2) + "\n", "utf8");
}

function parseDotenv(contents) {
  const out = {};
  for (const rawLine of contents.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (!key) continue;
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    out[key] = value;
  }
  return out;
}

async function loadEnvFileIfPresent(filePath) {
  if (!(await fileExists(filePath))) return;
  const contents = await readFile(filePath, "utf8");
  const parsed = parseDotenv(contents);
  for (const [k, v] of Object.entries(parsed)) {
    if (process.env[k] == null) process.env[k] = v;
  }
}

function getRequiredEnv(name) {
  const v = process.env[name];
  if (!nonEmpty(v)) throw new Error(`Missing required env var: ${name}`);
  return v.trim();
}

function getApiVersion() {
  return (process.env.SHOPIFY_API_VERSION ?? "2026-01").trim();
}

function getStoreDomain() {
  return getRequiredEnv("SHOPIFY_STORE_DOMAIN");
}

function getToken() {
  return getRequiredEnv("SHOPIFY_STOREFRONT_TOKEN");
}

function flattenConnection(conn) {
  if (!conn?.edges) return [];
  return conn.edges.map((e) => e?.node).filter(Boolean);
}

function imageContentTypeToExt(contentType) {
  const ct = (contentType ?? "").split(";")[0].trim().toLowerCase();
  switch (ct) {
    case "image/jpeg":
    case "image/jpg":
      return "jpg";
    case "image/png":
      return "png";
    case "image/webp":
      return "webp";
    case "image/avif":
      return "avif";
    case "image/gif":
      return "gif";
    case "image/svg+xml":
      return "svg";
    default:
      return null;
  }
}

function urlExtFallback(url) {
  try {
    const u = new URL(url);
    const ext = path.extname(u.pathname);
    if (!ext) return null;
    const clean = ext.slice(1).toLowerCase();
    if (!/^[a-z0-9]{1,8}$/.test(clean)) return null;
    return clean;
  } catch {
    return null;
  }
}

function normalizeStoreOrigin(storeDomain) {
  const u = new URL(storeDomain);
  u.hash = "";
  u.search = "";
  u.pathname = "/";
  return u.toString();
}

function decodeUrlEntities(raw) {
  // Shopify HTML commonly encodes query params as `&amp;`.
  return String(raw).replaceAll("&amp;", "&");
}

function normalizeWeirdProtocolSlashes(url) {
  // Shopify sometimes emits `https:////cdn.shopify.com/...` in page bodies.
  return url.replace(/^(https?:)\/{3,}/i, "$1//");
}

function normalizeMediaUrl(raw, { storeOrigin }) {
  if (!nonEmpty(raw)) return null;
  const decoded = normalizeWeirdProtocolSlashes(decodeUrlEntities(raw.trim()));

  if (decoded.startsWith("//")) return `https:${decoded}`;
  if (decoded.startsWith("/")) return new URL(decoded, storeOrigin).toString();
  if (/^https?:\/\//i.test(decoded)) return decoded;
  return null;
}

function stripTransformQueryParams(urlString) {
  try {
    const u = new URL(urlString);
    for (const key of ["width", "height", "crop", "format", "pad_color", "quality"]) {
      u.searchParams.delete(key);
    }
    return u.toString();
  } catch {
    return urlString;
  }
}

function localizeStoreUrl(urlString, { storeOrigin }) {
  if (!nonEmpty(urlString)) return urlString ?? "";
  const storeHost = new URL(storeOrigin).host;
  const decoded = normalizeWeirdProtocolSlashes(decodeUrlEntities(urlString.trim()));

  try {
    if (decoded.startsWith("/")) return decoded;
    const abs = decoded.startsWith("//") ? `https:${decoded}` : decoded;
    if (!/^https?:\/\//i.test(abs)) return decoded;
    const u = new URL(abs);
    if (u.host !== storeHost) return decoded;
    return `${u.pathname}${u.search}${u.hash}` || "/";
  } catch {
    return decoded;
  }
}

function isLikelyImagePathname(pathname) {
  const p = pathname.toLowerCase();
  if (p.includes("/files/")) return true;
  if (p.includes("/products/")) return true;
  const ext = path.extname(p);
  return [".jpg", ".jpeg", ".png", ".webp", ".avif", ".gif", ".svg"].includes(ext);
}

function collectShopifyHtmlMediaUrls(html, { storeOrigin }) {
  if (!nonEmpty(html)) return [];

  const candidates = new Set();
  const addMatch = (m) => {
    const normalized = normalizeMediaUrl(m, { storeOrigin });
    if (!normalized) return;
    try {
      const u = new URL(normalized);
      if (!isLikelyImagePathname(u.pathname)) return;
      candidates.add(normalized);
    } catch {
      // Ignore
    }
  };

  // `https://cdn.shopify.com/...` or `//cdn.shopify.com/...`
  for (const match of html.matchAll(/(?:(?:https?:)?\/\/+cdn\.shopify\.com\/[^\s"'<>)]*)/gi)) {
    addMatch(match[0]);
  }

  // `https://<shop>/cdn/shop/...` or `//<shop>/cdn/shop/...`
  for (const match of html.matchAll(/(?:(?:https?:)?\/\/+[^\s"'<>)]*\/cdn\/shop\/[^\s"'<>)]*)/gi)) {
    addMatch(match[0]);
  }

  // Root-relative `"/cdn/shop/..."`
  for (const match of html.matchAll(/(?:\/cdn\/shop\/[^\s"'<>)]*)/gi)) {
    addMatch(match[0]);
  }

  return Array.from(candidates);
}

function sanitizeHtml(html, { warnings, label }) {
  if (!nonEmpty(html)) return html ?? "";
  const before = html;
  let out = before;

  // Avoid executing or depending on remote scripts/styles from Shopify page bodies.
  out = out.replaceAll(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "");
  out = out.replaceAll(/<script\b[^>]*\/>/gi, "");
  out = out.replaceAll(/<link\b[^>]*>/gi, "");
  out = out.replaceAll(/<meta\b[^>]*>/gi, "");

  if (out !== before) warnings.push(`sanitize: stripped script/link/meta tags from ${label}`);
  return out.trim();
}

function localizeMenuItems(items, { storeOrigin }) {
  if (!Array.isArray(items)) return [];
  return items.map((it) => ({
    ...it,
    url: localizeStoreUrl(it.url, { storeOrigin }),
    items: localizeMenuItems(it.items, { storeOrigin }),
  }));
}

function localizeMenus(menus, { storeOrigin }) {
  if (!Array.isArray(menus)) return [];
  return menus.map((m) => ({
    ...m,
    items: localizeMenuItems(m.items, { storeOrigin }),
  }));
}

function parseHtmlAttr(tag, attrName) {
  const re = new RegExp(`\\b${attrName}\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)')`, "i");
  const m = String(tag).match(re);
  return m ? (m[1] ?? m[2] ?? null) : null;
}

function pickBestFromSrcset(srcset) {
  if (!nonEmpty(srcset)) return null;
  const parts = String(srcset)
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => {
      const [url, descriptorRaw] = p.split(/\s+/);
      const descriptor = (descriptorRaw ?? "").trim().toLowerCase();
      let score = 0;
      if (descriptor.endsWith("w")) {
        const n = Number(descriptor.slice(0, -1));
        score = Number.isFinite(n) ? n : 0;
      } else if (descriptor.endsWith("x")) {
        const n = Number(descriptor.slice(0, -1));
        score = Number.isFinite(n) ? n * 1000 : 0;
      }
      return { url, score };
    });

  if (!parts.length) return null;
  parts.sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
  return parts[0]?.url ?? null;
}

function extractThemeLogoFromHtml(html, { storeOrigin, warnings }) {
  if (!nonEmpty(html)) return null;

  const logoClassHints = [
    "header-logo__image",
    "site-header__logo",
    "header__heading-logo",
    "header__logo",
    "Header__Logo",
    "logo",
  ];

  const imgTags = String(html).match(/<img\b[^>]*>/gi) ?? [];
  for (const tag of imgTags) {
    const cls = parseHtmlAttr(tag, "class") ?? "";
    if (!logoClassHints.some((hint) => cls.includes(hint))) continue;

    const src =
      parseHtmlAttr(tag, "src") ??
      parseHtmlAttr(tag, "data-src") ??
      parseHtmlAttr(tag, "data-lazy-src");
    const srcset = parseHtmlAttr(tag, "srcset");
    const bestSrc = src ?? pickBestFromSrcset(srcset);
    const altRaw = parseHtmlAttr(tag, "alt");
    const alt = altRaw && altRaw.trim().length ? altRaw : null;
    const normalized = bestSrc ? normalizeMediaUrl(bestSrc, { storeOrigin }) : null;
    if (normalized) return { url: normalized, altText: alt };
  }

  // Theme JSON sometimes contains an escaped `"logo": "https:\/\/..."`
  const jsonLogoMatch = String(html).match(/"logo"\s*:\s*"([^"]+)"/i);
  if (jsonLogoMatch?.[1]) {
    try {
      const unescaped = JSON.parse(`"${jsonLogoMatch[1]}"`);
      const normalized = normalizeMediaUrl(unescaped, { storeOrigin });
      if (normalized) return { url: normalized, altText: null };
    } catch {
      warnings.push(`shop: found logo JSON field but failed to decode it`);
    }
  }

  return null;
}

async function mapWithConcurrency(items, concurrency, fn) {
  const results = Array(items.length);
  let idx = 0;
  const workers = Array.from({ length: Math.max(1, concurrency) }, async () => {
    while (true) {
      const i = idx;
      idx += 1;
      if (i >= items.length) break;
      results[i] = await fn(items[i], i);
    }
  });
  await Promise.all(workers);
  return results;
}

async function fetchWithRetry(url, { retries = 4 } = {}) {
  let attempt = 0;
  while (true) {
    const res = await fetch(url, { redirect: "follow" });
    if (res.ok) return res;
    const retryable = res.status === 429 || (res.status >= 500 && res.status <= 599);
    if (!retryable || attempt >= retries) return res;
    const backoff = Math.min(10_000, 300 * 2 ** attempt);
    await new Promise((r) => setTimeout(r, backoff));
    attempt += 1;
  }
}

async function exportProducts({ storeDomain, apiVersion, token }) {
  const query = /* GraphQL */ `
    query Products($first: Int!, $after: String) {
      products(first: $first, after: $after) {
        edges {
          cursor
          node {
            id
            handle
            title
            vendor
            productType
            tags
            availableForSale
            descriptionHtml
            options {
              name
              values
            }
            variants(first: 100) {
              edges {
                node {
                  id
                  title
                  sku
                  availableForSale
                  selectedOptions {
                    name
                    value
                  }
                  price {
                    amount
                    currencyCode
                  }
                  compareAtPrice {
                    amount
                    currencyCode
                  }
                }
              }
            }
            featuredImage {
              url
              altText
              width
              height
            }
            images(first: 50) {
              edges {
                node {
                  url
                  altText
                  width
                  height
                }
              }
            }
          }
        }
        pageInfo {
          hasNextPage
          endCursor
        }
      }
    }
  `;

  const nodes = await paginateConnection({
    label: "products",
    pageSize: 100,
    fetchPage: ({ first, after }) =>
      shopifyGraphql({
        query,
        variables: { first, after },
        operationName: "Products",
        storeDomain,
        apiVersion,
        token,
      }),
    getConnection: (data) => data.products,
  });

  return nodes.map((p) => ({
    id: p.id,
    handle: p.handle,
    title: p.title,
    vendor: p.vendor,
    productType: p.productType,
    tags: p.tags ?? [],
    availableForSale: Boolean(p.availableForSale),
    descriptionHtml: p.descriptionHtml ?? "",
    options: (p.options ?? []).map((o) => ({ name: o.name, values: o.values ?? [] })),
    variants: flattenConnection(p.variants),
    featuredImage: p.featuredImage ?? null,
    images: flattenConnection(p.images),
  }));
}

async function exportCollections({ storeDomain, apiVersion, token }) {
  const query = /* GraphQL */ `
    query Collections($first: Int!, $after: String) {
      collections(first: $first, after: $after) {
        edges {
          cursor
          node {
            id
            handle
            title
            descriptionHtml
            image {
              url
              altText
              width
              height
            }
          }
        }
        pageInfo {
          hasNextPage
          endCursor
        }
      }
    }
  `;

  const nodes = await paginateConnection({
    label: "collections",
    pageSize: 100,
    fetchPage: ({ first, after }) =>
      shopifyGraphql({
        query,
        variables: { first, after },
        operationName: "Collections",
        storeDomain,
        apiVersion,
        token,
      }),
    getConnection: (data) => data.collections,
  });

  return nodes.map((c) => ({
    id: c.id,
    handle: c.handle,
    title: c.title,
    descriptionHtml: c.descriptionHtml ?? "",
    image: c.image ?? null,
  }));
}

async function exportCollectionProducts({ collections, storeDomain, apiVersion, token, warnings }) {
  const query = /* GraphQL */ `
    query CollectionProducts($handle: String!, $first: Int!, $after: String) {
      collectionByHandle(handle: $handle) {
        handle
        products(first: $first, after: $after) {
          edges {
            cursor
            node {
              id
              handle
            }
          }
          pageInfo {
            hasNextPage
            endCursor
          }
        }
      }
    }
  `;

  const mapping = {};

  for (const c of collections) {
    const handle = c.handle;
    const products = await paginateConnection({
      label: `collectionProducts:${handle}`,
      pageSize: 100,
      fetchPage: ({ first, after }) =>
        shopifyGraphql({
          query,
          variables: { handle, first, after },
          operationName: "CollectionProducts",
          storeDomain,
          apiVersion,
          token,
        }),
      getConnection: (data) => data.collectionByHandle?.products,
    }).catch((err) => {
      warnings.push(`collection-products: failed for handle "${handle}": ${err?.message ?? err}`);
      return [];
    });

    mapping[handle] = products.map((p) => ({ id: p.id, handle: p.handle }));
  }

  return mapping;
}

async function exportPages({ storeDomain, apiVersion, token }) {
  const query = /* GraphQL */ `
    query Pages($first: Int!, $after: String) {
      pages(first: $first, after: $after) {
        edges {
          cursor
          node {
            id
            handle
            title
            body
            bodySummary
            seo {
              title
              description
            }
          }
        }
        pageInfo {
          hasNextPage
          endCursor
        }
      }
    }
  `;

  const nodes = await paginateConnection({
    label: "pages",
    pageSize: 100,
    fetchPage: ({ first, after }) =>
      shopifyGraphql({
        query,
        variables: { first, after },
        operationName: "Pages",
        storeDomain,
        apiVersion,
        token,
      }),
    getConnection: (data) => data.pages,
  });

  return nodes.map((p) => ({
    id: p.id,
    handle: p.handle,
    title: p.title,
    body: p.body ?? "",
    bodySummary: p.bodySummary ?? "",
    seo: p.seo ?? null,
  }));
}

async function exportPolicies({ storeDomain, apiVersion, token, warnings }) {
  const query = /* GraphQL */ `
    query Policies {
      shop {
        privacyPolicy {
          id
          handle
          title
          body
          url
        }
        refundPolicy {
          id
          handle
          title
          body
          url
        }
        shippingPolicy {
          id
          handle
          title
          body
          url
        }
        termsOfService {
          id
          handle
          title
          body
          url
        }
      }
    }
  `;

  try {
    const data = await shopifyGraphql({
      query,
      operationName: "Policies",
      storeDomain,
      apiVersion,
      token,
    });

    const shop = data.shop ?? {};
    const out = {};
    for (const [key, value] of Object.entries(shop)) {
      if (value) out[key] = value;
    }
    return out;
  } catch (err) {
    warnings.push(`policies: failed to export: ${err?.message ?? err}`);
    return {};
  }
}

async function exportMenus({ storeDomain, apiVersion, token, warnings }) {
  const query = /* GraphQL */ `
    query Menu($handle: String!) {
      menu(handle: $handle) {
        id
        handle
        title
        items {
          title
          url
          type
          resourceId
          items {
            title
            url
            type
            resourceId
            items {
              title
              url
              type
              resourceId
            }
          }
        }
      }
    }
  `;

  const found = [];
  const foundHandles = [];

  for (const handle of MENU_HANDLES) {
    try {
      const data = await shopifyGraphql({
        query,
        variables: { handle },
        operationName: "Menu",
        storeDomain,
        apiVersion,
        token,
        retries: 2,
      });
      if (data?.menu) {
        found.push(data.menu);
        foundHandles.push(handle);
      }
    } catch (err) {
      warnings.push(`menu: error while probing "${handle}": ${err?.message ?? err}`);
    }
  }

  return { menus: found, foundHandles };
}

async function exportShop({ storeDomain, storeOrigin, apiVersion, token, warnings }) {
  const out = {
    name: null,
    primaryDomain: storeOrigin,
    logo: null,
  };

  // Best-effort shop name for accessibility/metadata.
  try {
    const data = await shopifyGraphql({
      query: /* GraphQL */ `
        query ShopName {
          shop {
            name
          }
        }
      `,
      operationName: "ShopName",
      storeDomain,
      apiVersion,
      token,
      retries: 2,
    });
    out.name = data?.shop?.name ?? null;
  } catch (err) {
    warnings.push(`shop: failed to fetch shop name: ${err?.message ?? err}`);
  }

  // The theme logo isn't guaranteed to be exposed via Storefront API, so we scrape it from storefront HTML
  // during sync and download it into /public for offline use.
  try {
    const res = await fetchWithRetry(storeOrigin, { retries: 2 });
    if (!res.ok) {
      warnings.push(`shop: failed to fetch storefront HTML (${res.status}) for logo extraction`);
      return out;
    }
    const html = await res.text();
    const logo = extractThemeLogoFromHtml(html, { storeOrigin, warnings });
    if (logo?.url) out.logo = logo;
    else warnings.push(`shop: could not find theme logo in storefront HTML`);
  } catch (err) {
    warnings.push(`shop: error extracting logo from storefront HTML: ${err?.message ?? err}`);
  }

  return out;
}

function collectMediaUrls({ products, collections }) {
  const urls = new Set();

  for (const p of products) {
    if (p?.featuredImage?.url) urls.add(p.featuredImage.url);
    for (const img of p?.images ?? []) {
      if (img?.url) urls.add(img.url);
    }
  }

  for (const c of collections) {
    if (c?.image?.url) urls.add(c.image.url);
  }

  return Array.from(urls);
}

async function downloadMedia({ urls, warnings }) {
  await ensureDir(PUBLIC_MEDIA_DIR);
  const mediaMap = {};
  const failures = [];

  // Deduplicate media that differs only by transform query params (width/height/etc).
  const groups = new Map();
  for (const rawUrl of urls) {
    if (!nonEmpty(rawUrl)) continue;
    const url = rawUrl.trim();
    const canonical = stripTransformQueryParams(url);
    const entry = groups.get(canonical) ?? { canonical, originals: [] };
    entry.originals.push(url);
    groups.set(canonical, entry);
  }

  const groupList = Array.from(groups.values());

  await mapWithConcurrency(groupList, 8, async (group) => {
    const { canonical, originals } = group;
    const hash = sha256Hex(canonical);
    try {
      // Best-effort: if we've already downloaded anything for this URL hash, skip.
      // Idempotency target is the exact computed ext path, but this avoids re-downloading
      // when content-type changes in minor ways.
      const existingCandidates = [
        path.join(PUBLIC_MEDIA_DIR, `${hash}.jpg`),
        path.join(PUBLIC_MEDIA_DIR, `${hash}.png`),
        path.join(PUBLIC_MEDIA_DIR, `${hash}.webp`),
        path.join(PUBLIC_MEDIA_DIR, `${hash}.avif`),
        path.join(PUBLIC_MEDIA_DIR, `${hash}.gif`),
        path.join(PUBLIC_MEDIA_DIR, `${hash}.svg`),
        path.join(PUBLIC_MEDIA_DIR, `${hash}.bin`),
      ];
      for (const candidate of existingCandidates) {
        if (await fileExists(candidate)) {
          const ext = path.extname(candidate).slice(1);
          for (const original of originals) {
            mediaMap[original] = `/shopify-media/${hash}.${ext}`;
          }
          return;
        }
      }

      const res = await fetchWithRetry(canonical);
      if (!res.ok) {
        for (const original of originals) failures.push(original);
        warnings.push(`media: failed ${res.status} fetching ${canonical}`);
        return;
      }

      const contentType = res.headers.get("content-type") ?? "";
      const extFromType = imageContentTypeToExt(contentType);
      const extFromUrl = urlExtFallback(canonical);
      const ext = extFromType ?? extFromUrl ?? "bin";

      const destPath = path.join(PUBLIC_MEDIA_DIR, `${hash}.${ext}`);
      if (await fileExists(destPath)) {
        for (const original of originals) {
          mediaMap[original] = `/shopify-media/${hash}.${ext}`;
        }
        return;
      }

      const ab = await res.arrayBuffer();
      await writeFile(destPath, Buffer.from(ab));
      for (const original of originals) {
        mediaMap[original] = `/shopify-media/${hash}.${ext}`;
      }

      if (!extFromType) {
        warnings.push(
          `media: unknown content-type "${contentType || "missing"}" for ${canonical}; using .${ext}`,
        );
      }
    } catch (err) {
      for (const original of originals) failures.push(original);
      warnings.push(`media: error downloading ${canonical}: ${err?.message ?? err}`);
    }
  });

  return { mediaMap, failures };
}

function rewriteProductsWithMedia(products, mediaMap, warnings) {
  return products.map((p) => {
    const rewriteImage = (img) => {
      if (!img?.url) return img ?? null;
      const local = mediaMap[img.url];
      if (!local) {
        warnings.push(`rewrite: missing media-map for product image ${img.url}`);
        return null;
      }
      return { ...img, url: local };
    };

    return {
      ...p,
      featuredImage: p.featuredImage ? rewriteImage(p.featuredImage) : null,
      images: (p.images ?? []).map(rewriteImage).filter((img) => Boolean(img?.url)),
    };
  });
}

function rewriteCollectionsWithMedia(collections, mediaMap, warnings) {
  return collections.map((c) => {
    if (!c.image?.url) return c;
    const local = mediaMap[c.image.url];
    if (!local) {
      warnings.push(`rewrite: missing media-map for collection image ${c.image.url}`);
      return { ...c, image: null };
    }
    return { ...c, image: { ...c.image, url: local } };
  });
}

function rewriteHtmlWithMedia(html, mediaMap, { storeOrigin, warnings, label }) {
  if (!nonEmpty(html)) return html ?? "";

  const replaceFn = (match) => {
    const normalized = normalizeMediaUrl(match, { storeOrigin });
    if (!normalized) return match;
    const local = mediaMap[normalized] ?? mediaMap[stripTransformQueryParams(normalized)];
    if (!local) {
      warnings.push(`rewrite: missing media-map for ${label}: ${normalized}`);
      return match;
    }
    return local;
  };

  return html
    .replaceAll(/(?:(?:https?:)?\/\/+cdn\.shopify\.com\/[^\s"'<>)]*)/gi, replaceFn)
    .replaceAll(/(?:(?:https?:)?\/\/+[^\s"'<>)]*\/cdn\/shop\/[^\s"'<>)]*)/gi, replaceFn)
    .replaceAll(/(?:\/cdn\/shop\/[^\s"'<>)]*)/gi, replaceFn);
}

function assertNoRemoteMedia({ products, collections, shop }) {
  const bad = [];
  const checkUrl = (u) => {
    if (typeof u === "string" && /^https?:\/\//i.test(u)) bad.push(u);
  };

  for (const p of products) {
    checkUrl(p?.featuredImage?.url);
    for (const img of p?.images ?? []) checkUrl(img?.url);
  }
  for (const c of collections) checkUrl(c?.image?.url);
  checkUrl(shop?.logo?.url);

  if (bad.length) {
    throw new Error(
      `Found ${bad.length} remote media URLs after rewrite (should be local /shopify-media/*). Example: ${bad[0]}`,
    );
  }
}

function assertNoShopifyRemoteMediaInHtml({ products, collections, pages, policies }) {
  const bad = [];
  const check = (s, label) => {
    if (!nonEmpty(s)) return;
    if (/cdn\.shopify\.com/i.test(s)) bad.push(`${label}: cdn.shopify.com`);
    if (/\/cdn\/shop\/(?:files|products)\//i.test(s)) bad.push(`${label}: /cdn/shop/...`);
  };

  for (const p of products) check(p?.descriptionHtml, `product:${p?.handle ?? "unknown"}`);
  for (const c of collections) check(c?.descriptionHtml, `collection:${c?.handle ?? "unknown"}`);
  for (const page of pages ?? [])
    check(page?.body, `page:${page?.handle ?? page?.id ?? "unknown"}`);

  for (const [key, policy] of Object.entries(policies ?? {})) {
    check(policy?.body, `policy:${key}`);
  }

  if (bad.length) {
    throw new Error(
      `Found Shopify-hosted media references in HTML after rewrite (should be local /shopify-media/*). Example: ${bad[0]}`,
    );
  }
}

async function writeMirrorPublicData({
  products,
  collections,
  collectionProducts,
  pages,
  policies,
  menus,
  shop,
}) {
  await ensureDir(PUBLIC_DATA_DIR);
  await writeJson(path.join(PUBLIC_DATA_DIR, "products.json"), products);
  await writeJson(path.join(PUBLIC_DATA_DIR, "collections.json"), collections);
  await writeJson(path.join(PUBLIC_DATA_DIR, "collection-products.json"), collectionProducts);
  await writeJson(path.join(PUBLIC_DATA_DIR, "pages.json"), pages);
  await writeJson(path.join(PUBLIC_DATA_DIR, "policies.json"), policies);
  await writeJson(path.join(PUBLIC_DATA_DIR, "menus.json"), menus);
  await writeJson(path.join(PUBLIC_DATA_DIR, "shop.json"), shop);
}

async function main() {
  // Allow local secrets in .dev.vars without requiring extra tooling.
  await loadEnvFileIfPresent(path.join(ROOT, ".dev.vars"));
  await loadEnvFileIfPresent(path.join(ROOT, ".env.local"));

  const warnings = [];

  const storeDomain = getStoreDomain();
  const token = getToken();
  const apiVersion = getApiVersion();
  const storeOrigin = normalizeStoreOrigin(storeDomain);

  console.log(`[sync-shopify] start ${nowIso()} store=${storeDomain} apiVersion=${apiVersion}`);

  await ensureDir(REF_DIR);
  await ensureDir(PUBLIC_MEDIA_DIR);
  await ensureDir(PUBLIC_DATA_DIR);

  const shop = await exportShop({ storeDomain, storeOrigin, apiVersion, token, warnings });

  const products = (await exportProducts({ storeDomain, apiVersion, token })).map((p) => ({
    ...p,
    descriptionHtml: sanitizeHtml(p.descriptionHtml, { warnings, label: `product:${p.handle}` }),
  }));
  const collections = (await exportCollections({ storeDomain, apiVersion, token })).map((c) => ({
    ...c,
    descriptionHtml: sanitizeHtml(c.descriptionHtml, { warnings, label: `collection:${c.handle}` }),
  }));
  const pages = (await exportPages({ storeDomain, apiVersion, token })).map((p) => ({
    ...p,
    body: sanitizeHtml(p.body, { warnings, label: `page:${p.handle}` }),
  }));
  const policies = Object.fromEntries(
    Object.entries(await exportPolicies({ storeDomain, apiVersion, token, warnings })).map(
      ([key, value]) => [
        key,
        value && value.body
          ? {
              ...value,
              url: nonEmpty(value.handle) ? `/policies/${value.handle}` : localizeStoreUrl(value.url, { storeOrigin }),
              body: sanitizeHtml(value.body, { warnings, label: `policy:${key}` }),
            }
          : value,
      ],
    ),
  );
  const { menus, foundHandles: foundMenuHandles } = await exportMenus({
    storeDomain,
    apiVersion,
    token,
    warnings,
  });
  const localizedMenus = localizeMenus(menus, { storeOrigin });
  const collectionProducts = await exportCollectionProducts({
    collections,
    storeDomain,
    apiVersion,
    token,
    warnings,
  });

  // Virtual collection: all products
  collectionProducts.all = products.map((p) => ({ id: p.id, handle: p.handle }));

  await writeJson(path.join(REF_DIR, "products.json"), products);
  await writeJson(path.join(REF_DIR, "collections.json"), collections);
  await writeJson(path.join(REF_DIR, "collection-products.json"), collectionProducts);
  await writeJson(path.join(REF_DIR, "pages.json"), pages);
  await writeJson(path.join(REF_DIR, "policies.json"), policies);
  await writeJson(path.join(REF_DIR, "menus.json"), localizedMenus);

  const htmlMediaUrls = new Set();
  for (const p of products) {
    for (const u of collectShopifyHtmlMediaUrls(p?.descriptionHtml ?? "", { storeOrigin })) {
      htmlMediaUrls.add(u);
    }
  }
  for (const c of collections) {
    for (const u of collectShopifyHtmlMediaUrls(c?.descriptionHtml ?? "", { storeOrigin })) {
      htmlMediaUrls.add(u);
    }
  }
  for (const page of pages) {
    for (const u of collectShopifyHtmlMediaUrls(page?.body ?? "", { storeOrigin })) {
      htmlMediaUrls.add(u);
    }
  }
  for (const policy of Object.values(policies)) {
    for (const u of collectShopifyHtmlMediaUrls(policy?.body ?? "", { storeOrigin })) {
      htmlMediaUrls.add(u);
    }
  }

  const shopMediaUrls = shop?.logo?.url ? [shop.logo.url] : [];
  const mediaUrls = Array.from(
    new Set([...collectMediaUrls({ products, collections }), ...htmlMediaUrls, ...shopMediaUrls]),
  );
  const { mediaMap, failures } = await downloadMedia({ urls: mediaUrls, warnings });

  await writeJson(path.join(REF_DIR, "media-map.json"), mediaMap);

  const rewrittenProducts = rewriteProductsWithMedia(products, mediaMap, warnings).map((p) => ({
    ...p,
    descriptionHtml: rewriteHtmlWithMedia(p.descriptionHtml, mediaMap, {
      storeOrigin,
      warnings,
      label: `product:${p.handle}`,
    }),
  }));
  const rewrittenCollections = rewriteCollectionsWithMedia(collections, mediaMap, warnings).map((c) => ({
    ...c,
    descriptionHtml: rewriteHtmlWithMedia(c.descriptionHtml, mediaMap, {
      storeOrigin,
      warnings,
      label: `collection:${c.handle}`,
    }),
  }));
  const rewrittenPages = pages.map((p) => ({
    ...p,
    body: rewriteHtmlWithMedia(p.body, mediaMap, { storeOrigin, warnings, label: `page:${p.handle}` }),
  }));
  const rewrittenPolicies = Object.fromEntries(
    Object.entries(policies).map(([key, value]) => [
      key,
      value && value.body
        ? { ...value, body: rewriteHtmlWithMedia(value.body, mediaMap, { storeOrigin, warnings, label: `policy:${key}` }) }
        : value,
    ]),
  );

  const rewrittenShop = (() => {
    if (!shop?.logo?.url) return shop;
    const local = mediaMap[shop.logo.url] ?? mediaMap[stripTransformQueryParams(shop.logo.url)];
    if (!local) {
      warnings.push(`rewrite: missing media-map for shop logo ${shop.logo.url}`);
      return { ...shop, logo: null };
    }
    return { ...shop, logo: { ...shop.logo, url: local } };
  })();

  assertNoRemoteMedia({ products: rewrittenProducts, collections: rewrittenCollections, shop: rewrittenShop });
  assertNoShopifyRemoteMediaInHtml({
    products: rewrittenProducts,
    collections: rewrittenCollections,
    pages: rewrittenPages,
    policies: rewrittenPolicies,
  });

  await writeJson(path.join(REF_DIR, "products.json"), rewrittenProducts);
  await writeJson(path.join(REF_DIR, "collections.json"), rewrittenCollections);
  await writeJson(path.join(REF_DIR, "pages.json"), rewrittenPages);
  await writeJson(path.join(REF_DIR, "policies.json"), rewrittenPolicies);
  await writeJson(path.join(REF_DIR, "shop.json"), rewrittenShop);

  await writeMirrorPublicData({
    products: rewrittenProducts,
    collections: rewrittenCollections,
    collectionProducts,
    pages: rewrittenPages,
    policies: rewrittenPolicies,
    menus: localizedMenus,
    shop: rewrittenShop,
  });

  const reportLines = [];
  reportLines.push(`# Shopify Export Report`);
  reportLines.push(``);
  reportLines.push(`- Generated: ${nowIso()}`);
  reportLines.push(`- Store: ${storeDomain}`);
  reportLines.push(`- API version: ${apiVersion}`);
  reportLines.push(``);
  reportLines.push(`## Counts`);
  reportLines.push(``);
  reportLines.push(`- Products: ${products.length}`);
  reportLines.push(`- Collections: ${collections.length}`);
  reportLines.push(`- Pages: ${pages.length}`);
  reportLines.push(`- Menus found: ${menus.length}`);
  reportLines.push(
    `- Menu handles found: ${foundMenuHandles.length ? foundMenuHandles.join(", ") : "(none)"}`,
  );
  reportLines.push(`- Shop logo: ${rewrittenShop?.logo?.url ? "yes" : "no"}`);
  reportLines.push(`- Media URLs referenced: ${mediaUrls.length}`);
  reportLines.push(`- Media download failures: ${failures.length}`);
  reportLines.push(``);

  if (warnings.length) {
    reportLines.push(`## Warnings`);
    reportLines.push(``);
    for (const w of warnings) reportLines.push(`- ${w}`);
    reportLines.push(``);
  }

  if (failures.length) {
    reportLines.push(`## Failed Media URLs`);
    reportLines.push(``);
    for (const u of failures.slice(0, 100)) reportLines.push(`- ${u}`);
    if (failures.length > 100) reportLines.push(`- ...and ${failures.length - 100} more`);
    reportLines.push(``);
  }

  await writeFile(path.join(REF_DIR, "export-report.md"), reportLines.join("\n") + "\n", "utf8");

  console.log(
    `[sync-shopify] done products=${products.length} collections=${collections.length} media=${mediaUrls.length} warnings=${warnings.length}`,
  );
}

main().catch((err) => {
  console.error(`[sync-shopify] failed: ${err?.message ?? err}`);
  process.exitCode = 1;
});
