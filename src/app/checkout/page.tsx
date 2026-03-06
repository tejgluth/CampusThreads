"use client";

import Image from "next/image";
import Link from "next/link";
import { useMemo, useState } from "react";

import { formatMoney } from "@/lib/money";
import { useCartStore } from "@/store/cart";

export default function CheckoutPage() {
  const lines = useCartStore((s) => s.lines);
  const totals = useCartStore((s) => s.getTotals());

  const [copied, setCopied] = useState(false);

  const summaryText = useMemo(() => {
    const parts = [];
    parts.push("Campus Threads — Demo Order Summary");
    parts.push("");
    for (const l of lines) {
      parts.push(
        `${l.quantity}× ${l.productTitle} — ${l.variantTitle} — ${l.price.amount} ${l.price.currencyCode}`,
      );
    }
    parts.push("");
    parts.push(`Subtotal: ${totals.subtotal.amount} ${totals.subtotal.currencyCode}`);
    parts.push("");
    parts.push("Payments coming soon. This is a demo checkout.");
    return parts.join("\n");
  }, [lines, totals]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 md:py-14">
      <h1 className="text-4xl font-semibold tracking-tight text-foreground md:text-5xl">
        Checkout
      </h1>
      <p className="mt-2 text-sm text-muted">Payments coming soon. This page is a placeholder.</p>

      {lines.length === 0 ? (
        <div className="mt-8 rounded-3xl border border-border bg-card p-8 text-sm text-muted">
          Your cart is empty.
          <div className="mt-5">
            <Link
              href="/collections/all"
              className="inline-flex items-center justify-center rounded-full bg-foreground px-5 py-3 text-sm font-semibold text-background hover:opacity-90"
            >
              Shop products
            </Link>
          </div>
        </div>
      ) : (
        <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_360px]">
          <div className="space-y-4">
            {lines.map((l) => (
              <div
                key={l.lineId}
                className="flex items-center gap-4 rounded-3xl border border-border bg-card p-4 shadow-sm"
              >
                <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-2xl bg-black/5">
                  {l.image?.url ? (
                    <Image
                      src={l.image.url}
                      alt={l.image.altText ?? l.productTitle}
                      fill
                      sizes="64px"
                      className="object-cover"
                    />
                  ) : null}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold text-foreground">
                    {l.productTitle}
                  </div>
                  <div className="mt-1 truncate text-sm text-muted">
                    {l.variantTitle} · Qty {l.quantity}
                  </div>
                </div>
                <div className="text-sm font-semibold text-foreground">{formatMoney(l.price)}</div>
              </div>
            ))}
          </div>

          <aside className="h-fit rounded-3xl border border-border bg-card p-6 shadow-sm">
            <div className="text-lg font-semibold tracking-tight text-foreground">
              Order summary
            </div>
            <div className="mt-4 flex items-center justify-between text-sm text-muted">
              <span>Subtotal</span>
              <span className="font-semibold text-foreground">{formatMoney(totals.subtotal)}</span>
            </div>
            <div className="mt-1 text-xs text-muted">
              Taxes/shipping will be shown when payments are enabled.
            </div>

            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(summaryText);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1200);
                } catch {
                  // Ignore clipboard failures (permissions).
                }
              }}
              className="mt-6 inline-flex w-full items-center justify-center rounded-full border border-border bg-background px-5 py-3 text-sm font-semibold text-foreground hover:bg-black/5"
            >
              {copied ? "Copied!" : "Copy order summary"}
            </button>

            <Link
              href="/checkout/success"
              className="mt-3 inline-flex w-full items-center justify-center rounded-full bg-foreground px-5 py-3 text-sm font-semibold text-background hover:opacity-90"
            >
              View demo receipt
            </Link>

            <div className="mt-3 text-xs text-muted">
              No payment provider is implemented yet (no Stripe/PayPal).
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
