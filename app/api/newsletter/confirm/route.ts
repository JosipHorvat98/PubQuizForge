// file: app/api/newsletter/confirm/route.ts
import { NextResponse } from "next/server";
import { confirmNewsletter } from "@/lib/newsletter";

export const dynamic = "force-dynamic";

const SITE_URL =
    process.env.NEXT_PUBLIC_SITE_URL || "https://pubquizforge.com";

function redirectTo(status: "ok" | "invalid") {
    return NextResponse.redirect(
        `${SITE_URL}/newsletter/confirmed?status=${status}`
    );
}

export async function GET(request: Request) {
    const { searchParams } = new URL(request.url);
    const token = (searchParams.get("token") ?? "").trim();

    if (!token) {
        return redirectTo("invalid");
    }

    const email = await confirmNewsletter(token);

    return redirectTo(email ? "ok" : "invalid");
}
