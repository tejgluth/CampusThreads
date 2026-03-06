"use client";

import Image from "next/image";
import Link from "next/link";

import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/money";
import { useCartStore } from "@/store/cart";

export default function CartPage() {
  const lines = useCartStore((s) => s.lines);
  const removeItem = useCartStore((s) => s.removeItem);
  const updateQty = useCartStore((s) => s.updateQty);
  const totals = useCartStore((s) => s.getTotals());

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 md:py-14">
      <h1 className="text-4xl font-semibold tracking-tight text-foreground md:text-5xl">Cart</h1>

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
                className="flex flex-col gap-4 rounded-3xl border border-border bg-card p-4 shadow-sm sm:flex-row sm:items-center"
              >
                <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-2xl bg-black/5">
                  {l.image?.url ? (
                    <Image
                      src={l.image.url}
                      alt={l.image.altText ?? l.productTitle}
                      fill
                      sizes="96px"
                      className="object-cover"
                    />
                  ) : null}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-foreground">
                        {l.productTitle}
                      </div>
                      <div className="mt-1 truncate text-sm text-muted">{l.variantTitle}</div>
                    </div>
                    <div className="text-sm font-semibold text-foreground">
                      {formatMoney(l.price)}
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => updateQty(l.lineId, l.quantity - 1)}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-border bg-background hover:bg-black/5"
                        aria-label="Decrease quantity"
                      >
                        –
                      </button>
                      <div className="w-10 text-center text-sm tabular-nums text-foreground">
                        {l.quantity}
                      </div>
                      <button
                        type="button"
                        onClick={() => updateQty(l.lineId, l.quantity + 1)}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-border bg-background hover:bg-black/5"
                        aria-label="Increase quantity"
                      >
                        +
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeItem(l.lineId)}
                      className={cn(
                        "rounded-full border border-border px-4 py-2 text-sm text-muted hover:bg-black/5",
                      )}
                    >
                      Remove
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <aside className="h-fit rounded-3xl border border-border bg-card p-6 shadow-sm">
            <div className="text-lg font-semibold tracking-tight text-foreground">Summary</div>
            <div className="mt-4 flex items-center justify-between text-sm text-muted">
              <span>Subtotal</span>
              <span className="font-semibold text-foreground">{formatMoney(totals.subtotal)}</span>
            </div>
            <div className="mt-1 text-xs text-muted">
              Taxes and shipping are shown at checkout (coming soon).
            </div>

            <Link
              href="/checkout"
              className="mt-6 inline-flex w-full items-center justify-center rounded-full bg-foreground px-5 py-3 text-sm font-semibold text-background hover:opacity-90"
            >
              Checkout
            </Link>
            <Link
              href="/collections/all"
              className="mt-3 inline-flex w-full items-center justify-center rounded-full border border-border bg-background px-5 py-3 text-sm font-semibold text-foreground hover:bg-black/5"
            >
              Continue shopping
            </Link>
          </aside>
        </div>
      )}
    </div>
  );
}
