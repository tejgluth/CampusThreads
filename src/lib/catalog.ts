import "server-only";

import path from "node:path";

import type {
  CollectionProductsMap,
  ShopifyCollection,
  ShopifyMenu,
  ShopifyPage,
  ShopifyPoliciesExport,
  ShopifyPolicy,
  ShopifyProduct,
  ShopifyShop,
} from "@/lib/shopifyTypes";

const ASSET_ORIGIN = "http://assets.local";

type CatalogJsonMap = {
  products: ShopifyProduct[];
  collections: ShopifyCollection[];
  collectionProducts: CollectionProductsMap;
  pages: ShopifyPage[];
  policies: ShopifyPoliciesExport;
  menus: ShopifyMenu[];
  shop: ShopifyShop | null;
};

const memo = new Map<keyof CatalogJsonMap, Promise<CatalogJsonMap[keyof CatalogJsonMap]>>();

function productHasImage(p: ShopifyProduct) {
  if (p.featuredImage?.url) return true;
  if (Array.isArray(p.images) && p.images.some((img) => Boolean(img?.url))) return true;
  return false;
}

function assetPathFor(key: keyof CatalogJsonMap) {
  switch (key) {
    case "products":
      return "/shopify-data/products.json";
    case "collections":
      return "/shopify-data/collections.json";
    case "collectionProducts":
      return "/shopify-data/collection-products.json";
    case "pages":
      return "/shopify-data/pages.json";
    case "policies":
      return "/shopify-data/policies.json";
    case "menus":
      return "/shopify-data/menus.json";
    case "shop":
      return "/shopify-data/shop.json";
  }
}

async function readTextFromWorkersAssets(assetPath: string): Promise<string | null> {
  try {
    const mod = await import("@opennextjs/cloudflare");
    if (typeof mod.getCloudflareContext !== "function") return null;

    const ctx = mod.getCloudflareContext();
    const assets = ctx?.env?.ASSETS;
    if (!assets?.fetch) return null;

    const url = new URL(assetPath, ASSET_ORIGIN).toString();
    const res = await assets.fetch(new Request(url));
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}

async function readTextFromFsPublic(assetPath: string): Promise<string | null> {
  const rel = assetPath.startsWith("/") ? assetPath.slice(1) : assetPath;
  const fullPath = path.join(process.cwd(), "public", rel);

  try {
    const { readFile } = await import("node:fs/promises");
    return await readFile(fullPath, "utf8");
  } catch {
    return null;
  }
}

async function readJson<T>(assetPath: string, fallback: T): Promise<T> {
  const fromAssets = await readTextFromWorkersAssets(assetPath);
  const text = fromAssets ?? (await readTextFromFsPublic(assetPath));
  if (!text) return fallback;

  try {
    return JSON.parse(text) as T;
  } catch {
    return fallback;
  }
}

async function loadCatalogJson<K extends keyof CatalogJsonMap>(
  key: K,
  fallback: CatalogJsonMap[K],
): Promise<CatalogJsonMap[K]> {
  const existing = memo.get(key) as Promise<CatalogJsonMap[K]> | undefined;
  if (existing) return existing;

  const p = readJson<CatalogJsonMap[K]>(assetPathFor(key), fallback);
  memo.set(key, p as unknown as Promise<CatalogJsonMap[keyof CatalogJsonMap]>);
  return p;
}

export async function getAllProducts(): Promise<ShopifyProduct[]> {
  const products = await loadCatalogJson("products", []);
  return products
    .filter(productHasImage)
    .slice()
    .sort((a, b) => a.title.localeCompare(b.title));
}

export async function getProductByHandle(handle: string): Promise<ShopifyProduct | null> {
  const products = await loadCatalogJson("products", []);
  const p = products.find((x) => x.handle === handle) ?? null;
  if (!p) return null;
  return productHasImage(p) ? p : null;
}

export async function getCollections(): Promise<ShopifyCollection[]> {
  const collections = await loadCatalogJson("collections", []);
  return collections.slice().sort((a, b) => a.title.localeCompare(b.title));
}

export async function getCollectionByHandle(
  handle: string,
): Promise<{ collection: ShopifyCollection; products: ShopifyProduct[] } | null> {
  const [collections, products, mapping] = await Promise.all([
    loadCatalogJson("collections", []),
    loadCatalogJson("products", []),
    loadCatalogJson("collectionProducts", {}),
  ]);

  if (handle === "all") {
    return {
      collection: {
        id: "virtual-all",
        handle: "all",
        title: "Products",
        descriptionHtml: "",
        image: null,
      },
      products: products
        .filter(productHasImage)
        .slice()
        .sort((a, b) => a.title.localeCompare(b.title)),
    };
  }

  const collection = collections.find((c) => c.handle === handle);
  if (!collection) return null;

  const entries = mapping[handle] ?? [];
  const byHandle = new Map(products.map((p) => [p.handle, p] as const));
  const list = entries
    .map((e) => byHandle.get(e.handle))
    .filter((p): p is ShopifyProduct => Boolean(p))
    .filter(productHasImage) as ShopifyProduct[];

  return { collection, products: list };
}

export async function searchProducts(query: string): Promise<ShopifyProduct[]> {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const products = await loadCatalogJson("products", []);

  return products.filter((p) => {
    if (!productHasImage(p)) return false;
    const hay = [p.title, p.vendor ?? "", p.productType ?? "", (p.tags ?? []).join(" "), p.handle]
      .join(" ")
      .toLowerCase();
    return hay.includes(q);
  });
}

export async function getAllPages(): Promise<ShopifyPage[]> {
  const pages = await loadCatalogJson("pages", []);
  return pages.slice().sort((a, b) => a.title.localeCompare(b.title));
}

export async function getPageByHandle(handle: string): Promise<ShopifyPage | null> {
  const pages = await loadCatalogJson("pages", []);
  return pages.find((p) => p.handle === handle) ?? null;
}

export async function getPolicies(): Promise<ShopifyPoliciesExport> {
  return await loadCatalogJson("policies", {});
}

export async function getPolicyByHandle(handle: string): Promise<ShopifyPolicy | null> {
  const policies = await loadCatalogJson("policies", {});
  switch (handle) {
    case "privacy-policy":
      return policies.privacyPolicy ?? null;
    case "refund-policy":
      return policies.refundPolicy ?? null;
    case "shipping-policy":
      return policies.shippingPolicy ?? null;
    case "terms-of-service":
      return policies.termsOfService ?? null;
    default:
      return null;
  }
}

export async function getMenus(): Promise<ShopifyMenu[]> {
  return await loadCatalogJson("menus", []);
}

export async function getShop(): Promise<ShopifyShop | null> {
  return await loadCatalogJson("shop", null);
}
