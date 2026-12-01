// file: app/cart/page.tsx
"use client";

import Link from "next/link";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { CheckoutConsent } from "@/components/checkout-consent";
import { useCart } from "@/components/providers/cart-provider";
import { useMembership } from "@/components/providers/membership-provider";
import { startCheckout } from "@/lib/checkout";
import { trackEvent } from "@/lib/analytics";
import { formatCents, formatPrice, parsePriceToCents } from "@/lib/price";
import { useState } from "react";

function amountFromPrice(price: string): number {
    return (parsePriceToCents(price) ?? 0) / 100;
}

export default function CartPage() {
    const { items, removeItem, updateQuantity, clearCart } = useCart();
    const { isMember, entitlements } = useMembership();
    const [consent, setConsent] = useState(false);

    const discountPercent =
        isMember && entitlements ? entitlements.extraPackDiscount : 0;
    const hasMemberDiscount = discountPercent > 0;

    const hasDiscount = hasMemberDiscount;

    const memberFactor = (100 - discountPercent) / 100;
    const discountFactor = memberFactor;

    const summaryOriginal = items.reduce(
        (sum, item) => sum + amountFromPrice(item.price) * item.quantity,
        0
    );
    const summaryTotal = summaryOriginal * discountFactor;
    const savings = summaryOriginal - summaryTotal;

    async function handleCheckout() {
        if (!items.length) {
            return;
        }

        if (!consent) {
            alert("Please accept the Terms and confirm immediate access first.");
            return;
        }

        trackEvent("begin_checkout", {
            source: "cart",
            items: items.length
        });

        try {
            await startCheckout({
                mode: "payment",
                consent: true,
                items: items.map((item) => ({
                    id: item.id,
                    title: item.title,
                    price: item.price,
                    quantity: item.quantity
                }))
            });
        } catch (error) {
            console.error(error);
            alert(error instanceof Error ? error.message : "Unable to start checkout.");
        }
    }

    return (
        <main className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
            <Header />

            <section className="section-space pb-40">
                <div className="container-shell">
                    <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-[rgba(245,200,66,0.3)] bg-[var(--gold-dim)] px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-[var(--gold)]">
                        Cart
                    </div>

                    <h1 className="max-w-4xl text-5xl font-black leading-tight tracking-tight md:text-7xl">
                        Your cart.
                    </h1>

                    <p className="mt-6 max-w-3xl text-lg leading-8 text-[var(--muted)]">
                        Review your packs, adjust quantities, and continue to checkout when ready.
                    </p>

                    {!items.length ? (
                        <div className="mt-10 rounded-[28px] border border-white/8 bg-[var(--surface)] p-8">
                            <p className="text-[var(--muted)]">Your cart is empty.</p>

                            <div className="mt-6 flex flex-wrap gap-3">
                                <Link
                                    href="/#packs"
                                    className="rounded-xl bg-[var(--gold)] px-5 py-3 text-sm font-extrabold text-black hover:bg-[var(--gold-strong)]"
                                >
                                    Browse Packs
                                </Link>

                                <Link
                                    href="/memberships"
                                    className="rounded-xl border border-white/10 bg-white/5 px-5 py-3 text-sm font-bold text-white hover:bg-white/10"
                                >
                                    View Memberships
                                </Link>
                            </div>
                        </div>
                    ) : (
                        <>
                            <div className="mt-10 grid gap-4">
                                {items.map((item) => {
                                    const itemTotal = amountFromPrice(item.price) * item.quantity;
                                    const discountedTotal = itemTotal * discountFactor;

                                    return (
                                        <article
                                            key={item.id}
                                            className="rounded-[24px] border border-white/8 bg-[var(--surface)] p-5 md:p-6"
                                        >
                                            <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
                                                <div className="min-w-0">
                                                    <h2 className="text-2xl font-black tracking-tight">{item.title}</h2>
                                                    <p className="mt-2 text-sm text-[var(--muted)]">
                                                        Unit price:{" "}
                                                        {hasDiscount ? (
                                                            <>
                                                                <span className="line-through">{formatPrice(item.price)}</span>{" "}
                                                                <span className="font-semibold text-[var(--gold)]">
                                                                    {formatCents(
                                                                        Math.round(
                                                                            (parsePriceToCents(item.price) ?? 0) *
                                                                                discountFactor
                                                                        )
                                                                    )}
                                                                </span>{" "}
                                                                <span className="text-green-300">
                                                                    ({discountPercent}% off)
                                                                </span>
                                                            </>
                                                        ) : (
                                                            formatPrice(item.price)
                                                        )}
                                                    </p>
                                                </div>

                                                <div className="flex flex-col gap-4 md:items-end">
                                                    <div className="flex items-center overflow-hidden rounded-xl border border-white/10 bg-white/5">
                                                        <button
                                                            type="button"
                                                            onClick={() => updateQuantity(item.id, item.quantity - 1)}
                                                            className="px-4 py-3 text-lg font-bold text-white hover:bg-white/10"
                                                            aria-label={`Decrease quantity for ${item.title}`}
                                                        >
                                                            -
                                                        </button>

                                                        <input
                                                            type="number"
                                                            min={1}
                                                            value={item.quantity}
                                                            onChange={(event) =>
                                                                updateQuantity(
                                                                    item.id,
                                                                    Math.max(1, Number(event.target.value) || 1)
                                                                )
                                                            }
                                                            className="w-16 border-x border-white/10 bg-transparent px-2 py-3 text-center text-sm font-bold text-white outline-none"
                                                            aria-label={`Quantity for ${item.title}`}
                                                        />

                                                        <button
                                                            type="button"
                                                            onClick={() => updateQuantity(item.id, item.quantity + 1)}
                                                            className="px-4 py-3 text-lg font-bold text-white hover:bg-white/10"
                                                            aria-label={`Increase quantity for ${item.title}`}
                                                        >
                                                            +
                                                        </button>
                                                    </div>

                                                    <div className="flex items-center gap-3">
                                                        {hasDiscount ? (
                                                            <span className="text-sm font-semibold text-[var(--muted)] line-through">
                                                                {formatCents(Math.round(itemTotal * 100))}
                                                            </span>
                                                        ) : null}

                                                        <span className="text-xl font-black tracking-tight text-[var(--gold)]">
                                                            {formatCents(Math.round(discountedTotal * 100))}
                                                        </span>

                                                        <button
                                                            type="button"
                                                            onClick={() => removeItem(item.id)}
                                                            className="rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm font-bold text-white hover:bg-white/10"
                                                        >
                                                            Remove
                                                        </button>
                                                    </div>
                                                </div>
                                            </div>
                                        </article>
                                    );
                                })}
                            </div>

                            <p className="mt-6 text-xs text-[var(--muted)]">
                                Have a promo code? You can apply it on the next
                                (payment) step.
                            </p>

                            <div className="mt-8 flex flex-wrap gap-3">
                                <Link
                                    href="/#packs"
                                    className="rounded-xl border border-white/10 bg-white/5 px-5 py-3 text-sm font-bold text-white hover:bg-white/10"
                                >
                                    Continue Shopping
                                </Link>

                                <button
                                    type="button"
                                    onClick={clearCart}
                                    className="rounded-xl border border-red-500/20 bg-red-500/10 px-5 py-3 text-sm font-bold text-red-300 hover:bg-red-500/15"
                                >
                                    Clear Cart
                                </button>
                            </div>
                        </>
                    )}
                </div>
            </section>

            {items.length ? (
                <div className="fixed inset-x-0 bottom-0 z-50 border-t border-white/8 bg-black/75 backdrop-blur-xl">
                    <div className="container-shell flex flex-col gap-4 py-4 md:flex-row md:items-center md:justify-between">
                        <div>
                            <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-[var(--muted)]">
                                Order Summary
                            </p>
                            <div className="mt-1 flex items-center gap-3">
                                <span className="text-sm text-[var(--muted)]">
                                    {items.length} item{items.length === 1 ? "" : "s"}
                                </span>

                                {hasDiscount ? (
                                    <span className="text-lg font-semibold text-[var(--muted)] line-through">
                                        {formatCents(Math.round(summaryOriginal * 100))}
                                    </span>
                                ) : null}

                                <span className="text-2xl font-black tracking-tight text-[var(--gold)]">
                                    {formatCents(Math.round(summaryTotal * 100))}
                                </span>
                            </div>

                            {hasDiscount ? (
                                <p className="mt-1 text-xs font-semibold text-green-300">
                                    {hasMemberDiscount
                                        ? `${discountPercent}% member discount · `
                                        : ""}
                                    you save {formatCents(Math.round(savings * 100))}
                                </p>
                            ) : null}
                        </div>

                        <CheckoutConsent
                            id="cart-consent"
                            checked={consent}
                            onChange={setConsent}
                        />

                        <div className="mt-4 flex flex-col gap-3 sm:flex-row">
                            <Link
                                href="/#packs"
                                className="rounded-xl border border-white/10 bg-white/5 px-5 py-3 text-center text-sm font-bold text-white hover:bg-white/10"
                            >
                                Continue Shopping
                            </Link>

                            <button
                                type="button"
                                onClick={handleCheckout}
                                disabled={!consent}
                                className="rounded-xl bg-[var(--gold)] px-6 py-3 text-sm font-extrabold text-black hover:bg-[var(--gold-strong)] disabled:cursor-not-allowed disabled:opacity-60"
                            >
                                Checkout Now
                            </button>
                        </div>
                    </div>
                </div>
            ) : null}

            <Footer />
        </main>
    );
}