import { NextResponse } from "next/server";

import { getVariantInventoryByIds } from "@/lib/inventory";

function parseVariantIds(reqUrl: string): string[] {
  const url = new URL(reqUrl);
  const single = url.searchParams.get("variantId");
  const multi = url.searchParams.getAll("variantIds");
  const csv = url.searchParams.get("variantIdsCsv");

  const out: string[] = [];
  if (single) out.push(single);
  for (const v of multi) out.push(v);
  if (csv) out.push(...csv.split(","));

  return out;
}

export async function GET(req: Request) {
  const variantIds = parseVariantIds(req.url);
  const result = await getVariantInventoryByIds(variantIds);

  const res = NextResponse.json(result);
  res.headers.set("cache-control", "no-store");
  return res;
}
