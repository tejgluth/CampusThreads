import { notFound } from "next/navigation";

import { CollectionView } from "@/components/CollectionView";
import { getCollectionByHandle } from "@/lib/catalog";

export default async function CollectionPage({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params;
  const data = await getCollectionByHandle(handle);
  if (!data) notFound();

  return <CollectionView title={data.collection.title} products={data.products} />;
}
