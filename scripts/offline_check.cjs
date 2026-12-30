// Real-browser check of loading and offline play. Needs Playwright:
//   npm run build && NODE_PATH=$(npm root -g) node scripts/offline_check.cjs [olderBuildDir]
// With an older build it also checks that players on that build update cleanly.
const http = require("node:http"), fs = require("node:fs"), path = require("node:path"), zlib = require("node:zlib");
const { chromium } = require("playwright");
const NEW = path.resolve("dist"), OLD = process.argv[2] && path.resolve(process.argv[2]);
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".webp": "image/webp", ".png": "image/png", ".woff2": "font/woff2", ".mp4": "video/mp4" };
let bad = 0;
const ok = (c, m) => { console.log(`${c ? "ok  " : "FAIL"} ${m}`); if (!c) bad++; };
const gz = new Map();
/** Static server under /tight-margins/, gzipped, like GitHub Pages. */
function serve(first) {
  const s = { root: first, edit: (_f, b) => b, delay: 0, hits: [] };
  const srv = http.createServer((q, r) => {
    let f = decodeURIComponent(q.url.split("?")[0]).replace(/^\/tight-margins\//, ""); if (!f) f = "index.html";
    const file = path.join(s.root, f), ext = path.extname(f);
    if (!file.startsWith(s.root) || !fs.existsSync(file)) { r.writeHead(404); return r.end(); }
    let b = s.edit(f, fs.readFileSync(file)); const head = { "content-type": TYPES[ext] ?? "application/octet-stream", "cache-control": "max-age=600", vary: "Origin, Accept-Encoding" };
    if ([".html", ".js", ".css", ".json", ".svg"].includes(ext)) { const k = s.root + f + b.length + s.edit; if (!gz.has(k)) gz.set(k, zlib.gzipSync(b, { level: 5 })); b = gz.get(k); head["content-encoding"] = "gzip"; }
    s.hits.push([f, b.length]);
    setTimeout(() => { r.writeHead(200, head); r.end(b); }, ext === ".html" ? s.delay : 0);
  });
  return new Promise((res) => srv.listen(0, () => { s.url = `http://localhost:${srv.address().port}/tight-margins/`; s.stop = () => { srv.closeAllConnections(); srv.close(); }; res(s); }));
}
const has = (p, t, ms = 15000) => p.waitForFunction((x) => document.body && document.body.innerText.toLowerCase().includes(x.toLowerCase()), t, { timeout: ms }).then(() => true, () => false);
async function open(b, url) {
  const c = await b.newContext({ viewport: { width: 390, height: 844 } });
  await c.addInitScript(() => sessionStorage.setItem("tm-intro-manager-v6", "1"));
  const p = await c.newPage(); p.errs = []; p.on("pageerror", (e) => p.errs.push(e.message));
  await p.goto(url); return [c, p];
}
const inCharge = (p) => p.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 20000 });
const MODES = [["Tight Margins", "kick off"], ["Draft Cup", "league"], ["Who Am I?", "daily"], ["The Long Haul", "career"], ["Achievements", "unlock"]];
const card = (p, t) => p.locator(".hb-card", { has: p.locator(".hb-card-title", { hasText: t }) }).click();

const tests = {
  async load(b) {
    const s = await serve(NEW); const [c, p] = await open(b, s.url); ok(await has(p, "Choose your game"), "hub opens");
    await p.waitForTimeout(700);
    const seen = [...new Map(s.hits.map((h) => [h[0], h[1]]))]; const code = seen.filter(([f]) => /\.(js|css|html)$/.test(f) && f !== "sw.js");
    const kb = Math.round(code.reduce((n, h) => n + h[1], 0) / 1024);
    ok(!seen.some(([f]) => f.includes("data-") || f.includes("players")), "hub asks for no player data"); ok(kb < 250, `hub code is ${kb} KB zipped`);
    await c.close(); s.stop();
  },
  async diet(b) {
    const s = await serve(NEW);
    await Promise.all(MODES.map(async ([title, text]) => {
      const c = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" }); await c.addInitScript(() => sessionStorage.setItem("tm-intro-manager-v6", "1"));
      const p = await c.newPage(); const got = new Set(); p.on("request", (r) => { const m = r.url().match(/assets\/(data-[a-z]+|players-[a-z0-9]+)/); if (m) got.add(m[1]); });
      await p.goto(s.url); await card(p, title); await has(p, text); await p.waitForTimeout(800);
      const want = title === "The Long Haul"; ok(got.has("data-career") === want && ![...got].some((g) => g.startsWith("players-")), `${title} downloads only its own data (${[...got].join(", ") || "none"})`); await c.close();
    })); s.stop();
  },
  async slow(b) {
    for (const [name, dir] of [["this build", NEW], ...(OLD ? [["older build", OLD]] : [])]) {
      const s = await serve(dir); const c = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" }); await c.addInitScript(() => sessionStorage.setItem("tm-intro-manager-v6", "1")); const p = await c.newPage();
      const d = await c.newCDPSession(p); await d.send("Network.enable"); await d.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: 200000, uploadThroughput: 90000 }); await d.send("Emulation.setCPUThrottlingRate", { rate: 4 });
      const t = Date.now(); await p.goto(s.url, { waitUntil: "commit" }); const up = await has(p, "Choose your game", 40000); const sec = (Date.now() - t) / 1000;
      if (dir === NEW) ok(up && sec < 5, `${name}: hub on a slow phone (1.6 Mbps, 4x slower chip) in ${sec.toFixed(1)}s`); else console.log(`     ${name}: ${sec.toFixed(1)}s`);
      await c.close(); s.stop();
    }
  },
  async early(b) {
    const s = await serve(NEW); const [c, p] = await open(b, s.url); await inCharge(p); await c.setOffline(true); s.stop();
    await p.reload(); ok(await has(p, "Choose your game"), "offline right after the first visit: hub opens");
    await card(p, "Draft Cup"); ok(await has(p, "Try again"), "a mode not saved yet explains itself, no blank page");
    await p.getByText("Back to the hub").click(); ok(await has(p, "Choose your game"), "and leads back to the hub"); await c.close();
  },
  async retry(b) {
    const s = await serve(NEW); const [c, p] = await open(b, s.url); await c.route("**/DraftCup-*.js", (r) => r.abort());
    await p.evaluate(() => navigator.serviceWorker.getRegistrations().then((r) => Promise.all(r.map((x) => x.unregister()))));
    await card(p, "Draft Cup"); const shown = await has(p, "Try again"); await c.unroute("**/DraftCup-*.js"); await p.getByText("Try again").click();
    ok(shown && await has(p, "league"), "after a failed download, Try again reopens the same mode"); await c.close(); s.stop();
  },
  async full(b) {
    const s = await serve(NEW); const [c, p] = await open(b, s.url); const t = Date.now();
    ok(await has(p, "Ready to play offline", 60000), `everything saved on one visit in ${((Date.now() - t) / 1000).toFixed(1)}s, ${(s.hits.filter(([f]) => f !== "sw.js").reduce((n, h) => n + h[1], 0) / 1048576).toFixed(1)} MB zipped`);
    await c.setOffline(true); s.stop(); await p.reload(); ok(await has(p, "Ready to play offline"), "offline reload says so too");
    for (const [title, text] of MODES) { await card(p, title); const up = await has(p, text); const err = await p.getByText("Try again").count(); ok(up && !err, `offline: ${title} opens`); await p.reload(); await has(p, "Choose your game"); }
    // Every data file loads from the saved copy, extra leagues included.
    const n = await p.evaluate(async () => { const l = await (await caches.match("./offline.json")).json(); let k = 0; for (const [f] of l.files) if ((await fetch(f)).ok) k++; return [k, l.files.length]; });
    ok(n[0] === n[1], `offline: ${n[0]} of ${n[1]} game files readable`); ok(!p.errs.length, `no page errors ${p.errs.join(" | ").slice(0, 200)}`); await c.close();
  },
  async release(b) {
    const s = await serve(NEW); const [c, p] = await open(b, s.url); await has(p, "Ready to play offline", 60000);
    s.edit = (f, x) => f === "index.html" ? Buffer.from(x.toString().replace("<title>", "<title>NEXT ")) : f === "sw.js" ? Buffer.from(x.toString().replace(/BUILD = "\w+"/, 'BUILD = "nextrelease0"')) : x; s.hits = [];
    await p.reload(); let moved = false;
    for (let i = 0; i < 80 && !moved; i++) { moved = await p.evaluate(() => caches.keys().then((k) => k.length === 2 && k.includes("tight-margins-shell-nextrelease0"))); if (!moved) await p.waitForTimeout(250); }
    ok(moved, "a new release takes over by itself");
    ok(!s.hits.some(([f]) => f.startsWith("assets/")), "a new release downloads no unchanged game file again");
    await c.setOffline(true); await p.reload(); ok((await p.title()).startsWith("NEXT") && await has(p, "Choose your game"), "and is the one that opens offline"); await c.close(); s.stop();
  },
  async laggy(b) {
    const s = await serve(NEW); const [c, p] = await open(b, s.url); await inCharge(p); s.delay = 25000; const t = Date.now(); await p.reload({ waitUntil: "commit" });
    ok(await has(p, "Choose your game") && Date.now() - t < 9000, `signal so bad the page never comes: saved hub after ${((Date.now() - t) / 1000).toFixed(1)}s`); await c.close(); s.stop();
  },
  async upgrade(b) {
    if (!OLD) return; const s = await serve(OLD); const [c, p] = await open(b, s.url); await inCharge(p); await p.reload(); await has(p, "Choose your game");
    s.root = NEW; await p.reload(); ok(await has(p, "Ready to play offline", 60000), "player on the older build moves to this one");
    const k = await p.evaluate(() => caches.keys()); ok(k.length === 2, `old saved files cleared (${k.join(", ")})`);
    await c.setOffline(true); s.stop(); await p.reload(); await card(p, "Draft Cup"); ok(await has(p, "league"), "and plays offline"); await c.close();
  },
};
(async () => {
  const b = await chromium.launch();
  await tests.slow(b); // timed, so on its own
  await Promise.all(Object.entries(tests).filter(([n]) => n !== "slow").map(([n, f]) => f(b).catch((e) => ok(false, `${n}: ${e.message.split("\n")[0]}`))));
  await b.close(); console.log(bad ? `${bad} failed` : "offline check passed"); process.exit(bad ? 1 : 0);
})();
