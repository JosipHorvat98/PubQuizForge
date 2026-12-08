// file: scripts/smoke-test.mjs
// Pre-launch smoke test against the live site (or SMOKE_BASE_URL).

const BASE = process.env.SMOKE_BASE_URL || "https://pubquizforge.com";

const results = [];

function record(name, ok, detail = "") {
    results.push({ name, ok, detail });
    console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
}

async function checkPage(name, path, mustContain = []) {
    try {
        const response = await fetch(`${BASE}${path}`);
        const body = await response.text();
        const missing = mustContain.filter((needle) => !body.includes(needle));

        record(
            name,
            response.status === 200 && missing.length === 0,
            `HTTP ${response.status}${missing.length ? ` missing: ${missing.join(", ")}` : ""}`
        );

        return body;
    } catch (error) {
        record(name, false, error.message);
        return "";
    }
}

await checkPage("Home", "/");
await checkPage("Pack page + JSON-LD", "/packs/general-knowledge-vol-1", [
    "application/ld+json",
    "\"@type\":\"Product\""
]);
await checkPage("Memberships", "/memberships");
await checkPage("News", "/news");
await checkPage("Sitemap", "/sitemap.xml", ["/packs/", "/news/"]);
await checkPage("Robots", "/robots.txt", ["Sitemap:"]);
await checkPage("Newsletter confirmation page", "/newsletter/confirmed?status=ok");

// Sample PDF
try {
    const response = await fetch(`${BASE}/samples/free-sample.pdf`);
    const type = response.headers.get("content-type") ?? "";

    record(
        "Free sample PDF",
        response.status === 200 && type.includes("pdf"),
        `HTTP ${response.status} ${type}`
    );
} catch (error) {
    record("Free sample PDF", false, error.message);
}

// Packs API
try {
    const response = await fetch(`${BASE}/api/packs`);
    const data = await response.json();
    const packs = Array.isArray(data) ? data : data.packs ?? [];
    const withPdf = packs.filter((pack) => Boolean(pack.pdfPath)).length;

    record(
        "Packs API",
        response.status === 200 && packs.length >= 50 && withPdf >= 18,
        `HTTP ${response.status}, ${packs.length} packs, ${withPdf} with PDF`
    );
} catch (error) {
    record("Packs API", false, error.message);
}

// Webhook status (must be live + secret configured)
try {
    const response = await fetch(`${BASE}/api/webhook`);
    const data = await response.json();

    record(
        "Webhook status",
        response.status === 200 &&
            data.stripeKeyMode === "live" &&
            data.webhookSecretConfigured === true,
        JSON.stringify(data)
    );
} catch (error) {
    record("Webhook status", false, error.message);
}

// Custom 404
try {
    const response = await fetch(`${BASE}/definitely-not-a-page`, {
        redirect: "follow"
    });
    const body = await response.text();

    record(
        "Custom 404",
        response.status === 404 && body.includes("off-script"),
        `HTTP ${response.status}`
    );
} catch (error) {
    record("Custom 404", false, error.message);
}

// Invalid confirmation token redirects to the invalid page
try {
    const response = await fetch(`${BASE}/api/newsletter/confirm?token=bogus`, {
        redirect: "manual"
    });
    const location = response.headers.get("location") ?? "";

    record(
        "Confirm token redirect",
        response.status === 307 && location.includes("status=invalid"),
        `HTTP ${response.status} ${location}`
    );
} catch (error) {
    record("Confirm token redirect", false, error.message);
}

// Download tracking requires a signed-in user
try {
    const response = await fetch(`${BASE}/api/downloads/track`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: "test" })
    });

    record(
        "Download tracking auth guard",
        response.status === 401,
        `HTTP ${response.status}`
    );
} catch (error) {
    record("Download tracking auth guard", false, error.message);
}

// Watermarked file route requires a signed-in user (redirects to /login)
try {
    const response = await fetch(`${BASE}/api/downloads/file?id=test`, {
        redirect: "manual"
    });
    const location = response.headers.get("location") ?? "";

    record(
        "Watermarked download auth guard",
        (response.status === 307 || response.status === 308) &&
            location.includes("/login"),
        `HTTP ${response.status} ${location}`
    );
} catch (error) {
    record("Watermarked download auth guard", false, error.message);
}

const failed = results.filter((result) => !result.ok);

console.log(
    `\n${results.length - failed.length}/${results.length} checks passed`
);

process.exit(failed.length ? 1 : 0);
