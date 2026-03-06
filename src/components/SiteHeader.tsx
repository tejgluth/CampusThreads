"use client";

import { Menu, Search, ShoppingBag, User } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { Marquee } from "@/components/Marquee";
import { cn } from "@/lib/cn";
import type { ShopifyCollection, ShopifyPage, ShopifyShop } from "@/lib/shopifyTypes";
import { useCartStore } from "@/store/cart";
import { useUiStore } from "@/store/ui";

async function safeFetchJson<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export function SiteHeader() {
  const openCart = useUiStore((s) => s.openCart);
  const itemCount = useCartStore((s) => s.getItemCount());

  const [shop, setShop] = useState<ShopifyShop | null>(null);
  const [collections, setCollections] = useState<ShopifyCollection[]>([]);
  const [pages, setPages] = useState<ShopifyPage[]>([]);
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    safeFetchJson<ShopifyShop>("/shopify-data/shop.json").then((data) => {
      if (data) setShop(data);
    });
    safeFetchJson<ShopifyCollection[]>("/shopify-data/collections.json").then((data) => {
      if (data) setCollections(data);
    });
    safeFetchJson<ShopifyPage[]>("/shopify-data/pages.json").then((data) => {
      if (data) setPages(data);
    });
  }, []);

  const contactExists = useMemo(() => pages.some((p) => p.handle === "contact"), [pages]);
  const topCollections = useMemo(() => {
    return collections
      .slice()
      .filter((c) => c.handle !== "frontpage")
      .sort((a, b) => a.title.localeCompare(b.title))
      .slice(0, 10);
  }, [collections]);

  return (
    <header
      className={cn(
        "sticky top-0 z-40",
        "bg-background/80 backdrop-blur supports-[backdrop-filter]:bg-background/70",
        scrolled ? "border-b border-border shadow-sm" : "border-b border-transparent",
      )}
    >
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 md:py-4">
        <div className="flex flex-1 items-center gap-2">
          <button
            type="button"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-border bg-background hover:bg-black/5 md:hidden"
            aria-label="Open menu"
            onClick={() => setMobileOpen((v) => !v)}
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="hidden items-center gap-4 text-sm text-foreground md:flex">
            <Link href="/" className="hover:text-foreground/70">
              Home
            </Link>
            <details className="relative z-50">
              <summary className="cursor-pointer list-none hover:text-foreground/70">Shop</summary>
              <div className="absolute left-0 z-50 mt-3 w-72 overflow-hidden rounded-2xl border border-border bg-card shadow-lg">
                <div className="p-2">
                  <Link
                    href="/collections/all"
                    className="block rounded-xl px-3 py-2 text-sm font-medium hover:bg-black/5"
                  >
                    All products
                  </Link>
                  <div className="my-2 h-px bg-border" />
                  <div className="max-h-72 overflow-auto">
                    {topCollections.map((c) => (
                      <Link
                        key={c.handle}
                        href={`/collections/${c.handle}`}
                        className="block rounded-xl px-3 py-2 text-sm hover:bg-black/5"
                      >
                        {c.title}
                      </Link>
                    ))}
                    {!topCollections.length ? (
                      <div className="px-3 py-2 text-sm text-muted">No collections yet.</div>
                    ) : null}
                  </div>
                </div>
              </div>
            </details>
            {contactExists ? (
              <Link href="/pages/contact" className="hover:text-foreground/70">
                Contact
              </Link>
            ) : null}
          </div>
        </div>

        <div className="flex flex-1 justify-center">
          <Link
            href="/"
            className={cn(
              "inline-flex items-center justify-center",
              shop?.logo?.url ? "max-w-[220px] md:max-w-[340px]" : "",
            )}
            aria-label={shop?.name ?? "Campus Threads"}
          >
            {shop?.logo?.url ? (
              <Image
                src={shop.logo.url}
                alt={(shop.logo.altText?.trim() ? shop.logo.altText : shop.name) ?? "Campus Threads"}
                width={320}
                height={120}
                priority
                className="h-14 w-auto md:h-16"
              />
            ) : (
              <span className="font-logo text-2xl tracking-tight text-accent hover:opacity-90">
                Campus Threads
              </span>
            )}
          </Link>
        </div>

        <div className="flex flex-1 items-center justify-end gap-2">
          <Link
            href="/search"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-border bg-background hover:bg-black/5"
            aria-label="Search"
          >
            <Search className="h-5 w-5" />
          </Link>
          <button
            type="button"
            className="hidden h-10 w-10 items-center justify-center rounded-full border border-border bg-background hover:bg-black/5 md:inline-flex"
            aria-label="Account (coming soon)"
            disabled
          >
            <User className="h-5 w-5 opacity-40" />
          </button>
          <button
            type="button"
            onClick={openCart}
            className="relative inline-flex h-10 w-10 items-center justify-center rounded-full border border-border bg-background hover:bg-black/5"
            aria-label="Open cart"
          >
            <ShoppingBag className="h-5 w-5" />
            {itemCount > 0 ? (
              <span className="absolute -right-1 -top-1 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1 text-[11px] font-semibold text-background">
                {itemCount}
              </span>
            ) : null}
          </button>
        </div>
      </div>

      {mobileOpen ? (
        <div className="border-t border-border bg-background md:hidden">
          <div className="mx-auto max-w-6xl px-4 py-4">
            <div className="grid gap-2 text-sm">
              <Link
                href="/"
                onClick={() => setMobileOpen(false)}
                className="rounded-xl px-3 py-2 hover:bg-black/5"
              >
                Home
              </Link>
              <Link
                href="/collections/all"
                onClick={() => setMobileOpen(false)}
                className="rounded-xl px-3 py-2 hover:bg-black/5"
              >
                Shop all
              </Link>
              {topCollections.length ? (
                <div className="rounded-2xl border border-border bg-card p-2">
                  <div className="px-2 pb-2 text-xs font-semibold tracking-wide text-muted">
                    Collections
                  </div>
                  <div className="grid">
                    {topCollections.map((c) => (
                      <Link
                        key={c.handle}
                        href={`/collections/${c.handle}`}
                        onClick={() => setMobileOpen(false)}
                        className="rounded-xl px-3 py-2 hover:bg-black/5"
                      >
                        {c.title}
                      </Link>
                    ))}
                  </div>
                </div>
              ) : null}
              {contactExists ? (
                <Link
                  href="/pages/contact"
                  onClick={() => setMobileOpen(false)}
                  className="rounded-xl px-3 py-2 hover:bg-black/5"
                >
                  Contact
                </Link>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      <Marquee />
    </header>
  );
}
