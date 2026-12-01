// file: scripts/build-human-body-docx.mjs
// Builds a Word .docx for the "Human Body Basics" quiz pack, matching the exact
// styling used by the existing packs (Arial, navy headings, red question numbers,
// beige answer rows). Writes the OOXML parts into a folder that is zipped after.
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";

const OUT_DIR = process.argv[2] || "tmp/human-body-docx";

const esc = (s) =>
  String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

const FONT = '<w:rFonts w:ascii="Arial" w:hAnsi="Arial"/>';

const title = (text) =>
  `<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr>${FONT}<w:b/><w:color w:val="18243A"/><w:sz w:val="44"/></w:rPr><w:t>${esc(text)}</w:t></w:r></w:p>`;

const subtitle = (text) =>
  `<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr>${FONT}<w:color w:val="6B6A68"/><w:sz w:val="18"/></w:rPr><w:t>${esc(text)}</w:t></w:r></w:p>`;

const section = (text) =>
  `<w:p><w:pPr><w:spacing w:before="180" w:after="100"/></w:pPr><w:r><w:rPr>${FONT}<w:b/><w:color w:val="18243A"/><w:sz w:val="26"/></w:rPr><w:t>${esc(text)}</w:t></w:r></w:p>`;

const question = (n, diff, text) =>
  `<w:p><w:pPr><w:keepNext/><w:spacing w:after="40"/></w:pPr><w:r><w:rPr>${FONT}<w:b/><w:color w:val="C44B3F"/><w:sz w:val="20"/></w:rPr><w:t xml:space="preserve">${n}. [${esc(diff)}]  </w:t></w:r><w:r><w:rPr>${FONT}<w:color w:val="18243A"/><w:sz w:val="20"/></w:rPr><w:t>${esc(text)}</w:t></w:r></w:p>`;

const answer = (text) =>
  `<w:p><w:pPr><w:spacing w:after="140"/><w:shd w:fill="E9E1D3"/></w:pPr><w:r><w:rPr>${FONT}<w:b/><w:sz w:val="19"/></w:rPr><w:t xml:space="preserve">Answer: </w:t></w:r><w:r><w:rPr>${FONT}<w:sz w:val="19"/></w:rPr><w:t>${esc(text)}</w:t></w:r></w:p>`;

const sections = [
  {
    name: "SKELETON & BONES",
    items: [
      {
        d: "Easy",
        q: "A newborn baby has around 300 separate bones, but many of them fuse together during childhood. How many bones does a fully grown adult human skeleton have?",
        a: "206"
      },
      {
        d: "Medium",
        q: "The smallest bone in the human body is so tiny it could sit on the tip of a pencil eraser, yet it is essential for hearing. What is it called?",
        a: "The stapes (also called the stirrup), in the middle ear"
      },
      {
        d: "Easy",
        q: "Running from the hip down to the knee, this is the longest and heaviest bone in the body, and one of the strongest. What is it called?",
        a: "The femur (thigh bone)"
      },
      {
        d: "Hard",
        q: "Almost every bone in the body is connected to another bone — except for one small bone in the throat that floats on its own. What is it called?",
        a: "The hyoid bone"
      },
      {
        d: "Easy",
        q: "The kneecap is a small, flat, round bone that shields the knee joint. What is its proper anatomical name?",
        a: "The patella"
      },
      {
        d: "Easy",
        q: "The collarbone is one of the most commonly broken bones in the human body. What is its anatomical name?",
        a: "The clavicle"
      },
      {
        d: "Medium",
        q: "The human hand is remarkably intricate. How many separate bones does a single hand contain?",
        a: "27"
      },
      {
        d: "Medium",
        q: "Despite having to carry the entire weight of the body, the human foot actually contains one bone fewer than the hand. How many bones are there in a single human foot?",
        a: "26"
      },
      {
        d: "Easy",
        q: "A human has twelve pairs of curved bones forming a cage that protects the heart and lungs. What are these bones called?",
        a: "Ribs"
      },
      {
        d: "Medium",
        q: "The spine is built from a stack of individual bones — 33 of them in total. What is the name for a single one of those bones?",
        a: "A vertebra"
      }
    ]
  },
  {
    name: "HEART, BLOOD & CIRCULATION",
    items: [
      {
        d: "Easy",
        q: "The heart is divided into separate spaces so that oxygenated and deoxygenated blood never mix. How many chambers does a human heart have?",
        a: "Four (two atria and two ventricles)"
      },
      {
        d: "Medium",
        q: "The heart has its own built-in electrical timer that sets the rhythm of every beat. What is this natural pacemaker called?",
        a: "The sinoatrial node (SA node)"
      },
      {
        d: "Easy",
        q: "This is the largest artery in the body, carrying freshly oxygenated blood away from the heart. What is it called?",
        a: "The aorta"
      },
      {
        d: "Medium",
        q: "These are the narrowest blood vessels in the body — so thin that red blood cells must travel through them in single file. What are they called?",
        a: "Capillaries"
      },
      {
        d: "Medium",
        q: "Red blood cells are constantly being replaced. Roughly how many days does a single red blood cell survive in the bloodstream?",
        a: "About 120 days"
      },
      {
        d: "Easy",
        q: "One group of blood cells exists purely to fight bacteria and viruses. What is the general name for these infection-fighting cells?",
        a: "White blood cells (leucocytes)"
      },
      {
        d: "Medium",
        q: "Around one person in fifteen carries a blood type that can be given to almost anyone else. Which blood type is known as the universal donor?",
        a: "O negative (O−)"
      },
      {
        d: "Hard",
        q: "The opposite of the universal donor, some people can safely receive blood of any type. Which blood type is the universal recipient?",
        a: "AB positive (AB+)"
      },
      {
        d: "Easy",
        q: "Roughly how many litres of blood does an average adult human have circulating in their body?",
        a: "About 5 litres"
      },
      {
        d: "Hard",
        q: "Human blood is slightly alkaline. To one decimal place, what is the normal pH of human blood?",
        a: "About 7.4"
      }
    ]
  },
  {
    name: "ORGANS & SYSTEMS",
    items: [
      {
        d: "Easy",
        q: "This organ makes up roughly 15% of a person's body weight and acts as the body's first line of defence against infection. What is the largest organ of the human body?",
        a: "The skin"
      },
      {
        d: "Medium",
        q: "The skin is the largest organ overall, but this organ inside the body performs over 500 separate jobs, including detoxifying the blood. What is the largest internal organ?",
        a: "The liver"
      },
      {
        d: "Medium",
        q: "The right lung is slightly larger than the left, because the heart takes up space on the left-hand side of the chest. How many separate lobes does the human right lung have?",
        a: "Three (the left lung has only two)"
      },
      {
        d: "Easy",
        q: "Sitting just behind the stomach, this organ produces insulin, and problems with it are linked to diabetes. Which organ is it?",
        a: "The pancreas"
      },
      {
        d: "Medium",
        q: "Bile is made in the liver but stored in a small pouch beneath it until it is needed to digest fat. What is this pouch called?",
        a: "The gall bladder"
      },
      {
        d: "Easy",
        q: "You have two of these bean-shaped organs, and they filter waste from the blood to produce urine. What are they?",
        a: "The kidneys"
      },
      {
        d: "Medium",
        q: "Around six metres long and tightly coiled, this is where most nutrients from food are absorbed into the blood. What is it called?",
        a: "The small intestine"
      },
      {
        d: "Easy",
        q: "This muscular, bag-like organ can stretch to hold around a litre and a half of food and acid. What is it called?",
        a: "The stomach"
      },
      {
        d: "Hard",
        q: "Often called the “master gland” because it directs so many others, it sits at the base of the brain. Which gland is it?",
        a: "The pituitary gland"
      },
      {
        d: "Medium",
        q: "This butterfly-shaped gland in the neck uses iodine to make hormones that control how quickly the body burns energy. Which gland is it?",
        a: "The thyroid gland"
      }
    ]
  },
  {
    name: "BRAIN, NERVES & SENSES",
    items: [
      {
        d: "Medium",
        q: "The largest part of the brain is split into left and right hemispheres and handles thinking, memory and voluntary movement. What is it called?",
        a: "The cerebrum"
      },
      {
        d: "Medium",
        q: "Sitting at the back of the head, this part of the brain is responsible for balance and coordination. What is it called?",
        a: "The cerebellum"
      },
      {
        d: "Hard",
        q: "This primitive structure connects the brain to the spinal cord and controls automatic functions such as breathing and heart rate. What is it called?",
        a: "The brainstem"
      },
      {
        d: "Hard",
        q: "Running from the lower back all the way down each leg, this is the longest and thickest nerve in the human body. What is it called?",
        a: "The sciatic nerve"
      },
      {
        d: "Medium",
        q: "Bumping this nerve at the elbow creates a strange tingling sensation that gives the spot its nickname. What is the proper name of the “funny bone” nerve?",
        a: "The ulnar nerve"
      },
      {
        d: "Easy",
        q: "The eardrum separates the outer ear from the middle ear and vibrates when sound waves reach it. What is its medical name?",
        a: "The tympanic membrane"
      },
      {
        d: "Easy",
        q: "The coloured part of the eye can widen or narrow to control how much light is allowed in. What is it called?",
        a: "The iris"
      },
      {
        d: "Hard",
        q: "Unlike almost every other part of the body, this clear front surface of the eye takes its oxygen directly from the air rather than from blood. What is it?",
        a: "The cornea"
      },
      {
        d: "Medium",
        q: "The tongue is covered in tiny sensory structures — around 10,000 of them in an adult. What are they called?",
        a: "Taste buds"
      },
      {
        d: "Medium",
        q: "Hair and fingernails look completely different, but both are built from the same tough protein. What is that protein called?",
        a: "Keratin"
      }
    ]
  },
  {
    name: "BODY FACTS & ODDITIES",
    items: [
      {
        d: "Easy",
        q: "Water makes up a surprisingly large share of an adult's body weight. Roughly what percentage of the human body is water?",
        a: "About 60%"
      },
      {
        d: "Medium",
        q: "Every cell in the body, apart from the reproductive cells, carries the same amount of genetic material. How many chromosomes are found in a normal human cell?",
        a: "46 (23 pairs)"
      },
      {
        d: "Easy",
        q: "The average core temperature of a healthy human body is a well-known figure in Celsius. What is it?",
        a: "About 37°C (98.6°F)"
      },
      {
        d: "Medium",
        q: "Made up of roughly 600 individual parts, this system is what allows the body to move. What are these parts called?",
        a: "Muscles"
      },
      {
        d: "Hard",
        q: "Relative to its size, the strongest muscle in the human body is the one you use for biting. Which muscle is it?",
        a: "The masseter (the jaw muscle)"
      },
      {
        d: "Hard",
        q: "The smallest muscle in the human body is hidden deep inside the ear and helps control sound vibrations. What is it called?",
        a: "The stapedius"
      },
      {
        d: "Medium",
        q: "The body can manufacture most of its own vitamin D, but it needs one specific trigger to start the process. What is that trigger?",
        a: "Sunlight (UVB rays)"
      },
      {
        d: "Medium",
        q: "This small gland releases melatonin, the hormone that helps regulate the sleep cycle. Which gland is it?",
        a: "The pineal gland"
      },
      {
        d: "Hard",
        q: "The bump at the front of the throat, more prominent in men, is not a bone at all. What is it actually made of?",
        a: "Cartilage (the thyroid cartilage, known as the “Adam's apple”)"
      },
      {
        d: "Medium",
        q: "At rest, an average adult takes between 12 and 20 breaths per minute. Roughly how many breaths does that add up to in a full day?",
        a: "Around 20,000"
      }
    ]
  }
];

const bodyParts = [
  title("HUMAN BODY BASICS"),
  subtitle("50-question quiz pack - Questions & answers edition")
];

let counter = 0;

for (const group of sections) {
  bodyParts.push(section(group.name));

  for (const item of group.items) {
    counter += 1;
    bodyParts.push(question(counter, item.d, item.q));
    bodyParts.push(answer(item.a));
  }
}

const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${bodyParts.join(
  ""
)}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134"/></w:sectPr></w:body></w:document>`;

const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`;

const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`;

rmSync(OUT_DIR, { recursive: true, force: true });
mkdirSync(join(OUT_DIR, "_rels"), { recursive: true });
mkdirSync(join(OUT_DIR, "word"), { recursive: true });

writeFileSync(join(OUT_DIR, "[Content_Types].xml"), contentTypes, "utf8");
writeFileSync(join(OUT_DIR, "_rels", ".rels"), rels, "utf8");
writeFileSync(join(OUT_DIR, "word", "document.xml"), documentXml, "utf8");

console.log(`Wrote OOXML parts to ${OUT_DIR} (${counter} questions).`);

