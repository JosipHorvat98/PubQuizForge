// file: app/newsletter/confirmed/page.tsx
import Link from "next/link";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";

export const dynamic = "force-dynamic";

export default async function NewsletterConfirmedPage({
    searchParams
}: {
    searchParams: Promise<{ status?: string }>;
}) {
    const { status } = await searchParams;
    const ok = status === "ok";

    return (
        <main className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
            <Header />

            <section className="section-space">
                <div className="container-shell max-w-2xl text-center">
                    <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-[var(--gold)]">
                        Newsletter
                    </p>

                    <h1 className="mt-4 text-4xl font-black leading-tight tracking-tight md:text-6xl">
                        {ok ? "You're confirmed." : "That link didn't work."}
                    </h1>

                    <p className="mx-auto mt-6 max-w-xl text-lg leading-8 text-[var(--muted)]">
                        {ok
                            ? "Thanks for confirming your subscription. You'll get new packs, member offers and quiz-night tips — no spam, and you can unsubscribe at any time."
                            : "This confirmation link is invalid or has already been used. Try subscribing again from the footer form."}
                    </p>

                    <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
                        <Link
                            href="/#packs"
                            className="rounded-xl bg-[var(--gold)] px-6 py-3 text-sm font-extrabold text-black transition hover:bg-[var(--gold-strong)]"
                        >
                            Browse quiz packs
                        </Link>

                        <Link
                            href="/"
                            className="rounded-xl border border-white/10 bg-white/5 px-6 py-3 text-sm font-bold text-white transition hover:bg-white/10"
                        >
                            Back home
                        </Link>
                    </div>
                </div>
            </section>

            <Footer />
        </main>
    );
}
