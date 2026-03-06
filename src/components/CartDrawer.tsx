"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/money";
import { useCartStore } from "@/store/cart";
import { useUiStore } from "@/store/ui";

function QtyButton({
  children,
  onClick,
  "aria-label": ariaLabel,
}: {
  children: React.ReactNode;
  onClick: () => void;
  "aria-label": string;
}) {
  return (
    <button
      type="button"
      aria-label={ariaLabel}
      onClick={onClick}
      className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border bg-background text-sm text-foreground transition hover:bg-black/5"
    >
      {children}
    </button>
  );
}

export function CartDrawer() {
  const isCartOpen = useUiStore((s) => s.isCartOpen);
  const openCart = useUiStore((s) => s.openCart);
  const closeCart = useUiStore((s) => s.closeCart);
  const setOpen = (open: boolean) => (open ? openCart() : closeCart());

  const lines = useCartStore((s) => s.lines);
  const removeItem = useCartStore((s) => s.removeItem);
  const updateQty = useCartStore((s) => s.updateQty);
  const totals = useCartStore((s) => s.getTotals());

  return (
    <Dialog.Root open={isCartOpen} onOpenChange={setOpen}>
      <Dialog.Portal>
        <Dialog.Overlay
          className={cn(
            "fixed inset-0 z-50 bg-black/30 backdrop-blur-sm",
            "transition-opacity duration-300",
            "data-[state=open]:opacity-100 data-[state=closed]:opacity-0",
          )}
          onClick={closeCart}
        />
        <Dialog.Content
          className={cn(
            "fixed right-0 top-0 z-50 h-dvh w-full max-w-md overflow-hidden border-l border-border bg-background shadow-2xl",
            "transition-transform duration-300",
            "data-[state=open]:translate-x-0 data-[state=closed]:translate-x-full",
          )}
        >
          <div className="flex h-full flex-col">
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <Dialog.Title className="text-base font-semibold tracking-tight text-foreground">
                Cart
              </Dialog.Title>
              <Dialog.Description className="sr-only">
                Review items in your cart and proceed to checkout (coming soon).
              </Dialog.Description>
              <Dialog.Close
                aria-label="Close cart"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-border bg-background transition hover:bg-black/5"
              >
                <X className="h-4 w-4" />
              </Dialog.Close>
            </div>

            <div className="flex-1 overflow-auto px-5 py-5">
              {lines.length === 0 ? (
                <div className="rounded-2xl border border-border bg-card p-6 text-sm text-muted">
                  Your cart is empty.
                  <div className="mt-4">
                    <Link
                      href="/collections/all"
                      onClick={closeCart}
                      className="inline-flex items-center justify-center rounded-full bg-foreground px-4 py-2 text-sm font-medium text-background hover:opacity-90"
                    >
                      Shop products
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  {lines.map((l) => (
                    <div
                      key={l.lineId}
                      className="flex gap-3 rounded-2xl border border-border bg-card p-3"
                    >
                      <div className="relative h-20 w-20 overflow-hidden rounded-xl bg-black/5">
                        {l.image?.url ? (
                          <Image
                            src={l.image.url}
                            alt={l.image.altText ?? l.productTitle}
                            fill
                            sizes="80px"
                            className="object-cover"
                          />
                        ) : null}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="truncate text-sm font-medium text-foreground">
                              {l.productTitle}
                            </div>
                            <div className="mt-0.5 truncate text-xs text-muted">
                              {l.variantTitle}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeItem(l.lineId)}
                            className="shrink-0 rounded-full border border-border px-2 py-1 text-xs text-muted hover:bg-black/5"
                          >
                            Remove
                          </button>
                        </div>

                        <div className="mt-3 flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <QtyButton
                              aria-label="Decrease quantity"
                              onClick={() => updateQty(l.lineId, l.quantity - 1)}
                            >
                              –
                            </QtyButton>
                            <div className="w-10 text-center text-sm tabular-nums text-foreground">
                              {l.quantity}
                            </div>
                            <QtyButton
                              aria-label="Increase quantity"
                              onClick={() => updateQty(l.lineId, l.quantity + 1)}
                            >
                              +
                            </QtyButton>
                          </div>
                          <div className="text-sm font-medium text-foreground">
                            {formatMoney(l.price)}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="border-t border-border px-5 py-5">
              <div className="flex items-center justify-between text-sm text-muted">
                <span>Subtotal</span>
                <span className="font-medium text-foreground">{formatMoney(totals.subtotal)}</span>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3">
                <Link
                  href="/cart"
                  onClick={closeCart}
                  className="inline-flex items-center justify-center rounded-full border border-border bg-background px-4 py-2 text-sm font-medium text-foreground hover:bg-black/5"
                >
                  View cart
                </Link>
                <Link
                  href="/checkout"
                  onClick={closeCart}
                  className="inline-flex items-center justify-center rounded-full bg-foreground px-4 py-2 text-sm font-medium text-background hover:opacity-90"
                >
                  Checkout
                </Link>
              </div>
              <div className="mt-3 text-xs text-muted">
                Checkout is a demo placeholder. Payments are coming soon.
              </div>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
