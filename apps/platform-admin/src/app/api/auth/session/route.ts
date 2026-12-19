import { NextResponse } from "next/server";
import { requireSuperAdmin } from "@/lib/auth";

export async function GET() {
  try {
    const session = await requireSuperAdmin();
    return NextResponse.json(
      { authenticated: true, session },
      { status: 200, headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch {
    return NextResponse.json(
      { authenticated: false, session: null },
      { status: 200, headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }
}
