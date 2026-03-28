import { readFileSync, existsSync, writeFileSync } from 'fs';
import { join } from 'path';

const STATE_FILE = join(process.cwd(), 'state', 'daily_risk.json');

function loadState() {
  if (!existsSync(STATE_FILE)) return { date: '', spent: 0, trades: 0 };
  try { return JSON.parse(readFileSync(STATE_FILE, 'utf8')); } catch { return { date: '', spent: 0, trades: 0 }; }
}

function saveState(state) {
  const dir = join(process.cwd(), 'state');
  if (!existsSync(dir)) { import('fs').then(fs => fs.mkdirSync(dir, { recursive: true })); }
  writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
}

export function checkGuardrails(riskAmount, config = {}) {
  const maxPerTrade = config.max_per_trade || 5.0;
  const dailyCap = config.daily_loss_cap || 15.0;
  const maxTrades = config.max_trades_per_day || 5;

  const today = new Date().toISOString().split('T')[0];
  const state = loadState();

  // Reset if new day
  if (state.date !== today) {
    state.date = today;
    state.spent = 0;
    state.trades = 0;
  }

  // Check per-trade limit
  if (riskAmount > maxPerTrade) {
    return { allowed: false, reason: `Exceeds max per trade ($${riskAmount} > $${maxPerTrade})` };
  }

  // Check daily spend
  if (state.spent + riskAmount > dailyCap) {
    return { allowed: false, reason: `Daily cap hit ($${state.spent.toFixed(2)} + $${riskAmount} > $${dailyCap})` };
  }

  // Check trade count
  if (state.trades >= maxTrades) {
    return { allowed: false, reason: `Max trades hit (${state.trades}/${maxTrades})` };
  }

  return { allowed: true, remaining: dailyCap - state.spent - riskAmount, tradesLeft: maxTrades - state.trades - 1 };
}

export function recordTrade(riskAmount) {
  const today = new Date().toISOString().split('T')[0];
  const state = loadState();
  if (state.date !== today) { state.date = today; state.spent = 0; state.trades = 0; }
  state.spent += riskAmount;
  state.trades += 1;
  saveState(state);
}
