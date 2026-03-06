import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { getPageByHandle } from "@/lib/catalog";

const CONTACT_EMAIL = "campusthreads01@gmail.com";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ handle: string }>;
}): Promise<Metadata> {
  const { handle } = await params;
  const page = await getPageByHandle(handle);
  if (!page) return {};
  return {
    title: page.seo?.title ?? page.title,
    description: page.seo?.description ?? page.bodySummary ?? undefined,
  };
}

export default async function ContentPage({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params;
  const page = await getPageByHandle(handle);
  if (!page) notFound();

  if (handle === "contact") {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10 md:py-14">
        <h1 className="text-4xl font-semibold tracking-tight text-foreground md:text-5xl">
          {page.title}
        </h1>
        <div className="mt-8 rounded-3xl border border-border bg-card p-8 text-sm text-muted shadow-sm">
          <p>
            Email us at{" "}
            <a className="font-semibold text-foreground underline" href={`mailto:${CONTACT_EMAIL}`}>
              {CONTACT_EMAIL}
            </a>
            .
          </p>
        </div>
        {page.body?.trim() ? (
          <div
            className="prose prose-zinc mt-8 max-w-none text-foreground/90"
            dangerouslySetInnerHTML={{ __html: page.body || "" }}
          />
        ) : null}
      </div>
    );
  }

  if (!page.body?.trim()) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10 md:py-14">
        <h1 className="text-4xl font-semibold tracking-tight text-foreground md:text-5xl">
          {page.title}
        </h1>
        <div className="mt-8 rounded-3xl border border-border bg-card p-8 text-sm text-muted shadow-sm">
          <p>This page has no content in the exported Shopify data.</p>
          <p className="mt-3">
            Edit <span className="font-mono text-xs">public/shopify-data/pages.json</span> to add
            content.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 md:py-14">
      <h1 className="text-4xl font-semibold tracking-tight text-foreground md:text-5xl">
        {page.title}
      </h1>
      <div
        className="prose prose-zinc mt-8 max-w-none text-foreground/90"
        dangerouslySetInnerHTML={{ __html: page.body || "" }}
      />
    </div>
  );
}
