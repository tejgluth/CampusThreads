import { SearchClient } from "@/components/SearchClient";
import { getAllProducts } from "@/lib/catalog";

export default async function SearchPage() {
  const products = await getAllProducts();
  return <SearchClient products={products} />;
}

