import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-16">
      <div className="rounded-3xl border border-border bg-card p-10 shadow-sm">
        <div className="text-sm font-semibold tracking-wide text-accent">404</div>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-foreground">
          Page not found
        </h1>
        <p className="mt-3 text-sm text-muted">
          That link doesn’t match anything in this offline catalog.
        </p>
        <div className="mt-7 flex flex-wrap gap-3">
          <Link
            href="/"
            className="inline-flex items-center justify-center rounded-full bg-foreground px-5 py-3 text-sm font-semibold text-background hover:opacity-90"
          >
            Home
          </Link>
          <Link
            href="/collections/all"
            className="inline-flex items-center justify-center rounded-full border border-border bg-background px-5 py-3 text-sm font-semibold text-foreground hover:bg-black/5"
          >
            Shop
          </Link>
        </div>
      </div>
    </div>
  );
}
