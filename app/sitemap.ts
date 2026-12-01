// file: app/sitemap.ts
import type { MetadataRoute } from "next";
import { packs } from "@/data/site";
import { supabaseAdmin } from "@/lib/supabase-admin";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
    const base = (
        process.env.NEXT_PUBLIC_SITE_URL || "https://pubquizforge.com"
    ).replace(/\/+$/, "");
    const now = new Date();

    const staticRoutes = [
        "",
        "/about",
        "/news",
        "/contact",
        "/custom-questions",
        "/memberships",
        "/faq",
        "/privacy",
        "/terms",
        "/refund",
        "/shipping",
        "/cookies",
        "/impressum",
        "/legal",
        "/round-explainer"
    ];

    let newsEntries: MetadataRoute.Sitemap = [];

    try {
        const { data: posts } = await supabaseAdmin
            .from("news_posts")
            .select("slug, published_at, updated_at, created_at")
            .eq("is_published", true)
            .order("published_at", { ascending: false })
            .limit(500);

        newsEntries = (posts ?? []).map((post) => ({
            url: `${base}/news/${post.slug}`,
            lastModified: new Date(
                post.updated_at ??
                    post.published_at ??
                    post.created_at ??
                    now.toISOString()
            ),
            changeFrequency: "monthly" as const,
            priority: 0.6
        }));
    } catch (error) {
        console.error("sitemap: unable to load news posts:", error);
    }

    return [
        ...staticRoutes.map((route) => ({
            url: `${base}${route}`,
            lastModified: now,
            changeFrequency: "weekly" as const,
            priority: route === "" ? 1 : 0.7
        })),
        ...packs.map((pack) => ({
            url: `${base}/packs/${pack.id}`,
            lastModified: now,
            changeFrequency: "monthly" as const,
            priority: 0.6
        })),
        ...newsEntries
    ];
}
