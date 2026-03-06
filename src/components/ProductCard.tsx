import Image from "next/image";

import { PrefetchLink } from "@/components/PrefetchLink";
import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/money";
import { getProductPriceRange } from "@/lib/pricing";
import type { ShopifyProduct } from "@/lib/shopifyTypes";

export function ProductCard({
  product,
  className,
}: {
  product: ShopifyProduct;
  className?: string;
}) {
  const href = `/products/${product.handle}`;
  const img = product.featuredImage ?? product.images?.[0] ?? null;
  const price = getProductPriceRange(product);

  return (
    <div className={cn("group", className)}>
      <PrefetchLink
        href={href}
        className="block overflow-hidden rounded-2xl border border-border bg-card shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
      >
        <div className="relative aspect-square w-full bg-[linear-gradient(135deg,rgba(0,0,0,0.04),rgba(0,0,0,0.02))]">
          {img?.url ? (
            <Image
              src={img.url}
              alt={img.altText ?? product.title}
              fill
              sizes="(max-width: 768px) 50vw, (max-width: 1200px) 33vw, 25vw"
              className="object-cover transition duration-500 group-hover:scale-[1.02]"
            />
          ) : null}
        </div>
        <div className="flex items-baseline justify-between gap-4 px-4 py-4">
          <div className="min-w-0">
            <div className="truncate text-[15px] font-medium text-foreground">{product.title}</div>
            <div className="mt-1 truncate text-sm text-muted">
              {product.vendor ?? product.productType ?? ""}
            </div>
          </div>
          <div className="shrink-0 text-[15px] font-medium text-foreground">
            {price ? (
              price.hasRange ? (
                <span>
                  {formatMoney(price.min)}–{formatMoney(price.max)}
                </span>
              ) : (
                <span>{formatMoney(price.min)}</span>
              )
            ) : (
              <span />
            )}
          </div>
        </div>
      </PrefetchLink>
    </div>
  );
}
