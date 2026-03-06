import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

type SupabaseEnv = {
  SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
};

async function readEnv(): Promise<SupabaseEnv> {
  // Cloudflare Workers / OpenNext runtime env
  try {
    const mod = await import("@opennextjs/cloudflare");
    if (typeof mod.getCloudflareContext === "function") {
      const ctx = mod.getCloudflareContext();
      const env = ctx?.env as Record<string, unknown> | undefined;
      if (env) {
        return {
          SUPABASE_URL: typeof env.SUPABASE_URL === "string" ? env.SUPABASE_URL : undefined,
          SUPABASE_ANON_KEY: typeof env.SUPABASE_ANON_KEY === "string" ? env.SUPABASE_ANON_KEY : undefined,
          SUPABASE_SERVICE_ROLE_KEY:
            typeof env.SUPABASE_SERVICE_ROLE_KEY === "string" ? env.SUPABASE_SERVICE_ROLE_KEY : undefined,
        };
      }
    }
  } catch {
    // Ignore and fall back to process.env
  }

  // Node (next dev / build) env
  const env = typeof process !== "undefined" ? process.env : undefined;
  return {
    SUPABASE_URL: env?.SUPABASE_URL,
    SUPABASE_ANON_KEY: env?.SUPABASE_ANON_KEY,
    SUPABASE_SERVICE_ROLE_KEY: env?.SUPABASE_SERVICE_ROLE_KEY,
  };
}

let clientPromise: Promise<SupabaseClient | null> | null = null;
let configuredPromise: Promise<boolean> | null = null;

export async function isSupabaseConfigured(): Promise<boolean> {
  if (configuredPromise) return configuredPromise;
  configuredPromise = (async () => {
    const env = await readEnv();
    return Boolean(env.SUPABASE_URL && (env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_ANON_KEY));
  })();
  return configuredPromise;
}

export async function getSupabaseServerClient(): Promise<SupabaseClient | null> {
  if (clientPromise) return clientPromise;

  clientPromise = (async () => {
    const env = await readEnv();
    const url = env.SUPABASE_URL;
    const key = env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_ANON_KEY;
    if (!url || !key) return null;

    const mod = await import("@supabase/supabase-js");
    return mod.createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { fetch },
    });
  })();

  return clientPromise;
}
