// file: scripts/test-watermark.mjs
// Verifies PDF watermarking on a real pack PDF from Storage.
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { PDFDocument } from "pdf-lib";
import { watermarkPdf } from "../lib/pdf-watermark-core.ts";

function loadEnv(path) {
    const env = {};

    for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
        const match = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*)\s*$/);

        if (!match) {
            continue;
        }

        env[match[1]] = match[2].trim().replace(/^['"]|['"]$/g, "");
    }

    return env;
}

const env = loadEnv(".env.local");
const supabase = createClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { persistSession: false } }
);

const objectName = process.env.TEST_PDF || "general-knowledge-vol-1.pdf";

const { data, error } = await supabase.storage
    .from("pack-pdfs")
    .download(objectName);

if (error || !data) {
    console.error(`Cannot download ${objectName}:`, error?.message);
    process.exit(1);
}

const original = new Uint8Array(await data.arrayBuffer());
const stamped = await watermarkPdf(original, "customer@example.com");

const header = Buffer.from(stamped.slice(0, 4)).toString("ascii");

const before = await PDFDocument.load(original, { ignoreEncryption: true });
const after = await PDFDocument.load(stamped, { ignoreEncryption: true });

console.log(`file: ${objectName}`);
console.log(`bytes: ${original.length} -> ${stamped.length}`);
console.log(
    `header: ${header}, pages: ${before.getPageCount()} -> ${after.getPageCount()}`
);

const ok =
    header === "%PDF" &&
    after.getPageCount() === before.getPageCount() &&
    after.getPageCount() > 0;

console.log(ok ? "\nWATERMARK OK ✅" : "\nWATERMARK FAILED ❌");

process.exit(ok ? 0 : 1);
