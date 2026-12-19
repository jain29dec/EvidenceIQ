import { createClient } from "@supabase/supabase-js";
import {
  getSupabasePublicConfig,
  getSupabaseServiceRoleKey,
} from "./config";

/**
 * Server-only Supabase client with Service Role privileges.
 * Strictly reserved for college registration and Super Admin operations.
 * NEVER use this client for ordinary tenant queries or expose it to the browser.
 */
export function createSupabaseAdminClient() {
  if (typeof window !== "undefined") {
    throw new Error("Admin client cannot be instantiated in the browser.");
  }

  const cfg = getSupabasePublicConfig();
  const serviceKey = getSupabaseServiceRoleKey();

  if (!cfg || !serviceKey) {
    throw new Error(
      "Supabase admin configuration is incomplete. Set NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, and SUPABASE_SERVICE_ROLE_KEY."
    );
  }

  return createClient(cfg.url, serviceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
