import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';

/**
 * GLiTCH Continuation Agent — SHADOW / RESEARCH MODE ONLY
 *
 * Consumes JSONL snapshots produced by the live GLiTCH tracker and emits
 * deterministic lifecycle verdicts. It never executes trades and never changes
 * the upstream signal generator.
 *
 * Expected snapshot fields (aliases supported below):
 *   mint/ca, sym, call_ts/t0, ts/t,
 *   entry_mc, mc/current_mc, liq/current_liq, entry_liq,
 *   kol_count/kol, smart_wallet_count/smart
 *
 * Historical hypothesis frozen for forward validation:
 *   Stage 1: by 30m peak >= 2x AND floor >= 0.8x
 *   Continuation: at/after 60m Stage 1 AND liquidity > entry liquidity
 *                 AND current >= 1.5x
 *   KOL >= 1 is supporting evidence, not a hard gate.
 */

const INPUT = process.env.GLITCH_TRACK_INPUT || './data/live_call_snapshots.jsonl';
const OUTPUT = process.env.GLITCH_AGENT_OUTPUT || './data/continuation_verdicts.jsonl';
const STATE_FILE = process.env.GLITCH_AGENT_STATE || './data/continuation_state.json';
const POLL_MS = Number(process.env.GLITCH_AGENT_POLL_MS || 5000);

const STAGE1_PEAK_X = 2.0;
const STAGE1_FLOOR_X = 0.8;
const CONTINUATION_CURRENT_X = 1.5;

function n(...vals) {
  for (const v of vals) {
    const x = Number(v);
    if (Number.isFinite(x) && x > 0) return x;
  }
  return null;
}

function loadState() {
  try { return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')); }
  catch { return { offset: 0, calls: {} }; }
}

function saveState(state) {
  fs.mkdirSync(path.dirname(STATE_FILE), { recursive: true });
  const tmp = `${STATE_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(state));
  fs.renameSync(tmp, STATE_FILE);
}

function appendVerdict(row) {
  fs.mkdirSync(path.dirname(OUTPUT), { recursive: true });
  fs.appendFileSync(OUTPUT, `${JSON.stringify(row)}\n`);
}

function normalize(raw) {
  const mint = raw.mint || raw.ca || raw.token;
  const callTs = n(raw.call_ts, raw.t0, raw.flag_ts, raw.entry_ts);
  const ts = n(raw.ts, raw.t, raw.snapshot_ts) || Date.now() / 1000;
  const entryMc = n(raw.entry_mc, raw.first_flag_mc);
  const mc = n(raw.mc, raw.current_mc, raw.market_cap);
  const entryLiq = n(raw.entry_liq, raw.liq_at_call);
  const liq = n(raw.liq, raw.current_liq, raw.liquidity);
  if (!mint || !callTs || !entryMc || !mc) return null;
  return {
    mint, sym: raw.sym || raw.symbol || '', callTs, ts, entryMc, mc,
    entryLiq, liq,
    kol: Number(raw.kol_count ?? raw.kol ?? 0) || 0,
    smart: Number(raw.smart_wallet_count ?? raw.smart ?? 0) || 0,
  };
}

function updateCall(prev, s) {
  const x = s.mc / s.entryMc;
  const ageMin = Math.max(0, (s.ts - s.callTs) / 60);
  const peakX = Math.max(prev?.peakX || x, x);
  const floorX = Math.min(prev?.floorX ?? x, x);
  const liqX = s.entryLiq && s.liq ? s.liq / s.entryLiq : (prev?.liqX ?? null);
  const hit2By30 = Boolean(prev?.hit2By30 || (ageMin <= 30 && peakX >= STAGE1_PEAK_X));
  const floorAt30 = ageMin <= 30 ? floorX : (prev?.floorAt30 ?? floorX);
  const stage1 = ageMin >= 30 && hit2By30 && floorAt30 >= STAGE1_FLOOR_X;
  const continuation = ageMin >= 60 && stage1 && liqX !== null && liqX > 1 && x >= CONTINUATION_CURRENT_X;

  let status = 'WATCH';
  if (ageMin < 30 && peakX >= 3) status = 'FAST_EXPANSION';
  else if (ageMin < 30 && peakX >= 2) status = 'EARLY_STRENGTH';
  else if (continuation && s.kol >= 1) status = 'STRONG_CONTINUATION';
  else if (continuation) status = 'CONTINUATION';
  else if (stage1) status = 'STAGE1_CONFIRMED';
  else if (ageMin >= 60 && x < 1.2) status = 'DEGRADED';

  return {
    mint: s.mint, sym: s.sym, callTs: s.callTs, lastTs: s.ts, ageMin,
    entryMc: s.entryMc, currentMc: s.mc, currentX: x,
    peakX, floorX, floorAt30, hit2By30,
    entryLiq: s.entryLiq, currentLiq: s.liq, liqX,
    kol: s.kol, smart: s.smart, stage1, continuation, status,
  };
}

function reasons(c) {
  const out = [];
  if (c.peakX >= 2) out.push(`peak ${c.peakX.toFixed(2)}x`);
  if (c.floorAt30 != null) out.push(`30m floor ${c.floorAt30.toFixed(2)}x`);
  if (c.liqX != null) out.push(`liquidity ${c.liqX.toFixed(2)}x entry`);
  if (c.currentX != null) out.push(`current ${c.currentX.toFixed(2)}x`);
  if (c.kol) out.push(`KOL ${c.kol}`);
  if (c.smart) out.push(`smart ${c.smart}`);
  return out;
}

function processLine(line, state) {
  let raw;
  try { raw = JSON.parse(line); } catch { return; }
  const s = normalize(raw);
  if (!s) return;
  const prev = state.calls[s.mint];
  const next = updateCall(prev, s);
  state.calls[s.mint] = next;

  if (!prev || prev.status !== next.status) {
    const verdict = {
      ts: s.ts,
      mint: s.mint,
      sym: s.sym,
      status: next.status,
      age_min: Number(next.ageMin.toFixed(2)),
      current_x: Number(next.currentX.toFixed(4)),
      peak_x: Number(next.peakX.toFixed(4)),
      floor_x: Number(next.floorX.toFixed(4)),
      floor_30m_x: Number(next.floorAt30.toFixed(4)),
      liq_x: next.liqX == null ? null : Number(next.liqX.toFixed(4)),
      kol_count: next.kol,
      smart_wallet_count: next.smart,
      stage1: next.stage1,
      continuation: next.continuation,
      reasons: reasons(next),
      mode: 'shadow',
      rule_version: 'continuation-v1-frozen',
    };
    appendVerdict(verdict);
    console.log(`[Continuation] ${s.sym || s.mint.slice(0, 8)} -> ${next.status}`, verdict.reasons.join(' | '));
  }
}

function readNew(state) {
  if (!fs.existsSync(INPUT)) return;
  const stat = fs.statSync(INPUT);
  if (stat.size < state.offset) state.offset = 0; // input rotated/truncated
  if (stat.size === state.offset) return;

  const fd = fs.openSync(INPUT, 'r');
  try {
    const len = stat.size - state.offset;
    const buf = Buffer.alloc(len);
    fs.readSync(fd, buf, 0, len, state.offset);
    state.offset = stat.size;
    for (const line of buf.toString('utf8').split('\n')) {
      if (line.trim()) processLine(line, state);
    }
  } finally { fs.closeSync(fd); }
  saveState(state);
}

async function main() {
  const state = loadState();
  console.log('⚡ GLiTCH Continuation Agent online — SHADOW MODE');
  console.log(`input:  ${INPUT}`);
  console.log(`output: ${OUTPUT}`);
  while (true) {
    try { readNew(state); }
    catch (e) { console.error('[Continuation] error:', e.message); }
    await new Promise(r => setTimeout(r, POLL_MS));
  }
}

main();
