// file: app/packs/[slug]/page.tsx
"use client";

import Link from "next/link";
import Image from "next/image";
import { notFound, useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { CheckoutConsent } from "@/components/checkout-consent";
import { useCart } from "@/components/providers/cart-provider";
import { useMembership } from "@/components/providers/membership-provider";
import type { Pack } from "@/data/site";
import {
    packHasPdf,
    canAccessPackWithPlanId,
    packTier,
    PACK_TIER_LABEL
} from "@/lib/entitlements";
import { startCheckout } from "@/lib/checkout";
import { trackEvent } from "@/lib/analytics";
import { formatPrice, parsePriceToCents } from "@/lib/price";

export default function PackPage() {
    const params = useParams<{ slug: string }>();
    const { addItem } = useCart();
    const [quantity, setQuantity] = useState(1);
    const [consent, setConsent] = useState(false);
    const [isAdded, setIsAdded] = useState(false);
    const [showToast, setShowToast] = useState(false);
    const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const { entitlements } = useMembership();
    const [packList, setPackList] = useState<Pack[] | null>(null);

    useEffect(() => {
        let active = true;

        fetch("/api/packs")
            .then((response) => response.json())
            .then((data: { packs?: Pack[] }) => {
                if (active) {
                    setPackList(data.packs ?? []);
                }
            })
            .catch(() => {
                if (active) {
                    setPackList([]);
                }
            });

        return () => {
            active = false;
        };
    }, []);

    useEffect(() => {
        return () => {
            if (resetTimerRef.current) {
                clearTimeout(resetTimerRef.current);
            }

            if (toastTimerRef.current) {
                clearTimeout(toastTimerRef.current);
            }
        };
    }, []);

    if (!packList) {
        return (
            <main className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
                <Header />
                <section className="section-space">
                    <div className="container-shell">
                        <p className="text-sm text-[var(--muted)]">
                            Loading pack...
                        </p>
                    </div>
                </section>
                <Footer />
            </main>
        );
    }

    const foundPack = packList.find((item) => item.id === params.slug);

    if (!foundPack) {
        notFound();
    }

    const pack = foundPack;
    const unavailable = !packHasPdf(pack);
    const tier = packTier(pack);
    const tierLabel = PACK_TIER_LABEL[tier];
    const tierLocked = !canAccessPackWithPlanId(
        pack,
        entitlements?.planId ?? null
    );

    const relatedPacks = packList
        .filter((item) => item.category === pack.category && item.id !== pack.id)
        .slice(0, 3);

    function decreaseQuantity() {
        setQuantity((current) => Math.max(1, current - 1));
    }

    function increaseQuantity() {
        setQuantity((current) => current + 1);
    }

    function handleQuantityInput(value: string) {
        const parsed = Number(value);

        if (!Number.isFinite(parsed) || parsed < 1) {
            setQuantity(1);
            return;
        }

        setQuantity(Math.floor(parsed));
    }

    function handleAddToCart() {
        if (tierLocked || unavailable) {
            return;
        }

        for (let index = 0; index < quantity; index += 1) {
            addItem({
                id: pack.id,
                title: pack.title,
                price: formatPrice(pack.price)
            });
        }

        setIsAdded(true);
        setShowToast(true);

        if (resetTimerRef.current) {
            clearTimeout(resetTimerRef.current);
        }

        if (toastTimerRef.current) {
            clearTimeout(toastTimerRef.current);
        }

        resetTimerRef.current = setTimeout(() => {
            setIsAdded(false);
        }, 1500);

        toastTimerRef.current = setTimeout(() => {
            setShowToast(false);
        }, 2200);
    }

    async function handleBuyNow() {
        if (tierLocked || unavailable) {
            return;
        }

        if (!consent) {
            alert("Please accept the Terms and confirm immediate access first.");
            return;
        }

        trackEvent("begin_checkout", {
            source: "pack_page",
            pack: pack.id,
            quantity
        });

        try {
            const unitAmount = parsePriceToCents(pack.price) ?? 0;

            await startCheckout({
                mode: "payment",
                consent: true,
                productName: pack.title,
                unitAmount,
                quantity,
                slug: pack.id
            });
        } catch (error) {
            console.error(error);
            alert(error instanceof Error ? error.message : "Unable to start checkout.");
        }
    }

    return (
        <main className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
            <Header />

            <section className="section-space">
                <div className="container-shell grid gap-8 lg:grid-cols-[1.1fr_0.9fr] lg:items-start">
                    <div>
                        <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-[rgba(245,200,66,0.3)] bg-[var(--gold-dim)] px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-[var(--gold)]">
                            {pack.categoryLabel} · {tierLabel}
                        </div>

                        <h1 className="max-w-4xl text-5xl font-black leading-tight tracking-tight md:text-7xl">
                            {pack.title}
                        </h1>

                        <p className="mt-6 max-w-3xl text-lg leading-8 text-[var(--muted)]">
                            A ready-to-host quiz pack designed for fast setup and a polished quiz
                            night experience.
                        </p>
                    </div>

                    <aside className="rounded-[28px] border border-white/8 bg-[var(--surface)] p-6 md:p-8">
                        <div className="relative flex h-52 items-center justify-center overflow-hidden rounded-[24px] border border-white/8 bg-[var(--surface-2)]">
                            {pack.image ? (
                                <Image
                                    src={pack.image}
                                    alt={pack.title}
                                    fill
                                    sizes="(min-width: 768px) 40vw, 90vw"
                                    className="object-cover"
                                />
                            ) : (
                                <>
                                    <div
                                        className="absolute inset-0 opacity-35"
                                        style={{ background: pack.glow }}
                                    />
                                    <span className="relative text-6xl font-black uppercase tracking-wider text-white/85">
                                        {pack.title.charAt(0)}
                                    </span>
                                </>
                            )}
                        </div>

                        <div className="mt-6 text-5xl font-black tracking-tight text-[var(--gold)]">
                            {formatPrice(pack.price)}
                        </div>

                        <div className="mt-6">
                            <p className="mb-3 text-sm font-semibold text-[var(--muted)]">
                                Quantity
                            </p>

                            <div className="flex w-fit items-center overflow-hidden rounded-xl border border-white/10 bg-white/5">
                                <button
                                    type="button"
                                    onClick={decreaseQuantity}
                                    className="px-4 py-3 text-lg font-bold text-white hover:bg-white/10"
                                    aria-label="Decrease quantity"
                                >
                                    -
                                </button>

                                <input
                                    type="number"
                                    min={1}
                                    value={quantity}
                                    onChange={(event) => handleQuantityInput(event.target.value)}
                                    className="w-16 border-x border-white/10 bg-transparent px-2 py-3 text-center text-sm font-bold text-white outline-none"
                                />

                                <button
                                    type="button"
                                    onClick={increaseQuantity}
                                    className="px-4 py-3 text-lg font-bold text-white hover:bg-white/10"
                                    aria-label="Increase quantity"
                                >
                                    +
                                </button>
                            </div>
                        </div>

                        <CheckoutConsent
                            id="pack-consent"
                            checked={consent}
                            onChange={setConsent}
                        />

                        <div className="mt-4 grid gap-3">
                            {unavailable ? (
                                <>
                                    <p className="rounded-xl border border-amber-400/20 bg-amber-400/10 px-4 py-3 text-sm font-semibold text-amber-200">
                                        Temporarily unavailable — this pack isn&apos;t ready to buy yet.
                                    </p>
                                    <button
                                        type="button"
                                        disabled
                                        className="cursor-not-allowed rounded-xl border border-white/10 bg-white/5 px-5 py-3 text-sm font-bold text-[var(--muted)] opacity-70"
                                    >
                                        Temporarily unavailable
                                    </button>
                                </>
                            ) : tierLocked ? (
                                <>
                                    <p className="rounded-xl border border-[rgba(245,200,66,0.25)] bg-[var(--gold-dim)] px-4 py-3 text-sm font-semibold text-[var(--gold)]">
                                        This pack is available with a {tierLabel} membership or higher.
                                    </p>
                                    <Link
                                        href="/memberships"
                                        className="block rounded-xl bg-[var(--gold)] px-5 py-3 text-center text-sm font-extrabold text-black hover:bg-[var(--gold-strong)]"
                                    >
                                        View memberships
                                    </Link>
                                </>
                            ) : (
                                <>
                                    <button
                                        type="button"
                                        onClick={handleAddToCart}
                                        disabled={isAdded}
                                        className="rounded-xl bg-[var(--gold)] px-5 py-3 text-sm font-extrabold text-black transition duration-150 hover:bg-[var(--gold-strong)] disabled:cursor-not-allowed disabled:opacity-80"
                                    >
                                        {isAdded ? "Added!" : `Add ${quantity} to Cart`}
                                    </button>

                                    <button
                                        type="button"
                                        onClick={handleBuyNow}
                                        disabled={!consent}
                                        className="rounded-xl border border-white/10 bg-white/5 px-5 py-3 text-sm font-bold text-white hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-60"
                                    >
                                        Buy Now
                                    </button>
                                </>
                            )}
                        </div>
                    </aside>
                </div>
            </section>

            <section className="pb-20">
                <div className="container-shell">
                    <div className="mb-8">
                        <h2 className="text-3xl font-black tracking-tight md:text-4xl">
                            Related packs
                        </h2>
                    </div>

                    <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
                        {relatedPacks.map((item) => (
                            <article
                                key={item.id}
                                className="overflow-hidden rounded-3xl border border-white/8 bg-[var(--surface)]"
                            >
                                <div className="relative flex h-36 items-center justify-center overflow-hidden">
                                {item.image ? (
                                    <Image
                                        src={item.image}
                                        alt={item.title}
                                        fill
                                        sizes="(min-width: 1280px) 33vw, (min-width: 768px) 50vw, 100vw"
                                        className="object-cover"
                                    />
                                ) : (
                                    <>
                                        <div
                                            className="absolute inset-0 opacity-35"
                                            style={{ background: item.glow }}
                                        />
                                        <span className="relative text-4xl font-black uppercase tracking-wider text-white/85">
                                            {item.title.charAt(0)}
                                        </span>
                                    </>
                                )}
                            </div>

                                <div className="p-5">
                                    <div className="text-xs font-extrabold uppercase tracking-[0.18em] text-[var(--muted)]">
                                        {item.categoryLabel}
                                    </div>

                                    <h3 className="mt-2 text-xl font-bold">{item.title}</h3>

                                    <div className="mt-4 flex items-center justify-between gap-3">
                                        <span className="text-2xl font-black tracking-tight text-[var(--gold)]">
                                            {formatPrice(item.price)}
                                        </span>
                                        <Link
                                            href={`/packs/${item.id}`}
                                            prefetch={false}
                                            className="rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm font-bold text-white hover:bg-white/10"
                                        >
                                            View Pack
                                        </Link>
                                    </div>
                                </div>
                            </article>
                        ))}
                    </div>
                </div>
            </section>

            {showToast ? (
                <Link
                    href="/cart"
                    className="fixed right-4 top-24 z-[60] rounded-xl border border-green-500/20 bg-green-500/10 px-4 py-3 text-sm font-bold text-green-300 shadow-lg backdrop-blur-md transition hover:bg-green-500/15"
                >
                    Added {quantity} to cart. View cart →
                </Link>
            ) : null}

            <Footer />
        </main>
    );
}