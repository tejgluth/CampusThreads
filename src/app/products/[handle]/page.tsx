import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ProductDetail } from "@/components/ProductDetail";
import { getPolicies, getProductByHandle } from "@/lib/catalog";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ handle: string }>;
}): Promise<Metadata> {
  const { handle } = await params;
  const product = await getProductByHandle(handle);
  if (!product) return {};
  return {
    title: product.title,
    description: product.vendor ?? product.productType ?? undefined,
  };
}

export default async function ProductPage({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params;
  const [product, policies] = await Promise.all([getProductByHandle(handle), getPolicies()]);
  if (!product) notFound();

  return <ProductDetail product={product} policies={policies} />;
}
