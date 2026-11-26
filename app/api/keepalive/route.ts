import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

// Called once a day by the Vercel cron in vercel.json so a free Supabase
// project never sits idle long enough to be paused.
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return NextResponse.json({ ok: true, skipped: "supabase not configured" });

  // Row Level Security returns no rows to an anonymous caller, but the query
  // still reaches the database, which is what counts as activity.
  const sb = createClient(url, key, { auth: { persistSession: false } });
  const { error } = await sb.from("chapters").select("id").limit(1);
  return NextResponse.json({ ok: !error, at: new Date().toISOString(), error: error?.message });
}
