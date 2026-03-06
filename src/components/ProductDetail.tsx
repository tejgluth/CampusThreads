"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/money";
import type { SelectedOption, ShopifyPoliciesExport, ShopifyProduct } from "@/lib/shopifyTypes";
import { useCartStore } from "@/store/cart";
import { useUiStore } from "@/store/ui";

function normalizeSelectedOptions(opts: SelectedOption[]) {
  const out = new Map<string, string>();
  for (const o of opts) out.set(o.name, o.value);
  return out;
}

function findVariant(product: ShopifyProduct, selected: Map<string, string>) {
  const variants = product.variants ?? [];
  return (
    variants.find((v) => {
      const vMap = normalizeSelectedOptions(v.selectedOptions ?? []);
      for (const [name, value] of selected.entries()) {
        if (vMap.get(name) !== value) return false;
      }
      return true;
    }) ?? null
  );
}

function firstSellableVariant(product: ShopifyProduct) {
  return product.variants.find((v) => v.availableForSale) ?? product.variants[0] ?? null;
}

export function ProductDetail({
  product,
  policies,
}: {
  product: ShopifyProduct;
  policies: ShopifyPoliciesExport;
}) {
  const openCart = useUiStore((s) => s.openCart);
  const addItem = useCartStore((s) => s.addItem);

  const images = useMemo(() => {
    const list = [];
    if (product.featuredImage) list.push(product.featuredImage);
    for (const img of product.images ?? []) {
      if (img.url && !list.some((x) => x.url === img.url)) list.push(img);
    }
    return list;
  }, [product]);

  const defaultVariant = useMemo(() => firstSellableVariant(product), [product]);
  const [selectedImage, setSelectedImage] = useState(0);

  const [selectedOptions, setSelectedOptions] = useState<Map<string, string>>(() => {
    const map = new Map<string, string>();
    for (const o of defaultVariant?.selectedOptions ?? []) map.set(o.name, o.value);
    return map;
  });

  const variant = useMemo(
    () => findVariant(product, selectedOptions) ?? defaultVariant,
    [product, selectedOptions, defaultVariant],
  );

  const [qty, setQty] = useState(1);

  const [inventory, setInventory] = useState<{
    configured: boolean;
    quantity: number | null;
  }>({ configured: false, quantity: null });

  useEffect(() => {
    const variantId = variant?.id;
    if (!variantId) return;

    const controller = new AbortController();
    fetch(`/api/inventory?variantId=${encodeURIComponent(variantId)}`, {
      signal: controller.signal,
      cache: "no-store",
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data || typeof data !== "object") return;
        const configured = Boolean((data as { configured?: unknown }).configured);
        const quantities = (data as { quantities?: unknown }).quantities as Record<string, unknown> | undefined;
        const quantityRaw = quantities ? quantities[variantId] : undefined;
        const quantity = typeof quantityRaw === "number" ? quantityRaw : null;
        setInventory({ configured, quantity });
        if (configured && typeof quantity === "number") {
          setQty((q) => Math.min(q, Math.max(1, quantity)));
        }
      })
      .catch(() => {
        // Ignore: inventory is optional and may not be configured yet.
      });

    return () => controller.abort();
  }, [variant?.id]);

  const maxQty =
    inventory.configured && typeof inventory.quantity === "number"
      ? Math.max(1, inventory.quantity)
      : 99;

  const canAdd = Boolean(variant?.availableForSale) && (inventory.quantity == null || inventory.quantity > 0);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 md:py-14">
      <div className="grid gap-10 md:grid-cols-2">
        <div>
          <div className="overflow-hidden rounded-3xl border border-border bg-card shadow-sm">
            <div className="relative aspect-square bg-black/5">
              {images[selectedImage]?.url ? (
                <Image
                  src={images[selectedImage].url}
                  alt={images[selectedImage].altText ?? product.title}
                  fill
                  priority
                  sizes="(max-width: 768px) 100vw, 50vw"
                  className="object-cover"
                />
              ) : null}
            </div>
          </div>

          {images.length > 1 ? (
            <div className="mt-4 grid grid-cols-4 gap-2 sm:grid-cols-6">
              {images.slice(0, 6).map((img, i) => (
                <button
                  key={img.url}
                  type="button"
                  onClick={() => setSelectedImage(i)}
                  className={cn(
                    "relative aspect-square overflow-hidden rounded-2xl border bg-card",
                    i === selectedImage
                      ? "border-accent"
                      : "border-border hover:border-foreground/20",
                  )}
                  aria-label={`Select image ${i + 1}`}
                >
                  <Image
                    src={img.url}
                    alt={img.altText ?? product.title}
                    fill
                    sizes="120px"
                    className="object-cover"
                  />
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <div className="md:pt-2">
          <div className="text-sm text-muted">{product.vendor ?? product.productType ?? ""}</div>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-foreground md:text-4xl">
            {product.title}
          </h1>

          {variant ? (
            <div className="mt-5 flex items-baseline gap-3">
              <div className="text-2xl font-semibold tracking-tight text-foreground">
                {formatMoney(variant.price)}
              </div>
              {variant.compareAtPrice?.amount ? (
                <div className="text-sm text-muted line-through">
                  {formatMoney(variant.compareAtPrice)}
                </div>
              ) : null}
            </div>
          ) : null}

          {inventory.configured && typeof inventory.quantity === "number" ? (
            <div className="mt-2 text-xs text-muted">
              {inventory.quantity > 0 ? `${inventory.quantity} in stock` : "Out of stock"}
            </div>
          ) : null}

          <div className="mt-6 space-y-5">
            {(product.options ?? []).map((opt) => {
              const selected = selectedOptions.get(opt.name) ?? "";
              return (
                <div key={opt.name}>
                  <div className="text-sm font-medium text-foreground">{opt.name}</div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {opt.values.map((v) => {
                      const active = v === selected;
                      return (
                        <button
                          key={v}
                          type="button"
                          onClick={() => setSelectedOptions((m) => new Map(m).set(opt.name, v))}
                          className={cn(
                            "rounded-full border px-4 py-2 text-sm transition",
                            active
                              ? "border-accent bg-accent/10 text-foreground"
                              : "border-border bg-background text-foreground hover:bg-black/5",
                          )}
                        >
                          {v}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}

            <div className="flex items-center justify-between rounded-2xl border border-border bg-card px-4 py-3">
              <div className="text-sm font-medium text-foreground">Quantity</div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-border bg-background hover:bg-black/5"
                  aria-label="Decrease quantity"
                >
                  –
                </button>
                <div className="w-10 text-center text-sm tabular-nums text-foreground">{qty}</div>
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.min(maxQty, q + 1))}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-border bg-background hover:bg-black/5"
                  aria-label="Increase quantity"
                >
                  +
                </button>
              </div>
            </div>

            <button
              type="button"
              disabled={!canAdd}
              onClick={() => {
                if (!variant) return;
                addItem(product.id, variant.id, qty, {
                  productId: product.id,
                  productHandle: product.handle,
                  productTitle: product.title,
                  variantId: variant.id,
                  variantTitle: variant.title,
                  selectedOptions: variant.selectedOptions ?? [],
                  price: variant.price,
                  image: product.featuredImage ?? product.images?.[0] ?? null,
                });
                openCart();
              }}
              className={cn(
                "mt-1 w-full rounded-full px-6 py-4 text-sm font-semibold transition",
                canAdd
                  ? "bg-foreground text-background hover:opacity-90"
                  : "cursor-not-allowed bg-black/10 text-muted",
              )}
            >
              {canAdd ? "Add to cart" : "Sold out"}
            </button>

            <div className="text-xs text-muted">
              Checkout is a placeholder.{" "}
              <Link href="/checkout" className="underline decoration-border hover:text-foreground">
                Learn more
              </Link>
              .
            </div>
          </div>

          <div className="mt-10 space-y-3">
            <details className="rounded-2xl border border-border bg-card px-5 py-4">
              <summary className="cursor-pointer list-none text-sm font-semibold text-foreground">
                Details
              </summary>
              <div
                className="prose prose-sm mt-4 max-w-none text-foreground/90"
                dangerouslySetInnerHTML={{ __html: product.descriptionHtml || "" }}
              />
            </details>

            <details className="rounded-2xl border border-border bg-card px-5 py-4">
              <summary className="cursor-pointer list-none text-sm font-semibold text-foreground">
                Shipping
              </summary>
              <div
                className="prose prose-sm mt-4 max-w-none text-foreground/90"
                dangerouslySetInnerHTML={{
                  __html:
                    policies.shippingPolicy?.body ||
                    "<p>Shipping details will be confirmed at checkout. Payments are coming soon.</p>",
                }}
              />
            </details>

            <details className="rounded-2xl border border-border bg-card px-5 py-4">
              <summary className="cursor-pointer list-none text-sm font-semibold text-foreground">
                Returns
              </summary>
              <div
                className="prose prose-sm mt-4 max-w-none text-foreground/90"
                dangerouslySetInnerHTML={{
                  __html:
                    policies.refundPolicy?.body ||
                    "<p>Return and refund policy details will be available soon.</p>",
                }}
              />
            </details>
          </div>
        </div>
      </div>
    </div>
  );
}
