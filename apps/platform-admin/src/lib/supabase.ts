import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";

export function getPublicConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !anonKey) return null;
  return { url, anonKey };
}

export async function createAdminAppServerClient() {
  const cfg = getPublicConfig();
  if (!cfg) {
    throw new Error("Supabase configuration missing.");
  }
  const cookieStore = await cookies();
  return createServerClient(cfg.url, cfg.anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          );
        } catch {
          // ignored in Server Component context
        }
      },
    },
  });
}

export function createServiceRoleClient() {
  if (typeof window !== "undefined") {
    throw new Error("Service role client is server-only.");
  }
  const cfg = getPublicConfig();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!cfg || !serviceKey) {
    throw new Error("Supabase service-role configuration missing.");
  }
  return createClient(cfg.url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
