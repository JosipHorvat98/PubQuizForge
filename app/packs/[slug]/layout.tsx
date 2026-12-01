// file: app/packs/[slug]/layout.tsx
import type { Metadata } from "next";
import { getPacksMerged } from "@/lib/packs-server";
import { parsePriceToCents } from "@/lib/price";

type PackLayoutProps = {
    children: React.ReactNode;
    params: Promise<{ slug: string }>;
};

async function findPack(slug: string) {
    const packs = await getPacksMerged();

    return packs.find((pack) => pack.id === slug) ?? null;
}

export async function generateMetadata({
    params
}: {
    params: Promise<{ slug: string }>;
}): Promise<Metadata> {
    const { slug } = await params;
    const pack = await findPack(slug);

    if (!pack) {
        return { title: "Quiz pack not found" };
    }

    const title = `${pack.title} — ${pack.categoryLabel} quiz pack`;
    const description = `${pack.title}: 50 pub quiz questions with answers (${pack.categoryLabel}). Instant PDF download, ready for your quiz night.`;

    return {
        title,
        description,
        alternates: { canonical: `/packs/${pack.id}` },
        openGraph: {
            title,
            description,
            type: "website",
            url: `/packs/${pack.id}`,
            images: pack.image ? [{ url: pack.image }] : undefined
        }
    };
}

export default async function PackLayout({
    children,
    params
}: PackLayoutProps) {
    const { slug } = await params;
    const pack = await findPack(slug);

    if (!pack) {
        return <>{children}</>;
    }

    const base = (
        process.env.NEXT_PUBLIC_SITE_URL || "https://pubquizforge.com"
    ).replace(/\/+$/, "");
    const priceCents = parsePriceToCents(pack.price) ?? 0;

    const jsonLd = {
        "@context": "https://schema.org",
        "@type": "Product",
        name: pack.title,
        description: `${pack.title} — ${pack.categoryLabel} pub quiz pack with 50 questions and answers (PDF).`,
        ...(pack.image ? { image: [pack.image] } : {}),
        category: pack.categoryLabel,
        brand: { "@type": "Brand", name: "PubQuizForge" },
        offers: {
            "@type": "Offer",
            url: `${base}/packs/${pack.id}`,
            priceCurrency: "EUR",
            price: (priceCents / 100).toFixed(2),
            availability: pack.pdfPath
                ? "https://schema.org/InStock"
                : "https://schema.org/OutOfStock"
        }
    };

    return (
        <>
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
            />
            {children}
        </>
    );
}
