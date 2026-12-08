// Minimal real-browser driver: an installed Chrome/Chromium controlled over the DevTools protocol using Node's built-in
// WebSocket (Node 22+). No dependencies, no credentials, no network access beyond the page under test.
//
// Chrome is found via the CHROME_PATH environment variable, or in the usual install locations. Every launch uses a
// throwaway profile in the OS temp directory that is deleted on close.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

const CANDIDATES = [
  process.env.CHROME_PATH,
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
].filter(Boolean);

function findChrome() {
  const found = CANDIDATES.find((p) => existsSync(p));
  if (!found) throw new Error("No Chrome/Chromium found. Install one or set CHROME_PATH to its executable.");
  return found;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const KEYS = { Tab: 9, Enter: 13, Escape: 27, " ": 32, ArrowDown: 40, ArrowUp: 38 };

export async function launch({ width = 1366, height = 900, mobile = false } = {}) {
  const profile = mkdtempSync(join(tmpdir(), "jrp-e2e-"));
  const proc = spawn(
    findChrome(),
    [
      "--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run",
      "--no-default-browser-check", "--disable-gpu", "--disable-extensions", "--mute-audio", `--window-size=${width},${height}`, "about:blank",
    ],
    { stdio: ["ignore", "ignore", "pipe"] },
  );
  const wsUrl = await new Promise((resolve, reject) => {
    let buf = "";
    const t = setTimeout(() => reject(new Error("Chrome did not start")), 20000);
    proc.stderr.on("data", (d) => {
      buf += d;
      const m = buf.match(/DevTools listening on (ws:\/\/\S+)/);
      if (m) { clearTimeout(t); resolve(m[1]); }
    });
  });
  const ws = new WebSocket(wsUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0;
  const pending = new Map();
  const listeners = [];
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { res, rej } = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? rej(new Error(msg.error.message)) : res(msg.result);
    } else if (msg.method) listeners.forEach((l) => l(msg));
  };
  const send = (method, params = {}, sessionId) =>
    new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params, sessionId })); });

  const { targetId } = await send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  const cmd = (m, p) => send(m, p, sessionId);
  await cmd("Page.enable"); await cmd("Runtime.enable"); await cmd("Network.enable"); await cmd("Log.enable");

  const consoleErrors = [], requests = [];
  listeners.push((msg) => {
    if (msg.sessionId !== sessionId) return;
    const p = msg.params;
    if (msg.method === "Runtime.consoleAPICalled" && p.type === "error") consoleErrors.push(p.args.map((a) => a.value ?? a.description).join(" ").slice(0, 300));
    if (msg.method === "Runtime.exceptionThrown") consoleErrors.push("EXC " + (p.exceptionDetails.exception?.description ?? p.exceptionDetails.text).slice(0, 300));
    if (msg.method === "Network.requestWillBeSent") requests.push(p.request.url);
  });

  const viewport = (w, h, m = false) => cmd("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: m });
  await viewport(width, height, mobile);

  const evaluate = async (expression) => {
    const r = await cmd("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error("eval: " + (r.exceptionDetails.exception?.description ?? r.exceptionDetails.text));
    return r.result.value;
  };
  const waitFor = async (expr, timeout = 10000, label = expr) => {
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) {
      try { if (await evaluate(`Boolean(${expr})`)) return true; } catch { /* page is navigating */ }
      await sleep(150);
    }
    throw new Error("timeout waiting for: " + label.slice(0, 160));
  };
  // Waits for rendered content rather than the load event, which can stall on web-font requests.
  const goto = async (url) => {
    await cmd("Page.navigate", { url });
    await waitFor("document.readyState!=='loading' && document.body && document.body.innerText.trim().length>15", 25000, "load " + url);
    await sleep(700);
  };
  const find = (sel, text) =>
    `(() => { const els=[...document.querySelectorAll(${JSON.stringify(sel)})]; const re=${text ? `new RegExp(${JSON.stringify(text)},'i')` : "null"}; return els.find(e => (!re || re.test((e.innerText||e.value||e.getAttribute('aria-label')||'').trim())) && e.getBoundingClientRect().width>0) })()`;
  const exists = (sel, text) => evaluate(`Boolean(${find(sel, text)})`);
  const click = async (sel, text) => {
    await waitFor(find(sel, text), 8000, `click target ${sel} ${text ?? ""}`);
    const rect = await evaluate(`(() => { const e=${find(sel, text)}; e.scrollIntoView({block:'center'}); const r=e.getBoundingClientRect(); return {x:r.x+r.width/2, y:r.y+r.height/2}; })()`);
    await cmd("Input.dispatchMouseEvent", { type: "mouseMoved", x: rect.x, y: rect.y });
    await cmd("Input.dispatchMouseEvent", { type: "mousePressed", x: rect.x, y: rect.y, button: "left", clickCount: 1 });
    await cmd("Input.dispatchMouseEvent", { type: "mouseReleased", x: rect.x, y: rect.y, button: "left", clickCount: 1 });
    await sleep(400);
  };
  const press = async (key, modifiers = 0) => {
    const vk = KEYS[key] ?? key.toUpperCase().charCodeAt(0);
    const base = { key, code: key.length === 1 ? "Key" + key.toUpperCase() : key, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, modifiers };
    await cmd("Input.dispatchKeyEvent", { type: "keyDown", ...base, text: key === "Enter" ? "\r" : key === " " ? " " : undefined });
    await cmd("Input.dispatchKeyEvent", { type: "keyUp", ...base });
    await sleep(150);
  };
  const screenshot = async (file) => {
    mkdirSync(dirname(file), { recursive: true });
    const { data } = await cmd("Page.captureScreenshot", { format: "png" });
    writeFileSync(file, Buffer.from(data, "base64"));
    return file;
  };
  const text = () => evaluate("document.body.innerText");
  const url = () => evaluate("location.pathname + location.search");
  const activeEl = () => evaluate("(() => { const a=document.activeElement; if(!a) return null; return (a.tagName+' '+((a.innerText||a.value||a.getAttribute('aria-label')||'').trim().slice(0,60))+' href='+(a.getAttribute('href')||'')); })()");
  const hasHScroll = () => evaluate("document.documentElement.scrollWidth > document.documentElement.clientWidth + 1");
  const close = async () => { try { ws.close(); } catch { /* already closed */ } proc.kill(); await sleep(500); try { rmSync(profile, { recursive: true, force: true }); } catch { /* temp dir */ } };
  return { cmd, evaluate, waitFor, goto, click, press, screenshot, text, url, exists, activeEl, hasHScroll, viewport, close, consoleErrors, requests, sleep };
}

/** Collects PASS/FAIL/NOT TESTED rows and prints them as it goes. */
export function recorder(area) {
  const rows = [];
  const add = (result, id, name, evidence) => {
    rows.push({ area, id, name, result, evidence: String(evidence).slice(0, 400) });
    console.log(`${result}  [${area}] ${id} ${name}${evidence ? "  :: " + String(evidence).slice(0, 220) : ""}`);
  };
  return {
    check: (id, name, pass, evidence = "") => add(pass ? "PASS" : "FAIL", id, name, evidence),
    skip: (id, name, evidence = "") => add("NOT TESTED", id, name, evidence),
    rows,
  };
}
