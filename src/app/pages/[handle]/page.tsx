import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { getPageByHandle } from "@/lib/catalog";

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
