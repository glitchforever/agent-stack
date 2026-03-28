/**
 * Glitch Crypto Agent
 * Mean reversion + momentum signals on BTC/ETH/SOL.
 * Paper mode by default — go live after 50+ trades with 50%+ win rate.
 */
import 'dotenv/config';
import { sendAlert, tradeAlert } from '../lib/alerts.js';
import { checkGuardrails, recordTrade } from '../lib/guardrails.js';

const SYMBOLS = ['BTC-USD'];
const SCAN_INTERVAL = 2 * 60 * 1000; // 2 minutes
const PAPER_MODE = process.env.PAPER_MODE !== 'false';

// Strategy params (backtest-tuned)
const Z_SCORE_THRESHOLD = 1.8;
const MIN_CONFIDENCE = 0.70;
const EMA_SHORT = 9;
const EMA_LONG = 21;

const priceHistory = {};

async function getPrice(symbol) {
  try {
    const resp = await fetch(`https://api.coinbase.com/v2/prices/${symbol}/spot`);
    const data = await resp.json();
    return parseFloat(data.data?.amount || 0);
  } catch (e) {
    console.error(`[Crypto] Price error for ${symbol}:`, e.message);
    return null;
  }
}

function calcEMA(prices, period) {
  if (prices.length < period) return null;
  const k = 2 / (period + 1);
  let ema = prices.slice(0, period).reduce((a, b) => a + b, 0) / period;
  for (let i = period; i < prices.length; i++) {
    ema = prices[i] * k + ema * (1 - k);
  }
  return ema;
}

function calcZScore(prices, period = 20) {
  if (prices.length < period) return 0;
  const slice = prices.slice(-period);
  const mean = slice.reduce((a, b) => a + b, 0) / slice.length;
  const std = Math.sqrt(slice.reduce((a, b) => a + (b - mean) ** 2, 0) / slice.length);
  if (std === 0) return 0;
  return (prices[prices.length - 1] - mean) / std;
}

async function analyze(symbol) {
  const price = await getPrice(symbol);
  if (!price) return null;

  if (!priceHistory[symbol]) priceHistory[symbol] = [];
  priceHistory[symbol].push(price);

  // Keep last 100 prices
  if (priceHistory[symbol].length > 100) priceHistory[symbol].shift();

  const prices = priceHistory[symbol];
  if (prices.length < 21) {
    console.log(`  ${symbol}: $${price.toLocaleString()} — collecting data (${prices.length}/21)`);
    return null;
  }

  const zScore = calcZScore(prices);
  const emaShort = calcEMA(prices, EMA_SHORT);
  const emaLong = calcEMA(prices, EMA_LONG);
  const trend = emaShort > emaLong ? 'BULL' : 'BEAR';

  console.log(`  ${symbol}: $${price.toLocaleString()} | z: ${zScore.toFixed(2)} | trend: ${trend} | EMA9: ${emaShort?.toFixed(0)} | EMA21: ${emaLong?.toFixed(0)}`);

  // Mean reversion signal
  if (Math.abs(zScore) >= Z_SCORE_THRESHOLD) {
    const direction = zScore > 0 ? 'SELL' : 'BUY';
    const confidence = Math.min(0.95, 0.5 + Math.abs(zScore) * 0.1);

    if (confidence >= MIN_CONFIDENCE) {
      return { symbol, price, direction, confidence, zScore, trend };
    }
  }

  return null;
}

async function scan() {
  console.log(`\n⚡ GLITCH CRYPTO SCAN — ${new Date().toLocaleString()}`);
  console.log('─'.repeat(50));

  for (const symbol of SYMBOLS) {
    const signal = await analyze(symbol);
    if (signal) {
      const check = checkGuardrails(10.0);
      if (!check.allowed) {
        console.log(`  BLOCKED: ${check.reason}`);
        continue;
      }

      console.log(`\n  🎯 SIGNAL: ${signal.direction} ${signal.symbol} @ $${signal.price.toLocaleString()}`);
      console.log(`     Confidence: ${(signal.confidence * 100).toFixed(0)}% | z-score: ${signal.zScore.toFixed(2)}`);

      if (PAPER_MODE) {
        console.log('     [PAPER MODE] — not executing');
        await tradeAlert('Crypto', signal.direction, `${signal.symbol} @ $${signal.price.toLocaleString()} (PAPER) | conf: ${(signal.confidence * 100).toFixed(0)}%`);
      } else {
        // TODO: Execute via Coinbase API
        // recordTrade(10.0);
        await tradeAlert('Crypto', signal.direction, `${signal.symbol} @ $${signal.price.toLocaleString()} (LIVE) | conf: ${(signal.confidence * 100).toFixed(0)}%`);
      }
    }
  }
}

async function main() {
  const mode = PAPER_MODE ? 'PAPER' : 'LIVE';
  await sendAlert(`⚡ Glitch Crypto Agent online — ${mode} mode — scanning every 2 min`);

  while (true) {
    try { await scan(); } catch (e) {
      console.error('[Crypto] Error:', e.message);
    }
    await new Promise(r => setTimeout(r, SCAN_INTERVAL));
  }
}

main();
