// Runs the game checks, several at once, and fails if any of them fails.
//   npm run check                     the pull request set, a few minutes
//   npm run check -- --full           full sizes with a new seed, as run nightly
//   npm run check -- cup guesswho     only these
//   --shard 2/3 runs one slice, SEED=123 repeats a run exactly
import { spawn } from "node:child_process";
import { appendFileSync, readdirSync } from "node:fs";
import { availableParallelism } from "node:os";

// name: [seconds it roughly takes, pull request sizes, full sizes]. Sizes are
// the rig's own arguments. Leave them empty to run it as it is.
const RIGS = {
  achievements: [45, "8", "100"], club: [30, "10", "40"], content2: [8], crest_cover: [5], crests: [5],
  cup: [90, "10", "100"], cup_career: [45, "8 2", "100 2"], daily: [7], finance: [45, "8", "100"], gamerating: [9],
  guesswho: [50], league_cup: [33], league_options: [7], leeds_section: [2], link_cup: [39], manager: [60], manager_pack: [2],
  matchview: [3], playthrough: [70, "12", "200"], profiles: [2], save_backup: [1], save_robustness: [1], sound: [1],
  photos: [4], staff: [10, "4", "16"], takeover: [12, "5", "20"], test: [10, "classic 7 120", "classic 7 600"], transfer: [30, "6", "25"],
  twop_cup: [12], wide_cup: [40, "40", "100"], leeds_data: [2], team_packs: [2],
};
const SKIP = ["meta_scatter"]; // a balance report, it has no pass or fail

const args = process.argv.slice(2);
const full = args.includes("--full");
const shardAt = args.indexOf("--shard");
const [slice, slices] = shardAt < 0 ? [1, 1] : args[shardAt + 1].split("/").map(Number);
const only = args.filter((a, i) => !a.startsWith("--") && !(shardAt >= 0 && i === shardAt + 1));
const seed = process.env.SEED || (full ? String(Date.now() % 1e9) : "1");
const LIMIT = (full ? 50 : 6) * 60_000;

// A rig nobody added to the list would silently never run.
const files = Object.fromEntries(readdirSync("scripts").filter((f) => /_rig\.(ts|py)$/.test(f)).map((f) => [f.replace(/_rig\.\w+$/, ""), f]));
const unlisted = Object.keys(files).filter((n) => !RIGS[n] && !SKIP.includes(n));
const missing = [...Object.keys(RIGS).filter((n) => !files[n]), ...only.filter((n) => !RIGS[n])];
if (unlisted.length || missing.length) {
  if (unlisted.length) console.error(`Add these to RIGS in scripts/check.mjs: ${unlisted.join(", ")}`);
  if (missing.length) console.error(`No such rig: ${missing.join(", ")}`);
  process.exit(1);
}

// Longest first, dealt to the slice with the least work so far.
const load = Array(slices).fill(0), mine = [];
for (const n of Object.keys(RIGS).filter((x) => !only.length || only.includes(x)).sort((a, b) => RIGS[b][0] - RIGS[a][0])) {
  const s = load.indexOf(Math.min(...load));
  load[s] += RIGS[n][0];
  if (s === slice - 1) mine.push(n);
}

const run = (name) => new Promise((done) => {
  const [, quick = "", big = quick] = RIGS[name], file = `scripts/${files[name]}`, sizes = (full ? big : quick).split(" ").filter(Boolean);
  const [cmd, pre] = file.endsWith(".py") ? ["python3", []] : [process.execPath, ["--import", "./scripts/seed_random.mjs", "--import", "tsx"]];
  const t = Date.now();
  let out = "", late = false;
  const p = spawn(cmd, [...pre, file, ...sizes], { env: { ...process.env, SEED: seed } });
  const timer = setTimeout(() => { late = true; p.kill("SIGKILL"); }, LIMIT);
  for (const s of [p.stdout, p.stderr]) s.on("data", (d) => { out = (out + d).slice(-20000); });
  p.on("error", (e) => { out += e.message; });
  p.on("close", (code) => {
    clearTimeout(timer);
    const secs = Math.round((Date.now() - t) / 1000), good = code === 0 && !late;
    const last = out.trim().split("\n").at(-1)?.slice(0, 110) ?? "";
    console.log(`${good ? "ok  " : "FAIL"} ${name.padEnd(16)} ${String(secs).padStart(4)}s  ${late ? "ran out of time" : last}`);
    if (!good) console.log(`---- last lines of ${name}\n${out.trim().split("\n").slice(-25).join("\n").slice(-4000)}\n----`);
    done({ name, good, secs, last: late ? "ran out of time" : last });
  });
});

console.log(`${mine.length} checks, ${full ? "full" : "pull request"} sizes, SEED=${seed}`);
const queue = [...mine], results = [];
await Promise.all(Array.from({ length: availableParallelism() }, async () => { for (let n; (n = queue.shift());) results.push(await run(n)); }));
const bad = results.filter((r) => !r.good);
console.log(bad.length ? `\n${bad.length} failed: ${bad.map((r) => r.name).join(", ")}\nRun one again with: SEED=${seed} npm run check -- ${full ? "--full " : ""}${bad[0].name}` : "\nall passed");
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY,
  `### Game checks ${slice} of ${slices}\nSEED=${seed}\n\n| | Check | Time | Result |\n|---|---|---|---|\n${results.sort((a, b) => a.good - b.good || (a.name < b.name ? -1 : 1)).map((r) => `| ${r.good ? "✅" : "❌"} | ${r.name} | ${r.secs}s | ${r.last.replaceAll("|", "\\|")} |`).join("\n")}\n`);
process.exit(bad.length ? 1 : 0);
