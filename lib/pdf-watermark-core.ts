// file: lib/pdf-watermark-core.ts
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

/**
 * Stamps every page with "Licensed to <email> · pubquizforge.com".
 * Pure module (no server-only) so it can be unit tested from a script.
 */
export async function watermarkPdf(
    bytes: Uint8Array,
    label: string
): Promise<Uint8Array> {
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const safeLabel = label.replace(/[^\x20-\x7E]/g, "?").slice(0, 120);
    const text = `Licensed to ${safeLabel} · pubquizforge.com`;
    const size = 7;

    for (const page of doc.getPages()) {
        const { width } = page.getSize();
        const textWidth = font.widthOfTextAtSize(text, size);

        page.drawText(text, {
            x: Math.max(20, width - textWidth - 20),
            y: 12,
            size,
            font,
            color: rgb(0.45, 0.45, 0.45),
            opacity: 0.85
        });
    }

    return doc.save();
}
