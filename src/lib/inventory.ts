import "server-only";

import { getSupabaseServerClient, isSupabaseConfigured } from "@/lib/supabase/server";

export type VariantInventoryMap = Record<string, number>;

export async function getVariantInventoryByIds(variantIds: string[]): Promise<{
  configured: boolean;
  quantities: VariantInventoryMap;
  warning?: string;
}> {
  const ids = Array.from(
    new Set(
      (variantIds ?? [])
        .map((v) => (typeof v === "string" ? v.trim() : ""))
        .filter((v) => v.length > 0),
    ),
  ).slice(0, 100);

  const configured = await isSupabaseConfigured();
  if (!configured || ids.length === 0) return { configured, quantities: {} };

  const supabase = await getSupabaseServerClient();
  if (!supabase) return { configured: false, quantities: {} };

  const { data, error } = await supabase
    .from("inventory")
    .select("variant_id, quantity")
    .in("variant_id", ids);

  if (error) {
    return { configured: true, quantities: {}, warning: error.message };
  }

  const quantities: VariantInventoryMap = {};
  for (const row of data ?? []) {
    const id = (row as { variant_id?: unknown }).variant_id;
    const qty = (row as { quantity?: unknown }).quantity;
    if (typeof id === "string" && typeof qty === "number") quantities[id] = qty;
  }

  return { configured: true, quantities };
}

