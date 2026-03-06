import Image from "next/image";
import Link from "next/link";

import { ProductCard } from "@/components/ProductCard";
import { cn } from "@/lib/cn";
import { getAllProducts, getCollections } from "@/lib/catalog";

export default async function HomePage() {
  const [products, collections] = await Promise.all([getAllProducts(), getCollections()]);

  const heroImage =
    collections.find((c) => c.handle === "knight-life-hoodies")?.image ??
    products.find((p) => p.featuredImage?.url)?.featuredImage ??
    products.find((p) => p.images?.[0]?.url)?.images?.[0] ??
    null;

  const bestSellersTagged = products.filter((p) =>
    (p.tags ?? []).some((t) =>
      ["best-seller", "bestseller", "best seller"].includes(t.toLowerCase()),
    ),
  );
  const bestSellers = (bestSellersTagged.length ? bestSellersTagged : products).slice(0, 8);
  const featuredCollections = collections.filter((c) => c.handle !== "frontpage").slice(0, 3);

  const hasData = products.length > 0 || collections.length > 0;

  return (
    <div>
      <section className="mx-auto max-w-6xl px-4 py-10 md:py-14">
        <div className="relative overflow-hidden rounded-[28px] border border-border bg-card shadow-sm">
          <div className="relative h-[420px] w-full md:h-[520px]">
            {heroImage?.url ? (
              <Image
                src={heroImage.url}
                alt={heroImage.altText ?? "Campus Threads hero"}
                fill
                priority
                sizes="100vw"
                className="object-cover"
              />
            ) : (
              <div className="h-full w-full bg-[radial-gradient(1000px_600px_at_20%_10%,rgba(200,162,74,0.25),transparent_55%),radial-gradient(900px_500px_at_80%_0%,rgba(0,0,0,0.12),transparent_55%),linear-gradient(135deg,rgba(0,0,0,0.06),rgba(0,0,0,0.02))]" />
            )}
            <div className="absolute inset-0 bg-[linear-gradient(to_bottom,rgba(0,0,0,0.35),rgba(0,0,0,0.25),rgba(0,0,0,0.35))]" />
            <div className="absolute inset-0 flex items-center justify-center px-6 text-center">
              <div className="max-w-2xl">
                <h1 className="text-balance text-4xl font-semibold tracking-tight text-white md:text-6xl">
                  Browse our latest products
                </h1>
                <div className="mt-7 flex items-center justify-center gap-3">
                  <Link
                    href="/collections/all"
                    className="inline-flex items-center justify-center rounded-full border border-white/30 bg-white/10 px-6 py-3 text-sm font-semibold text-white backdrop-blur transition hover:bg-white/15"
                  >
                    Shop all
                  </Link>
                  <Link
                    href="/search"
                    className="inline-flex items-center justify-center rounded-full bg-white px-6 py-3 text-sm font-semibold text-black transition hover:opacity-90"
                  >
                    Search
                  </Link>
                </div>
                {!hasData ? (
                  <div className="mt-6 rounded-2xl border border-white/20 bg-white/10 p-4 text-left text-sm text-white/90">
                    Catalog not synced yet. Run{" "}
                    <span className="font-semibold">npm run sync:shopify</span> to export products
                    and media locally.
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      </section>

      {featuredCollections.length ? (
        <section className="mx-auto max-w-6xl px-4 pb-12">
          <div className="flex items-end justify-between gap-4">
            <h2 className="text-2xl font-semibold tracking-tight text-foreground md:text-3xl">
              Featured collections
            </h2>
            <Link
              href="/collections/all"
              className="text-sm font-medium text-muted hover:text-foreground"
            >
              Shop all
            </Link>
          </div>
          <div className="mt-6 grid gap-4 md:grid-cols-3">
            {featuredCollections.map((c) => (
              <Link
                key={c.handle}
                href={`/collections/${c.handle}`}
                className={cn(
                  "group relative overflow-hidden rounded-3xl border border-border bg-card shadow-sm transition",
                  "hover:-translate-y-0.5 hover:shadow-md",
                )}
              >
                <div className="relative aspect-[4/3] bg-black/5">
                  {c.image?.url ? (
                    <Image
                      src={c.image.url}
                      alt={c.image.altText ?? c.title}
                      fill
                      sizes="(max-width: 768px) 100vw, 33vw"
                      className="object-cover transition duration-500 group-hover:scale-[1.02]"
                    />
                  ) : null}
                  <div className="absolute inset-0 bg-[linear-gradient(to_bottom,transparent,rgba(0,0,0,0.45))]" />
                  <div className="absolute inset-x-0 bottom-0 p-5">
                    <div className="text-lg font-semibold tracking-tight text-white">{c.title}</div>
                    <div className="mt-1 text-sm text-white/80">Explore</div>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      {bestSellers.length ? (
        <section className="mx-auto max-w-6xl px-4 pb-16">
          <div className="flex items-end justify-between gap-4">
            <h2 className="text-2xl font-semibold tracking-tight text-foreground md:text-3xl">
              Best sellers
            </h2>
            <Link
              href="/collections/all"
              className="text-sm font-medium text-muted hover:text-foreground"
            >
              View all
            </Link>
          </div>
          <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-4">
            {bestSellers.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
