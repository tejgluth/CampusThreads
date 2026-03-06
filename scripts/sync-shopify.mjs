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

  await mapWithConcurrency(urls, 8, async (url) => {
    const hash = sha256Hex(url);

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
          mediaMap[url] = `/shopify-media/${hash}.${ext}`;
          return;
        }
      }

      const res = await fetchWithRetry(url);
      if (!res.ok) {
        failures.push(url);
        warnings.push(`media: failed ${res.status} fetching ${url}`);
        return;
      }

      const contentType = res.headers.get("content-type") ?? "";
      const extFromType = imageContentTypeToExt(contentType);
      const extFromUrl = urlExtFallback(url);
      const ext = extFromType ?? extFromUrl ?? "bin";

      const destPath = path.join(PUBLIC_MEDIA_DIR, `${hash}.${ext}`);
      if (await fileExists(destPath)) {
        mediaMap[url] = `/shopify-media/${hash}.${ext}`;
        return;
      }

      const ab = await res.arrayBuffer();
      await writeFile(destPath, Buffer.from(ab));
      mediaMap[url] = `/shopify-media/${hash}.${ext}`;

      if (!extFromType) {
        warnings.push(
          `media: unknown content-type "${contentType || "missing"}" for ${url}; using .${ext}`,
        );
      }
    } catch (err) {
      failures.push(url);
      warnings.push(`media: error downloading ${url}: ${err?.message ?? err}`);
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

function assertNoRemoteMedia({ products, collections }) {
  const bad = [];
  const checkUrl = (u) => {
    if (typeof u === "string" && /^https?:\/\//i.test(u)) bad.push(u);
  };

  for (const p of products) {
    checkUrl(p?.featuredImage?.url);
    for (const img of p?.images ?? []) checkUrl(img?.url);
  }
  for (const c of collections) checkUrl(c?.image?.url);

  if (bad.length) {
    throw new Error(
      `Found ${bad.length} remote media URLs after rewrite (should be local /shopify-media/*). Example: ${bad[0]}`,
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
}) {
  await ensureDir(PUBLIC_DATA_DIR);
  await writeJson(path.join(PUBLIC_DATA_DIR, "products.json"), products);
  await writeJson(path.join(PUBLIC_DATA_DIR, "collections.json"), collections);
  await writeJson(path.join(PUBLIC_DATA_DIR, "collection-products.json"), collectionProducts);
  await writeJson(path.join(PUBLIC_DATA_DIR, "pages.json"), pages);
  await writeJson(path.join(PUBLIC_DATA_DIR, "policies.json"), policies);
  await writeJson(path.join(PUBLIC_DATA_DIR, "menus.json"), menus);
}

async function main() {
  // Allow local secrets in .dev.vars without requiring extra tooling.
  await loadEnvFileIfPresent(path.join(ROOT, ".dev.vars"));
  await loadEnvFileIfPresent(path.join(ROOT, ".env.local"));

  const warnings = [];

  const storeDomain = getStoreDomain();
  const token = getToken();
  const apiVersion = getApiVersion();

  console.log(`[sync-shopify] start ${nowIso()} store=${storeDomain} apiVersion=${apiVersion}`);

  await ensureDir(REF_DIR);
  await ensureDir(PUBLIC_MEDIA_DIR);
  await ensureDir(PUBLIC_DATA_DIR);

  const products = await exportProducts({ storeDomain, apiVersion, token });
  const collections = await exportCollections({ storeDomain, apiVersion, token });
  const pages = await exportPages({ storeDomain, apiVersion, token });
  const policies = await exportPolicies({ storeDomain, apiVersion, token, warnings });
  const { menus, foundHandles: foundMenuHandles } = await exportMenus({
    storeDomain,
    apiVersion,
    token,
    warnings,
  });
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
  await writeJson(path.join(REF_DIR, "menus.json"), menus);

  const mediaUrls = collectMediaUrls({ products, collections });
  const { mediaMap, failures } = await downloadMedia({ urls: mediaUrls, warnings });

  await writeJson(path.join(REF_DIR, "media-map.json"), mediaMap);

  const rewrittenProducts = rewriteProductsWithMedia(products, mediaMap, warnings);
  const rewrittenCollections = rewriteCollectionsWithMedia(collections, mediaMap, warnings);

  assertNoRemoteMedia({ products: rewrittenProducts, collections: rewrittenCollections });

  await writeJson(path.join(REF_DIR, "products.json"), rewrittenProducts);
  await writeJson(path.join(REF_DIR, "collections.json"), rewrittenCollections);

  await writeMirrorPublicData({
    products: rewrittenProducts,
    collections: rewrittenCollections,
    collectionProducts,
    pages,
    policies,
    menus,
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
