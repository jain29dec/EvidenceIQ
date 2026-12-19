import { NextResponse } from "next/server";
import { createAdminAppServerClient } from "@/lib/supabase";

export async function POST() {
  try {
    const supabase = await createAdminAppServerClient();
    const { error } = await supabase.auth.signOut();
    if (error) {
      return NextResponse.json(
        { error: "Failed to sign out." },
        { status: 500 }
      );
    }
    return NextResponse.json({ ok: true }, { status: 200 });
  } catch {
    return NextResponse.json({ error: "Failed to sign out." }, { status: 500 });
  }
}
