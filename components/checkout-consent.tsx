// file: components/checkout-consent.tsx
"use client";

import Link from "next/link";

type CheckoutConsentProps = {
    id: string;
    checked: boolean;
    onChange: (checked: boolean) => void;
};

/**
 * EU consumer-law consent for digital content: immediate access + waiver of the
 * right of withdrawal once the download starts. Rendered before every checkout.
 */
export function CheckoutConsent({
    id,
    checked,
    onChange
}: CheckoutConsentProps) {
    return (
        <label
            htmlFor={id}
            className="mt-4 flex items-start gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-4 text-xs leading-5 text-[var(--muted)]"
        >
            <input
                id={id}
                type="checkbox"
                checked={checked}
                onChange={(event) => onChange(event.target.checked)}
                className="mt-0.5 size-4 shrink-0 accent-[var(--gold)]"
                required
            />
            <span>
                I agree to the{" "}
                <Link
                    href="/terms"
                    className="font-semibold text-white hover:text-[var(--gold)]"
                >
                    Terms of Service
                </Link>{" "}
                and confirm I want immediate access to the digital content. I
                understand I lose my right of withdrawal once the download
                starts — see the{" "}
                <Link
                    href="/refund"
                    className="font-semibold text-white hover:text-[var(--gold)]"
                >
                    Refund Policy
                </Link>
                .
            </span>
        </label>
    );
}
