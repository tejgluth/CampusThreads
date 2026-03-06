import type { MoneyV2, ShopifyProduct } from "@/lib/shopifyTypes";

function toNumber(amount: string) {
  const n = Number(amount);
  return Number.isFinite(n) ? n : NaN;
}

export function getProductPriceRange(product: ShopifyProduct): {
  min: MoneyV2;
  max: MoneyV2;
  hasRange: boolean;
} | null {
  const variants = product.variants ?? [];
  if (!variants.length) return null;

  const currencyCode = variants[0].price.currencyCode;
  let min = toNumber(variants[0].price.amount);
  let max = min;

  for (const v of variants) {
    if (v.price.currencyCode !== currencyCode) continue;
    const amt = toNumber(v.price.amount);
    if (!Number.isFinite(amt)) continue;
    min = Math.min(min, amt);
    max = Math.max(max, amt);
  }

  if (!Number.isFinite(min) || !Number.isFinite(max)) return null;

  return {
    min: { amount: min.toFixed(2), currencyCode },
    max: { amount: max.toFixed(2), currencyCode },
    hasRange: min !== max,
  };
}
