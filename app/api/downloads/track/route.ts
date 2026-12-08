// file: app/api/downloads/track/route.ts
import { NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { recordDownloadWith } from "@/lib/download-track-core";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
    const supabase = await createClient();
    const {
        data: { user }
    } = await supabase.auth.getUser();

    if (!user?.email) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = (await request.json().catch(() => ({}))) as { id?: string };
    const id = (body.id ?? "").trim();

    if (!id) {
        return NextResponse.json({ error: "Missing id" }, { status: 400 });
    }

    const result = await recordDownloadWith(supabaseAdmin, {
        id,
        email: user.email
    });

    return NextResponse.json({ ok: true, ...result });
}
