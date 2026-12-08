// file: app/api/downloads/file/route.ts
import { NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getPacksMerged } from "@/lib/packs-server";
import { createPackDownloadUrl, downloadPackPdf } from "@/lib/pack-files";
import { recordDownloadWith } from "@/lib/download-track-core";
import { watermarkPdf } from "@/lib/pdf-watermark";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
    const supabase = await createClient();
    const {
        data: { user }
    } = await supabase.auth.getUser();

    if (!user?.email) {
        return NextResponse.redirect(new URL("/login", request.url));
    }

    const id = new URL(request.url).searchParams.get("id") ?? "";

    if (!id) {
        return NextResponse.json({ error: "Missing id" }, { status: 400 });
    }

    const { data: row } = await supabaseAdmin
        .from("downloads")
        .select("id, email, type, pack_slug")
        .eq("id", id)
        .ilike("email", user.email)
        .maybeSingle();

    if (!row || row.type !== "pack" || !row.pack_slug) {
        return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const packs = await getPacksMerged();
    const pack = packs.find((candidate) => candidate.id === row.pack_slug);

    if (!pack) {
        return NextResponse.json({ error: "Pack not found" }, { status: 404 });
    }

    const bytes = await downloadPackPdf(pack);

    if (!bytes) {
        // Never block a paying customer: fall back to a signed URL.
        const signed = await createPackDownloadUrl(pack);

        if (signed) {
            return NextResponse.redirect(signed);
        }

        return NextResponse.json(
            { error: "File is temporarily unavailable" },
            { status: 404 }
        );
    }

    let stamped: Uint8Array = bytes;

    try {
        stamped = await watermarkPdf(bytes, user.email);
    } catch (error) {
        // Watermarking must never break downloads.
        console.error("Watermark failed; serving original PDF:", error);
    }

    await recordDownloadWith(supabaseAdmin, { id, email: user.email });

    return new Response(Buffer.from(stamped), {
        headers: {
            "Content-Type": "application/pdf",
            "Content-Disposition": `attachment; filename="${pack.id}.pdf"`,
            "Cache-Control": "no-store"
        }
    });
}
