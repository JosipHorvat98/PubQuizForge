// file: lib/analytics.ts
"use client";

import { track } from "@vercel/analytics";

type EventProps = Record<string, string | number | boolean | null | undefined>;

/** Funnel events for Vercel Analytics. Never throws into the UI. */
export function trackEvent(name: string, props?: EventProps): void {
    try {
        track(name, props);
    } catch {
        // analytics must never break the page
    }
}
