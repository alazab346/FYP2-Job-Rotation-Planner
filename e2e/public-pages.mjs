// Real-browser checks of the PUBLIC pages (no sign-in): legal pages, cookie consent, sign-in/recovery/register pages,
// mobile layout, keyboard use and third-party requests. Read-only: it never signs in, submits a form or writes data,
// so it is safe to point at any environment, including a running development app.
//
// Usage (Node 22+, Chrome or Chromium installed; start the web app first, e.g. `pnpm dev`):
//   node e2e/public-pages.mjs [baseUrl]          default http://localhost:5173
//   E2E_OUT=./e2e-output node e2e/public-pages.mjs   also writes screenshots and results.json there
//   CHROME_PATH=/path/to/chrome ...              if Chrome is not in a standard location
// Exit code is 1 when any check fails.
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { launch, recorder } from "./cdp.mjs";

const BASE = (process.argv[2] ?? "http://localhost:5173").replace(/\/$/, "");
const OUT = process.env.E2E_OUT ? resolve(process.env.E2E_OUT) : null;
const { check, rows } = recorder("public");
const shot = (b, name) => (OUT ? b.screenshot(resolve(OUT, name)) : Promise.resolve());
const squash = (s) => s.replace(/\s+/g, " ");
const BANNER = '[role="dialog"][aria-label="Cookie consent"]';
// Organisational details that must stay visibly unresolved until the organisation supplies them (see the legal pages).
const KNOWN_PLACEHOLDERS = ["[REGISTERED_ENTITY_NAME]", "[COMPANY_ADDRESS]", "[DPO_NAME]", "[HOSTING_DESCRIPTION]", "[SMTP_PROVIDER_NAME]"];

async function legalPages(mobile) {
  const label = mobile ? "mobile 390x844" : "desktop 1366x900";
  const tag = mobile ? "m" : "d";
  const b = mobile ? await launch({ width: 390, height: 844, mobile: true }) : await launch();
  try {
    await b.goto(BASE + "/login");
    await b.click("button", "^Essential only$"); // dismiss the cookie banner so it does not cover content
    for (const [path, title, sections] of [["/privacy", "Privacy Policy", 11], ["/terms", "Terms of Service", 12], ["/cookies", "Cookie Policy", 7]]) {
      await b.goto(BASE + path);
      const t = squash(await b.text());
      const id = `legal${path}-${tag}`;
      const h1 = await b.evaluate("document.querySelectorAll('h1').length");
      const h2 = await b.evaluate("document.querySelectorAll('h2').length");
      check(id + "-open", `${title} opens without signing in (${label})`, (await b.url()) === path, await b.url());
      check(id + "-headings", `${title}: one h1 and ${sections} numbered sections (${label})`, h1 === 1 && h2 === sections, `h1=${h1} h2=${h2}`);
      check(id + "-draft", `${title} shows the academic-pilot draft notice (${label})`, await b.evaluate("(() => { const n=document.querySelector('main [role=note]'); return !!n && /Academic pilot draft/.test(n.innerText) && /not a finalised legal policy/.test(n.innerText.replace(/\\s+/g,' ')) })()"));
      check(id + "-updated", `${title} shows a 'Last updated' date (${label})`, /Last updated: .*20\d\d/.test(t));
      check(id + "-contact", `${title} links to a privacy contact by email (${label})`, await b.evaluate("[...document.querySelectorAll('a[href^=\"mailto:\"]')].some(a => /@/.test(a.getAttribute('href')))"));
      const tokens = [...new Set(t.match(/\[[A-Z][A-Z_]{3,}\]/g) ?? [])];
      check(id + "-placeholders", `${title}: only the known unresolved placeholders appear (${label})`, tokens.every((x) => KNOWN_PLACEHOLDERS.includes(x)), tokens.join(", ") || "none");
      check(id + "-noscroll", `${title} has no horizontal scroll (${label})`, !(await b.hasHScroll()));
      check(id + "-errors", `${title} logged no console errors (${label})`, b.consoleErrors.length === 0, b.consoleErrors.join(" | "));
      await shot(b, `legal${path.replace("/", "-")}-${mobile ? "mobile" : "desktop"}.png`);
      if (path === "/privacy") check(id + "-manual", `Privacy Policy says requests are handled manually, not automatically (${label})`, /processed manually/.test(t) && /does not perform automated data deletion or export/.test(t));
    }
    await b.goto(BASE + "/privacy");
    await b.click('nav[aria-label="Legal"] a[href="/terms"], footer a[href="/terms"]');
    check(`legal-nav-terms-${tag}`, `Footer link Privacy → Terms works (${label})`, (await b.url()) === "/terms", await b.url());
    await b.click('footer a[href="/cookies"], nav[aria-label="Legal"] a[href="/cookies"]');
    check(`legal-nav-cookies-${tag}`, `Footer link Terms → Cookies works (${label})`, (await b.url()) === "/cookies", await b.url());
  } finally { await b.close(); }
}

async function cookieBanner() {
  const b = await launch();
  try {
    await b.goto(BASE + "/login");
    check("cookie-first", "Cookie banner shows on the first visit", await b.exists(BANNER));
    check("cookie-buttons", "Banner offers 'Essential only' and 'Accept all' and links to the Cookie Policy",
      (await b.exists("button", "^Essential only$")) && (await b.exists("button", "^Accept all$")) && (await b.evaluate("!!document.querySelector('[role=dialog] a[href=\"/cookies\"]')")));
    await shot(b, "cookie-banner.png");
    await b.click("button", "^Essential only$");
    check("cookie-dismiss", "'Essential only' dismisses the banner and stores the choice", !(await b.exists(BANNER)) && /essential-only/.test((await b.evaluate("localStorage.getItem('jrp_cookie_consent')")) || ""));
    await b.goto(BASE + "/privacy");
    check("cookie-persist", "The banner does not return on another page or after reload", !(await b.exists(BANNER)));
    await b.evaluate("localStorage.removeItem('jrp_cookie_consent')");
    await b.goto(BASE + "/login");
    check("cookie-reset", "Clearing site data brings the banner back", await b.exists(BANNER));
    await b.cmd("Emulation.setEmulatedMedia", { media: "print" });
    const display = await b.evaluate("getComputedStyle(document.querySelector('[role=dialog]')).display");
    check("cookie-print", "The banner is hidden when printing", display === "none", `display=${display}`);
    await b.cmd("Emulation.setEmulatedMedia", { media: "screen" });
    await b.click("button", "^Accept all$");
    check("cookie-accept", "'Accept all' stores 'accepted' and dismisses the banner", /accepted/.test((await b.evaluate("localStorage.getItem('jrp_cookie_consent')")) || "") && !(await b.exists(BANNER)));
  } finally { await b.close(); }
  const blocked = await launch();
  try {
    await blocked.cmd("Page.addScriptToEvaluateOnNewDocument", { source: "Object.defineProperty(window,'localStorage',{get(){throw new Error('blocked')}})" });
    await blocked.goto(BASE + "/login");
    check("cookie-blocked-storage", "The app still renders when localStorage is blocked (private browsing)", await blocked.exists("button", "Sign in"), blocked.consoleErrors.join(" | "));
  } finally { await blocked.close(); }
}

async function signInPages(mobile) {
  const label = mobile ? "mobile 390x844" : "desktop 1366x900";
  const tag = mobile ? "m" : "d";
  const b = mobile ? await launch({ width: 390, height: 844, mobile: true }) : await launch();
  try {
    await b.goto(BASE + "/login");
    await b.click("button", "^Essential only$");
    const links = await b.evaluate("[...document.querySelectorAll('nav[aria-label=\"Legal\"] a')].map(a=>a.getAttribute('href')).join(',')");
    check(`login-legal-links-${tag}`, `Login shows the Privacy, Terms and Cookie links (${label})`, links === "/privacy,/terms,/cookies", links);
    await shot(b, `login-${mobile ? "mobile" : "desktop"}.png`);
    for (const [path, name] of [["/login", "Sign in"], ["/forgot-password", "Forgot password"], ["/register", "Register"], ["/no-such-page-e2e", "Page not found"]]) {
      await b.goto(BASE + path);
      const a = await b.evaluate("(() => { const vis=e=>{const r=e.getBoundingClientRect(); return r.width>0&&r.height>0}; return { h1:[...document.querySelectorAll('h1')].filter(vis).length, mains:document.querySelectorAll('main,[role=main]').length, h1InMain:!!document.querySelector('main h1'), lang:document.documentElement.lang }})()");
      check(`landmarks${path}-${tag}`, `${name} page: one visible h1 inside one main landmark, with a page language (${label})`, a.h1 === 1 && a.mains === 1 && a.h1InMain && a.lang === "en", JSON.stringify(a));
      check(`noscroll${path}-${tag}`, `${name} page has no horizontal scroll (${label})`, !(await b.hasHScroll()));
    }
    check(`signin-errors-${tag}`, `No console errors on the sign-in pages (${label})`, b.consoleErrors.filter((e) => !/404|Failed to load resource/.test(e)).length === 0, b.consoleErrors.join(" | "));
  } finally { await b.close(); }
}

async function keyboard() {
  const b = await launch();
  try {
    await b.goto(BASE + "/login");
    const seq = [];
    for (let i = 0; i < 12; i++) { await b.press("Tab"); seq.push(await b.activeEl()); }
    const joined = seq.join(" | ");
    const iInput = seq.findIndex((s) => /INPUT/.test(s)), iSignIn = seq.findIndex((s) => /BUTTON Sign in/.test(s)), iLegal = seq.findIndex((s) => /Privacy Policy/.test(s));
    check("kbd-order", "Tab order on Login: fields → Sign in → legal links", iInput >= 0 && iSignIn > iInput && iLegal > iSignIn, joined.slice(0, 300));
    check("kbd-banner", "The cookie banner buttons are reachable by keyboard", /Essential only/.test(joined) && /Accept all/.test(joined));
    await b.goto(BASE + "/login");
    for (let i = 0; i < 14; i++) { await b.press("Tab"); if (/Essential only/.test(await b.activeEl())) break; }
    await b.press("Enter");
    check("kbd-enter", "Enter on 'Essential only' dismisses the banner", !(await b.exists('[role="dialog"]')));
    await b.goto(BASE + "/login");
    for (let i = 0; i < 12; i++) { await b.press("Tab"); if (/Privacy Policy/.test(await b.activeEl())) break; }
    const ring = await b.evaluate("(()=>{const s=getComputedStyle(document.activeElement); return {outline:s.outlineStyle+' '+s.outlineWidth, shadow:s.boxShadow}})()");
    check("kbd-focus", "A focused link shows a visible focus indicator", !ring.outline.startsWith("none") || ring.shadow !== "none", JSON.stringify(ring));
  } finally { await b.close(); }
}

async function thirdParty() {
  const b = await launch();
  try {
    for (const p of ["/login", "/privacy", "/terms", "/cookies"]) await b.goto(BASE + p);
    const own = new URL(BASE).host;
    const hosts = [...new Set(b.requests.map((u) => { try { return new URL(u).host; } catch { return ""; } }))].filter((h) => h && h !== own && !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(h));
    check("net-third-party", "Only Google Fonts is contacted outside the app and its API", hosts.every((h) => /^fonts\.(googleapis|gstatic)\.com$/.test(h)), hosts.join(", ") || "none");
  } finally { await b.close(); }
}

const suites = [() => legalPages(false), () => legalPages(true), cookieBanner, () => signInPages(false), () => signInPages(true), keyboard, thirdParty];
for (const run of suites) {
  try { await run(); } catch (e) { check("harness-error", "Suite aborted", false, e.message); }
}
const failed = rows.filter((r) => r.result === "FAIL").length;
if (OUT) { mkdirSync(OUT, { recursive: true }); writeFileSync(resolve(OUT, "results.json"), JSON.stringify(rows, null, 1)); }
console.log(`\n${rows.length - failed}/${rows.length} checks passed, ${failed} failed (${BASE})`);
process.exit(failed ? 1 : 0);
