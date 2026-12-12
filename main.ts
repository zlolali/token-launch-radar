// Launch Ledger's entrypoint (Node 22, standard library only).
//
// The model lives in dashboard/, where the judge and the page can both read it: main.ts loads the same
// model.js and plan.js the browser loads, builds the board once, and writes it to /output/board.json. The
// page then rebuilds that board on every load from the snapshot alone, so what it shows is what was entered.
//
//   reads   /input/snapshot.json, the sealed protocol data (or --input <file|directory>)
//   writes  board.json, data.js (the snapshot for the page, and the board's fingerprint), dashboard/,
//           screenshots/ and dossier.json to /output (or MAKEFUN_OUTPUT_DIR, or --output <directory>)
//
// Outside the grader's container:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import './dashboard/model.js';
import './dashboard/plan.js';
import { buildDossier } from './vendor/makefun-board.ts';

type Row = { rank: number; slug: string; implied_value_usd: number; farm_steps: string[]; farm: { verdict: string } };
const Model = (globalThis as any).LaunchLedgerModel;
const Plan = (globalThis as any).LaunchLedgerPlan;

const here = fileURLToPath(new URL('.', import.meta.url));

/** The scorer's own caps (reference/gate.json): the text cap shapes the bytes, the rest refuse. */
const TEXT_MAX_BYTES = 65_536;
const IMAGE_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

/** --name <value> out of the arguments, or the fallback. */
function arg(name: string, fallback: string): string {
  const at = process.argv.indexOf(`--${name}`);
  if (at >= 0 && at + 1 < process.argv.length) return process.argv[at + 1]!;
  const withEquals = process.argv.find((a) => a.startsWith(`--${name}=`));
  return withEquals === undefined ? fallback : withEquals.slice(name.length + 3);
}

function fail(message: string): never {
  process.stderr.write(`launch ledger: ${message}\n`);
  process.exit(1);
}

const inputArg = arg('input', '/input');
const inputFile = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
if (!existsSync(inputFile)) fail(`no snapshot at ${inputFile}: pass --input <snapshot.json|directory> or mount the sealed /input`);
const out = arg('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const snapshot = JSON.parse(readFileSync(inputFile, 'utf8'));
const radar = Model.build(snapshot);
const board: Row[] = Model.toBoard(radar, Plan);

// The gate's own rules, checked here so a board the gate would refuse is never written.
const watchlist: string[] = snapshot.watchlist;
const slugs = new Set(board.map((row) => row.slug));
if (board.length < 100 || board.length > 4000) fail(`the board has ${board.length} rows: the gate takes 100 to 4,000`);
const missing = watchlist.filter((slug) => !slugs.has(slug));
if (missing.length > 0) fail(`the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`);
board.forEach((row, i) => {
  if (row.rank !== i + 1) fail(`rank ${i + 1} is ${row.rank}`);
  if (i > 0 && row.implied_value_usd > board[i - 1]!.implied_value_usd) fail(`row ${i + 1} outranks row ${i} on implied value`);
  if (!Number.isSafeInteger(row.implied_value_usd) || row.implied_value_usd <= 0 || row.implied_value_usd > 100_000_000_000_000) fail(`${row.slug} has implied value ${row.implied_value_usd}`);
  if (row.farm_steps.length < 3 || row.farm_steps.length > 12) fail(`${row.slug} has ${row.farm_steps.length} farm steps`);
  for (const step of row.farm_steps) if (step.trim().length < 20 || step.trim().length > 600) fail(`${row.slug} has a farm step of ${step.trim().length} characters`);
});

mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'board.json'), `${JSON.stringify({ rows: board })}\n`);
// The page gets the snapshot and nothing else: it refits everything itself and checks its board against this one.
writeFileSync(join(out, 'data.js'), `window.SNAPSHOT=${JSON.stringify(snapshot)};\nwindow.BOARD_FINGERPRINT=${JSON.stringify(Model.boardFingerprint(board))};\n`);

/** Copy one directory's regular files into `to`, skipping names that start with a dot. */
function copyFiles(from: string, to: string): string[] {
  if (!existsSync(from)) return [];
  mkdirSync(to, { recursive: true });
  const copied: string[] = [];
  for (const name of readdirSync(from)) {
    if (name.startsWith('.')) continue;
    const path = join(from, name);
    if (!statSync(path).isFile()) continue;
    copyFileSync(path, join(to, name));
    copied.push(name);
  }
  return copied;
}

const pages = copyFiles(join(here, 'dashboard'), join(out, 'dashboard'));
const shots = copyFiles(join(here, 'screenshots'), join(out, 'screenshots'));
if (shots.length < 3 || shots.length > 4) fail(`screenshots/ holds ${shots.length} images: hand in 3 or 4, the board, a detail view and a filtered view`);
for (const name of shots) if (!IMAGE_NAME.test(name)) fail(`screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters`);

// The dossier is written last: the scorer rebuilds it from this /output and compares bytes.
const dossier = buildDossier(out, { text_max_bytes: TEXT_MAX_BYTES, screenshots: { max: 4, max_bytes: 524_288 }, dashboard: { max_files: 400, max_bytes: 4_194_304 } });
if (dossier.length > 1_572_864) fail(`dossier.json is ${dossier.length} bytes: the gate takes at most 1,572,864`);
writeFileSync(join(out, 'dossier.json'), dossier);

const verdicts = board.reduce((t: Record<string, number>, row) => ((t[row.farm.verdict] = (t[row.farm.verdict] ?? 0) + 1), t), {});
process.stdout.write(
  `launch ledger: ${radar.counts.all} protocols = ${radar.counts.ranked} ranked (${radar.counts.watch} watchlist, ${radar.counts.offlist} off the list, ${radar.counts.early} early) + ${radar.counts.token} whose token trades + ${radar.counts.aside} set aside; ${radar.peers.length} peers, ${radar.counts.comps} of them price a launch\n` +
    `launch ledger: value terms kept ${Object.keys(radar.value.kept).join(', ') || 'none (flat multiple)'}; odds terms kept ${Object.keys(radar.odds.kept).join(', ') || 'none (base rate)'}\n` +
    `launch ledger: wrote board.json (${board.length} rows, ${verdicts.FARM ?? 0} farm, ${verdicts.MARGINAL ?? 0} marginal, ${verdicts.SKIP ?? 0} skip), data.js, dashboard/ (${pages.length} files), screenshots/ (${shots.length}) and dossier.json (${dossier.length} bytes) in ${out}\n`,
);
