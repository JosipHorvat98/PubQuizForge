// file: components/newsletter-admin-client.tsx
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export type NewsletterAdminSubscriber = {
    id: string;
    email: string;
    is_active: boolean;
    source: string;
    created_at: string | null;
    unsubscribed_at: string | null;
    confirmed_at?: string | null;
};

function subscriberStatus(entry: NewsletterAdminSubscriber): string {
    if (!entry.is_active) {
        return "inactive";
    }

    // `undefined` means migration 006 is not applied yet (single opt-in).
    if (entry.confirmed_at === null) {
        return "pending";
    }

    return "active";
}

const inputClass =
    "w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white outline-none focus:border-white/25";

export function NewsletterAdminClient({
    subscribers,
    emailFrom = ""
}: {
    subscribers: NewsletterAdminSubscriber[];
    emailFrom?: string;
}) {
    const router = useRouter();
    const activeCount = subscribers.filter(
        (entry) => subscriberStatus(entry) === "active"
    ).length;
    const usesSandboxFrom = /resend\.dev/i.test(emailFrom);

    const [subject, setSubject] = useState("");
    const [text, setText] = useState("");
    const [sending, setSending] = useState(false);
    const [message, setMessage] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    const hasSubscribers = subscribers.length > 0;

    function handleExportCsv() {
        const header =
            "email,status,source,created_at,unsubscribed_at,confirmed_at";
        const rows = subscribers.map((entry) =>
            [
                `"${entry.email}"`,
                subscriberStatus(entry),
                `"${entry.source}"`,
                entry.created_at ?? "",
                entry.unsubscribed_at ?? "",
                entry.confirmed_at ?? ""
            ].join(",")
        );
        const csv = [header, ...rows].join("\n");

        const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = "newsletter-subscribers.csv";
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
    }
async function handleBroadcast() {
        if (!subject.trim() || !text.trim()) {
            setError("Subject and message are required.");
            return;
        }

        if (!activeCount) {
            setError("No active subscribers to send to.");
            return;
        }

        const ok = window.confirm(
            `Send this edition to ${activeCount} active subscriber(s)?`
        );

        if (!ok) {
            return;
        }

        setSending(true);
        setError(null);
        setMessage(null);

        try {
            const response = await fetch("/api/admin/newsletter", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ subject, text })
            });

            const result = (await response.json()) as {
                error?: string;
                sent?: number;
                failed?: number;
                errors?: string[];
            };

            if (!response.ok) {
                const detail = result.errors?.length
                    ? ` ${result.errors[0]}`
                    : "";
                throw new Error(
                    `${result.error ?? "Unable to send broadcast."}${detail}`
                );
            }

            const sent = result.sent ?? 0;
            const failed = result.failed ?? 0;

            if (failed > 0) {
                setMessage(
                    `Sent to ${sent} subscriber(s), ${failed} failed.` +
                        (result.errors?.length
                            ? ` First error — ${result.errors[0]}`
                            : "")
                );
            } else {
                setMessage(`Sent to ${sent} subscriber(s).`);
            }

            if (sent > 0) {
                setSubject("");
                setText("");
            }
        } catch (e) {
            setError(e instanceof Error ? e.message : "Unable to send broadcast.");
        } finally {
            setSending(false);
        }
    }

    async function handleUnsubscribe(email: string) {
        const ok = window.confirm(`Unsubscribe ${email}?`);

        if (!ok) {
            return;
        }

        setError(null);

        try {
            const response = await fetch("/api/admin/newsletter", {
                method: "DELETE",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email })
            });

            const result = (await response.json()) as { error?: string };

            if (!response.ok) {
                throw new Error(result.error ?? "Unable to unsubscribe.");
            }

            router.refresh();
        } catch (e) {
            setError(e instanceof Error ? e.message : "Unable to unsubscribe.");
        }
    }
return (
        <div className="grid gap-6">
            <div className="grid gap-6 lg:grid-cols-2">
                <div className="rounded-[28px] border border-white/8 bg-[var(--surface)] p-6 md:p-8">
                    <h2 className="text-xl font-black tracking-tight">Send an edition</h2>

                    {usesSandboxFrom ? (
                        <p className="mt-3 rounded-xl border border-amber-400/25 bg-amber-400/10 px-4 py-3 text-xs leading-6 text-amber-200">
                            Emails are sent from Resend&apos;s test address{" "}
                            (<code className="break-all">{emailFrom}</code>). Resend
                            only delivers test emails to your own Resend account
                            address. To email real subscribers, verify a domain at
                            resend.com/domains and set EMAIL_FROM to an address on
                            that domain.
                        </p>
                    ) : null}

                    <div className="mt-4 grid gap-4">
                        <div>
                            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
                                Subject
                            </label>
                            <input
                                className={inputClass}
                                value={subject}
                                onChange={(event) => setSubject(event.target.value)}
                                placeholder="New packs just landed"
                            />
                        </div>

                        <div>
                            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
                                Message
                            </label>
                            <textarea
                                className={`${inputClass} min-h-[160px]`}
                                value={text}
                                onChange={(event) => setText(event.target.value)}
                                placeholder={"Write your newsletter in plain text.\n\nLine breaks are preserved — no HTML needed."}
                            />
                            <p className="mt-2 text-xs text-[var(--muted)]">
                                Plain text only. Formatting and line breaks are
                                handled automatically.
                            </p>
                        </div>

                        <button
                            type="button"
                            onClick={() => void handleBroadcast()}
                            disabled={sending || activeCount === 0}
                            className="rounded-xl bg-[var(--gold)] px-5 py-3 text-sm font-extrabold text-black hover:bg-[var(--gold-strong)] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            {sending
                                ? "Sending..."
                                : `Broadcast to ${activeCount} subscriber${activeCount === 1 ? "" : "s"}`}
                        </button>

                        <p className="text-xs leading-6 text-[var(--muted)]">
                            Sends through Resend using the configured EMAIL_FROM.
                            For reliable bulk delivery, verify a custom domain in
                            Resend first.
                        </p>
                    </div>
                </div>

                <div className="rounded-[28px] border border-white/8 bg-[var(--surface)] p-6 md:p-8">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <h2 className="text-xl font-black tracking-tight">
                            Subscribers ({activeCount} active / {subscribers.length} total)
                        </h2>
                        <button
                            type="button"
                            onClick={handleExportCsv}
                            disabled={!hasSubscribers}
                            className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs font-bold text-white hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            Export CSV
                        </button>
                    </div>
                    {!hasSubscribers ? (
                        <p className="mt-4 rounded-2xl border border-white/8 bg-[var(--surface-2)] p-5 text-sm text-[var(--muted)]">
                            No subscribers yet. Anyone who signs up in the footer
                            appears here.
                        </p>
                    ) : (
                        <div className="mt-4 max-h-[420px] overflow-y-auto pr-1">
                            <div className="grid gap-2">
                                {subscribers.map((entry) => (
                                    <article
                                        key={entry.id}
                                        className="flex items-center gap-3 rounded-xl border border-white/8 bg-white/5 px-4 py-3"
                                    >
                                        <div className="min-w-0 flex-1">
                                            <div className="truncate font-semibold text-white">
                                                {entry.email}
                                            </div>
                                            <div className="text-xs text-[var(--muted)]">
                                                {entry.is_active ? "Active" : "Unsubscribed"} ·{" "}
                                                {entry.source} ·{" "}
                                                {entry.created_at
                                                    ? new Date(entry.created_at).toLocaleDateString()
                                                    : ""}
                                            </div>
                                        </div>
                                        {entry.is_active ? (
                                            <button
                                                type="button"
                                                onClick={() => void handleUnsubscribe(entry.email)}
                                                className="shrink-0 rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-1.5 text-xs font-bold text-red-300 hover:bg-red-500/15"
                                            >
                                                Unsubscribe
                                            </button>
                                        ) : null}
                                    </article>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {message ? (
                <p className="text-sm font-semibold text-green-300">{message}</p>
            ) : null}
            {error ? (
                <p className="text-sm font-semibold text-red-300">{error}</p>
            ) : null}
        </div>
    );
}
