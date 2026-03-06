import Link from "next/link";

import { getMenus, getPolicies } from "@/lib/catalog";

export async function SiteFooter() {
  const [policies, menus] = await Promise.all([getPolicies(), getMenus()]);
  const policyLinks = [
    policies.privacyPolicy ? { href: "/policies/privacy-policy", label: "Privacy" } : null,
    policies.refundPolicy ? { href: "/policies/refund-policy", label: "Refund" } : null,
    policies.shippingPolicy ? { href: "/policies/shipping-policy", label: "Shipping" } : null,
    policies.termsOfService ? { href: "/policies/terms-of-service", label: "Terms" } : null,
  ].filter(Boolean) as Array<{ href: string; label: string }>;

  const footerMenu = menus.find((m) => m.handle === "footer" || m.handle === "footer-menu") ?? null;
  const reservedHrefs = new Set(["/collections/all", "/search", "/cart"]);
  const footerLinks = (footerMenu?.items ?? [])
    .map((i) => ({ href: i.url, label: i.title }))
    .filter((l) => l.href.startsWith("/"))
    .filter((l) => !reservedHrefs.has(l.href));

  return (
    <footer className="border-t border-border bg-background">
      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-12 md:grid-cols-2">
        <div>
          <div className="font-logo text-xl text-accent">Campus Threads</div>
          <p className="mt-3 max-w-md text-sm text-muted">
            A clean, offline-first storefront demo powered by a Shopify export.
          </p>
        </div>
        <div className="grid gap-2 text-sm md:justify-self-end">
          <Link href="/collections/all" className="hover:text-foreground/70">
            Shop
          </Link>
          <Link href="/search" className="hover:text-foreground/70">
            Search
          </Link>
          <Link href="/cart" className="hover:text-foreground/70">
            Cart
          </Link>
          {footerLinks.map((l) => (
            <Link key={l.href} href={l.href} className="hover:text-foreground/70">
              {l.label}
            </Link>
          ))}
          {policyLinks.length ? (
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2 text-sm text-muted">
              {policyLinks.map((l) => (
                <Link key={l.href} href={l.href} className="hover:text-foreground/70">
                  {l.label}
                </Link>
              ))}
            </div>
          ) : null}
        </div>
      </div>
      <div className="border-t border-border py-4 text-center text-xs text-muted">
        © {new Date().getFullYear()} Campus Threads. Checkout coming soon.
      </div>
    </footer>
  );
}
