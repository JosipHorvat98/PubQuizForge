// file: app/not-found.tsx
import Link from "next/link";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";

export default function NotFound() {
    return (
        <main className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
            <Header />

            <section className="section-space">
                <div className="container-shell max-w-3xl text-center">
                    <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-[var(--gold)]">
                        404
                    </p>

                    <h1 className="mt-4 text-5xl font-black leading-tight tracking-tight md:text-7xl">
                        This page went off-script.
                    </h1>

                    <p className="mx-auto mt-6 max-w-2xl text-lg leading-8 text-[var(--muted)]">
                        The page you are looking for does not exist, or it moved.
                        Try the quiz pack library — that is where the questions live.
                    </p>

                    <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
                        <Link
                            href="/#packs"
                            className="rounded-xl bg-[var(--gold)] px-6 py-3 text-sm font-extrabold text-black transition hover:bg-[var(--gold-strong)]"
                        >
                            Browse quiz packs
                        </Link>

                        <Link
                            href="/news"
                            className="rounded-xl border border-white/10 bg-white/5 px-6 py-3 text-sm font-bold text-white transition hover:bg-white/10"
                        >
                            Read the news
                        </Link>

                        <Link
                            href="/contact"
                            className="rounded-xl border border-white/10 bg-white/5 px-6 py-3 text-sm font-bold text-white transition hover:bg-white/10"
                        >
                            Contact us
                        </Link>
                    </div>
                </div>
            </section>

            <Footer />
        </main>
    );
}
