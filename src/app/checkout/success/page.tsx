"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo } from "react";

import { formatMoney } from "@/lib/money";
import { useCartStore } from "@/store/cart";

function fakeOrderNumber() {
  const n = Math.floor(100000 + Math.random() * 900000);
  return `CT-${n}`;
}

export default function CheckoutSuccessPage() {
  const router = useRouter();
  const lines = useCartStore((s) => s.lines);
  const totals = useCartStore((s) => s.getTotals());
  const clearCart = useCartStore((s) => s.clearCart);

  const orderNumber = useMemo(() => fakeOrderNumber(), []);

  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <div className="rounded-3xl border border-border bg-card p-8 shadow-sm">
        <div className="text-sm font-semibold tracking-wide text-accent">Order confirmed</div>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-foreground">
          Thanks for your order (demo)
        </h1>
        <p className="mt-3 text-sm text-muted">
          This is a placeholder receipt UI. No payment was processed.
        </p>

        <div className="mt-6 rounded-2xl border border-border bg-background p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <div className="text-muted">Order number</div>
            <div className="font-semibold text-foreground">{orderNumber}</div>
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-sm">
            <div className="text-muted">Subtotal</div>
            <div className="font-semibold text-foreground">{formatMoney(totals.subtotal)}</div>
          </div>
        </div>

        {lines.length ? (
          <div className="mt-6">
            <div className="text-sm font-semibold text-foreground">Items</div>
            <div className="mt-3 space-y-2">
              {lines.map((l) => (
                <div
                  key={l.lineId}
                  className="flex items-baseline justify-between gap-4 rounded-2xl border border-border bg-background px-4 py-3 text-sm"
                >
                  <div className="min-w-0">
                    <div className="truncate font-medium text-foreground">{l.productTitle}</div>
                    <div className="mt-0.5 truncate text-xs text-muted">
                      {l.variantTitle} · Qty {l.quantity}
                    </div>
                  </div>
                  <div className="shrink-0 font-semibold text-foreground">
                    {formatMoney(l.price)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        <div className="mt-8 grid gap-3 sm:grid-cols-2">
          <Link
            href="/collections/all"
            className="inline-flex items-center justify-center rounded-full border border-border bg-background px-5 py-3 text-sm font-semibold text-foreground hover:bg-black/5"
          >
            Continue shopping
          </Link>
          <button
            type="button"
            onClick={() => {
              clearCart();
              router.push("/");
            }}
            className="inline-flex items-center justify-center rounded-full bg-foreground px-5 py-3 text-sm font-semibold text-background hover:opacity-90"
          >
            Return home
          </button>
        </div>
      </div>
    </div>
  );
}
