"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { ProductCard } from "@/components/ProductCard";
import { SkeletonProductCard } from "@/components/SkeletonProductCard";
import { cn } from "@/lib/cn";
import { getProductPriceRange } from "@/lib/pricing";
import type { ShopifyProduct } from "@/lib/shopifyTypes";

type SortKey = "featured" | "price-asc" | "price-desc";

function productMinPrice(p: ShopifyProduct) {
  const range = getProductPriceRange(p);
  if (!range) return Number.POSITIVE_INFINITY;
  const n = Number(range.min.amount);
  return Number.isFinite(n) ? n : Number.POSITIVE_INFINITY;
}

export function CollectionView({ title, products }: { title: string; products: ShopifyProduct[] }) {
  const [sort, setSort] = useState<SortKey>("featured");
  const [tag, setTag] = useState<string>("all");
  const [visibleCount, setVisibleCount] = useState<number>(12);
  const [isChanging, setIsChanging] = useState(false);
  const gridEndRef = useRef<HTMLDivElement | null>(null);
  const changeTimerRef = useRef<number | null>(null);

  const tags = useMemo(() => {
    const set = new Set<string>();
    for (const p of products) for (const t of p.tags ?? []) set.add(t);
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [products]);

  const filtered = useMemo(() => {
    if (tag === "all") return products;
    return products.filter((p) => (p.tags ?? []).includes(tag));
  }, [products, tag]);

  const sorted = useMemo(() => {
    const list = filtered.slice();
    if (sort === "price-asc") {
      list.sort((a, b) => productMinPrice(a) - productMinPrice(b));
    } else if (sort === "price-desc") {
      list.sort((a, b) => productMinPrice(b) - productMinPrice(a));
    }
    return list;
  }, [filtered, sort]);

  useEffect(() => {
    return () => {
      if (changeTimerRef.current) window.clearTimeout(changeTimerRef.current);
    };
  }, []);

  function beginChange() {
    if (changeTimerRef.current) window.clearTimeout(changeTimerRef.current);
    setIsChanging(true);
    changeTimerRef.current = window.setTimeout(() => setIsChanging(false), 220);
  }

  const visible = sorted.slice(0, visibleCount);
  const canLoadMore = visible.length < sorted.length;

  return (
    <div className="mx-auto max-w-6xl px-4 pb-16">
      <div className="pt-10 md:pt-14">
        <h1 className="text-4xl font-semibold tracking-tight text-foreground md:text-5xl">
          {title}
        </h1>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 text-sm text-muted">
            <label className="inline-flex items-center gap-2">
              <span>Tag</span>
              <select
                className={cn(
                  "h-10 rounded-full border border-border bg-background px-4 text-sm text-foreground",
                  "focus:outline-none focus:ring-2 focus:ring-accent/40",
                )}
                value={tag}
                onChange={(e) => {
                  setTag(e.target.value);
                  setVisibleCount(12);
                  beginChange();
                }}
              >
                <option value="all">All</option>
                {tags.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>

            <label className="inline-flex items-center gap-2">
              <span>Sort</span>
              <select
                className={cn(
                  "h-10 rounded-full border border-border bg-background px-4 text-sm text-foreground",
                  "focus:outline-none focus:ring-2 focus:ring-accent/40",
                )}
                value={sort}
                onChange={(e) => {
                  setSort(e.target.value as SortKey);
                  setVisibleCount(12);
                  beginChange();
                }}
              >
                <option value="featured">Featured</option>
                <option value="price-asc">Price: low to high</option>
                <option value="price-desc">Price: high to low</option>
              </select>
            </label>
          </div>

          <div className="text-sm text-muted">
            {sorted.length} {sorted.length === 1 ? "item" : "items"}
          </div>
        </div>
      </div>

      <div className="mt-8 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
        {isChanging
          ? Array.from({ length: Math.min(visibleCount, 12) }).map((_, i) => (
              <SkeletonProductCard key={i} />
            ))
          : visible.map((p) => <ProductCard key={p.id} product={p} />)}
      </div>

      <div ref={gridEndRef} />

      {canLoadMore ? (
        <div className="mt-10 flex justify-center">
          <button
            type="button"
            onClick={() => {
              setVisibleCount((n) => n + 12);
              setTimeout(() => gridEndRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
            }}
            className="rounded-full border border-border bg-background px-6 py-3 text-sm font-semibold text-foreground hover:bg-black/5"
          >
            Load more
          </button>
        </div>
      ) : null}
    </div>
  );
}
