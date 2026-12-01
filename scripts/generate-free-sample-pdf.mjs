// file: scripts/generate-free-sample-pdf.mjs
// Generates public/samples/free-sample.pdf (10 questions + answer key).
// Requires pdf-lib locally: npm i -D pdf-lib (not a runtime dependency).
import { mkdirSync, writeFileSync } from "node:fs";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

const questions = [
    ["Which planet is known as the Red Planet?", "Mars"],
    ["What is the capital of Australia?", "Canberra"],
    ["Who painted the Mona Lisa?", "Leonardo da Vinci"],
    ["Which ocean is the largest by area?", "The Pacific Ocean"],
    ["In which year did the Berlin Wall fall?", "1989"],
    ["What is the chemical symbol for gold?", "Au"],
    ["Which band released the song Bohemian Rhapsody?", "Queen"],
    ["How many players from each team start a football match?", "11"],
    ["Which river flows through Cairo?", "The Nile"],
    ["Who wrote Romeo and Juliet?", "William Shakespeare"]
];

const doc = await PDFDocument.create();
const bold = await doc.embedFont(StandardFonts.HelveticaBold);
const regular = await doc.embedFont(StandardFonts.Helvetica);

const pageWidth = 595.28;
const pageHeight = 841.89;
const margin = 56;
const gold = rgb(0.96, 0.78, 0.26);
const ink = rgb(0.09, 0.09, 0.11);
const muted = rgb(0.38, 0.38, 0.42);

function wrap(text, font, size, maxWidth) {
    const words = text.split(/\s+/);
    const lines = [];
    let current = "";

    for (const word of words) {
        const next = current ? `${current} ${word}` : word;

        if (font.widthOfTextAtSize(next, size) <= maxWidth) {
            current = next;
        } else {
            if (current) {
                lines.push(current);
            }
            current = word;
        }
    }

    if (current) {
        lines.push(current);
    }

    return lines;
}

// --- Page 1: questions ---
const page1 = doc.addPage([pageWidth, pageHeight]);

page1.drawRectangle({
    x: 0,
    y: pageHeight - 120,
    width: pageWidth,
    height: 120,
    color: rgb(0.07, 0.07, 0.09)
});

page1.drawText("PubQuizForge", {
    x: margin,
    y: pageHeight - 58,
    size: 26,
    font: bold,
    color: gold
});

page1.drawText("Free Sample Pack", {
    x: margin,
    y: pageHeight - 86,
    size: 16,
    font: bold,
    color: rgb(1, 1, 1)
});

page1.drawText("10 questions from a full 50-question quiz pack", {
    x: margin,
    y: pageHeight - 106,
    size: 10,
    font: regular,
    color: rgb(0.75, 0.75, 0.78)
});

let y = pageHeight - 160;

page1.drawText("Questions", {
    x: margin,
    y,
    size: 13,
    font: bold,
    color: ink
});

y -= 28;

questions.forEach(([question], index) => {
    const lines = wrap(`${index + 1}. ${question}`, regular, 11, pageWidth - margin * 2);
    const blockHeight = lines.length * 16 + 12;

    if (y - blockHeight < margin + 60) {
        return;
    }

    for (const line of lines) {
        page1.drawText(line, {
            x: margin,
            y,
            size: 11,
            font: regular,
            color: ink
        });
        y -= 16;
    }

    y -= 12;
});

page1.drawText(
    "Answers on the next page. Full packs (50 questions + answers) at pubquizforge.com",
    {
        x: margin,
        y: margin,
        size: 8.5,
        font: regular,
        color: muted
    }
);

// --- Page 2: answers + CTA ---
const page2 = doc.addPage([pageWidth, pageHeight]);

page2.drawText("Answer key", {
    x: margin,
    y: pageHeight - 70,
    size: 18,
    font: bold,
    color: ink
});

let answerY = pageHeight - 110;

questions.forEach(([question, answer], index) => {
    page2.drawText(`${index + 1}. ${answer}`, {
        x: margin,
        y: answerY,
        size: 11,
        font: regular,
        color: ink
    });

    answerY -= 18;
});

page2.drawRectangle({
    x: margin,
    y: 120,
    width: pageWidth - margin * 2,
    height: 96,
    color: rgb(0.96, 0.95, 0.92),
    borderColor: gold,
    borderWidth: 1.5
});

page2.drawText("Want the full quiz night, ready to host?", {
    x: margin + 18,
    y: 185,
    size: 13,
    font: bold,
    color: ink
});

page2.drawText("50-question PDF packs with answers, themed rounds and memberships.", {
    x: margin + 18,
    y: 165,
    size: 10,
    font: regular,
    color: muted
});

page2.drawText("pubquizforge.com", {
    x: margin + 18,
    y: 143,
    size: 11,
    font: bold,
    color: rgb(0.55, 0.42, 0.05)
});

const bytes = await doc.save();

mkdirSync("public/samples", { recursive: true });
writeFileSync("public/samples/free-sample.pdf", bytes);

console.log(`Wrote public/samples/free-sample.pdf (${bytes.length} bytes)`);
