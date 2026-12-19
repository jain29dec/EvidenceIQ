import { NextResponse } from "next/server";
import {
  requireAuthenticatedUser,
  sanitizeContextForClient,
} from "@/lib/auth/session";
import { isSupabaseConfigured } from "@/lib/supabase/config";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
};

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      {
        configured: false,
        authenticated: false,
        context: null,
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const rawContext = await requireAuthenticatedUser();
    const context = sanitizeContextForClient(rawContext);
    return NextResponse.json(
      {
        configured: true,
        authenticated: true,
        context,
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch {
    return NextResponse.json(
      {
        configured: true,
        authenticated: false,
        context: null,
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  }
}
