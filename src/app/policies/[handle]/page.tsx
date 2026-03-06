import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { getPolicyByHandle } from "@/lib/catalog";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ handle: string }>;
}): Promise<Metadata> {
  const { handle } = await params;
  const policy = await getPolicyByHandle(handle);
  if (!policy) return {};
  return { title: policy.title };
}

export default async function PolicyPage({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params;
  const policy = await getPolicyByHandle(handle);
  if (!policy) notFound();

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 md:py-14">
      <h1 className="text-4xl font-semibold tracking-tight text-foreground md:text-5xl">
        {policy.title}
      </h1>
      <div
        className="prose prose-zinc mt-8 max-w-none text-foreground/90"
        dangerouslySetInnerHTML={{ __html: policy.body || "" }}
      />
    </div>
  );
}
