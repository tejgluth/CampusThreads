"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { ProductCard } from "@/components/ProductCard";
import type { ShopifyProduct } from "@/lib/shopifyTypes";

export function SearchClient({ products }: { products: ShopifyProduct[] }) {
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const results = useMemo(() => {
    const query = debounced.trim().toLowerCase();
    if (!query) return [];
    return products.filter((p) => {
      const hay = [p.title, p.vendor ?? "", p.productType ?? "", p.handle, (p.tags ?? []).join(" ")]
        .join(" ")
        .toLowerCase();
      return hay.includes(query);
    });
  }, [products, debounced]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 md:py-14">
      <h1 className="text-4xl font-semibold tracking-tight text-foreground md:text-5xl">Search</h1>
      <p className="mt-2 text-sm text-muted">Instant search across titles, tags, and vendors.</p>

      <div className="mt-6">
        <input
          value={q}
          onChange={(e) => {
            const next = e.target.value;
            setQ(next);
            if (timerRef.current) window.clearTimeout(timerRef.current);
            timerRef.current = window.setTimeout(() => setDebounced(next), 280);
          }}
          placeholder="Search products…"
          className="h-12 w-full max-w-xl rounded-full border border-border bg-background px-5 text-sm text-foreground shadow-sm outline-none focus:ring-2 focus:ring-accent/40"
        />
      </div>

      <div className="mt-8">
        {debounced.trim() ? (
          results.length ? (
            <>
              <div className="mb-4 text-sm text-muted">
                {results.length} {results.length === 1 ? "result" : "results"}
              </div>
              <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
                {results.map((p) => (
                  <ProductCard key={p.id} product={p} />
                ))}
              </div>
            </>
          ) : (
            <div className="rounded-2xl border border-border bg-card p-6 text-sm text-muted">
              No results for “{debounced.trim()}”.
            </div>
          )
        ) : (
          <div className="rounded-2xl border border-border bg-card p-6 text-sm text-muted">
            Type a query to search the catalog.
          </div>
        )}
      </div>
    </div>
  );
}
