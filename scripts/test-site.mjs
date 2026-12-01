// file: scripts/test-site.mjs
// End-to-end smoke tests for PubQuizForge.
// Usage: start `npm run dev`, then: node scripts/test-site.mjs [baseUrl]
import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const BASE = process.argv[2] || "http://localhost:3000";
const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

let passed = 0;
let failed = 0;
const failures = [];
function record(name, ok, detail = "") {
  if (ok) { passed += 1; console.log("  PASS  " + name + (detail ? " - " + detail : "")); }
  else { failed += 1; failures.push(name); console.log("  FAIL  " + name + (detail ? " - " + detail : "")); }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchT(url, options = {}, ms = 6000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try { return await fetch(url, { ...options, signal: ctrl.signal }); }
  finally { clearTimeout(t); }
}
async function up() {
  try { const res = await fetchT(BASE + "/", {}, 4000); return res.ok; }
  catch { return false; }
}

async function httpChecks() {
  console.log("\n[1] Pages render (HTTP 200)");
  const pages = ["/", "/news", "/custom-questions", "/cart", "/memberships", "/about", "/contact", "/login", "/signup", "/packs/friends-ultimate-pack"];
  for (const p of pages) {
    try {
      const res = await fetchT(BASE + p, { redirect: "manual" }, 60000);
      record("GET " + p, res.status >= 200 && res.status < 400, "HTTP " + res.status);
    } catch (e) { record("GET " + p, false, e.message); }
  }

  console.log("\n[2] API routes (auth-independent status codes)");
  try {
    const r = await fetchT(BASE + "/api/downloads", {}, 60000);
    record("GET /api/downloads (no session)", r.status === 400, "HTTP " + r.status);
  } catch (e) { record("GET /api/downloads (no session)", false, e.message); }

  try {
    const r = await fetchT(BASE + "/api/custom-questions", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }, 60000);
    record("POST /api/custom-questions (empty)", r.status === 400, "HTTP " + r.status);
  } catch (e) { record("POST /api/custom-questions (empty)", false, e.message); }

  for (const p of ["/admin/news", "/admin/custom-questions", "/admin/users"]) {
    try {
      const r = await fetchT(BASE + p, { redirect: "manual" }, 60000);
      record("GET " + p + " (no auth -> redirect)", r.status >= 300 && r.status < 400, "HTTP " + r.status);
    } catch (e) { record("GET " + p + " (no auth)", false, e.message); }
  }
}
async function browserChecks() {
  console.log("\n[3] UI interactions (headless Chrome)");
  const profile = mkdtempSync(join(tmpdir(), "test-site-"));
  const port = 9440;
  const proc = spawn(CHROME, ["--headless=new", "--remote-debugging-port=" + port, "--user-data-dir=" + profile, "--no-first-run", "--disable-gpu", "--window-size=1280,1000", "about:blank"], { stdio: "ignore" });
  try {
    let wsUrl = null;
    for (let i = 0; i < 40; i++) {
      try {
        const targets = await (await fetch("http://localhost:" + port + "/json/list")).json();
        const page = targets.find((t) => t.type === "page");
        if (page?.webSocketDebuggerUrl) { wsUrl = page.webSocketDebuggerUrl; break; }
      } catch {}
      await sleep(250);
    }
    if (!wsUrl) throw new Error("CDP not reachable");

    const ws = new WebSocket(wsUrl);
    let idc = 1;
    const pending = new Map();
    const call = (method, params = {}) => new Promise((resolve, reject) => {
      const id = idc++; pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });
    ws.addEventListener("message", (ev) => {
      const m = JSON.parse(ev.data.toString());
      if (m.id && pending.has(m.id)) { const { resolve, reject } = pending.get(m.id); pending.delete(m.id); m.error ? reject(new Error(m.error.message)) : resolve(m.result); }
    });
    await new Promise((res, rej) => { ws.addEventListener("open", res, { once: true }); ws.addEventListener("error", rej, { once: true }); });
    await call("Page.enable"); await call("Runtime.enable");
    const evaluate = async (expr) => { const r = await call("Runtime.evaluate", { expression: expr, returnByValue: true }); return r?.result?.value; };
    const nav = async (path, wait = 6000) => { await call("Page.navigate", { url: BASE + path }); await sleep(wait); };

    await nav("/", 8000);
    const packCount = await evaluate("document.querySelectorAll('article').length");
    record("Homepage renders product cards", packCount > 0, packCount + " cards");

    const filterable = await evaluate("(() => { const b=[...document.querySelectorAll('button')].find(x=>x.textContent.includes('TV & Film')); if(!b)return false; b.click(); return true; })()");
    await sleep(1200);
    const afterFilter = await evaluate("document.querySelectorAll('article').length");
    record("Category filter (TV & Film) works", filterable && afterFilter > 0 && afterFilter < packCount, "was " + packCount + ", now " + afterFilter);

    await nav("/", 6000);
    await evaluate("(() => { const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='Add to Cart'); if(!b)return false; b.click(); return true; })()");
    await sleep(1200);
    const cartText = await evaluate("document.querySelector('a[href=\"/cart\"]')?.textContent.trim() ?? '(none)'");
    record("Add to Cart updates header count", /\(\d+\)/.test(cartText), cartText);

    await nav("/cart", 6000);
    record("Cart shows items + checkout", await evaluate("document.body.innerText.includes('Checkout Now')"));

    await nav("/news", 6000);
    record("News page renders", await evaluate("document.body.innerText.includes('What')"));

    await nav("/custom-questions", 6000);
    record("Custom questions form renders", await evaluate("document.body.innerText.includes('Request custom questions') || document.body.innerText.includes('Send request')"));

    await nav("/", 6000);
    const dealOpened = await evaluate("(() => { const b=[...document.querySelectorAll('button')].find(x=>x.textContent.includes('Grab the deal')); if(!b)return false; b.click(); return true; })()");
    await sleep(1200);
    record("Grab the deal opens pack picker", dealOpened && await evaluate("document.body.innerText.includes('Pick your 3 packs')"));

    ws.close();
  } catch (e) { record("UI tests (headless browser)", false, e.message); }
  finally { proc.kill(); }
}

async function main() {
  console.log("Base URL: " + BASE);
  if (!(await up())) { console.error("\nERROR: dev server is not running at " + BASE + "\nStart it with:  npm run dev"); process.exit(1); }
  console.log("Dev server is up.\n");
  await httpChecks();
  await browserChecks();
  console.log("\n======================================");
  console.log("RESULT: " + passed + " passed, " + failed + " failed");
  if (failures.length) { console.log("Failed:"); failures.forEach((f) => console.log("  - " + f)); }
  process.exit(failed ? 1 : 0);
}

main().catch((e) => { console.error("FATAL:", e); process.exit(2); });