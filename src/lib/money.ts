import type { MoneyV2 } from "@/lib/shopifyTypes";

export function formatMoney(m: MoneyV2, opts?: { maximumFractionDigits?: number }) {
  const amount = Number(m.amount);
  if (!Number.isFinite(amount)) return `${m.amount} ${m.currencyCode}`;

  // Shopify amounts can be "65.00" strings; default Intl formatting is good.
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: m.currencyCode,
    maximumFractionDigits: opts?.maximumFractionDigits ?? 2,
  }).format(amount);
}

export function multiplyMoney(m: MoneyV2, quantity: number): MoneyV2 {
  const amount = Number(m.amount);
  if (!Number.isFinite(amount)) return { ...m, amount: m.amount };
  return { ...m, amount: (amount * quantity).toFixed(2) };
}

export function addMoney(a: MoneyV2, b: MoneyV2): MoneyV2 {
  if (a.currencyCode !== b.currencyCode) {
    throw new Error(`Currency mismatch: ${a.currencyCode} vs ${b.currencyCode}`);
  }
  const aa = Number(a.amount);
  const bb = Number(b.amount);
  if (!Number.isFinite(aa) || !Number.isFinite(bb)) return { ...a, amount: a.amount };
  return { ...a, amount: (aa + bb).toFixed(2) };
}
