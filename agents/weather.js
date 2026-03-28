/**
 * Glitch Weather Agent
 * Scans NWS forecasts vs Kalshi bucket markets for mispricing.
 * Buys cheap NO contracts when forecast is far from the bucket.
 */
import 'dotenv/config';
import { sendAlert, tradeAlert } from '../lib/alerts.js';
import { checkGuardrails, recordTrade } from '../lib/guardrails.js';

const CITIES = {
  NYC:     { lat: 40.7128, lon: -74.0060, code: 'NY' },
  Chicago: { lat: 41.8781, lon: -87.6298, code: 'CHI' },
  Miami:   { lat: 25.7617, lon: -80.1918, code: 'MIA' },
  LA:      { lat: 34.0522, lon: -118.2437, code: 'LAX' },
  Denver:  { lat: 39.7392, lon: -104.9903, code: 'DEN' },
  Austin:  { lat: 30.2672, lon: -97.7431, code: 'AUS' },
  Philly:  { lat: 39.9526, lon: -75.1652, code: 'PHIL' },
  Dallas:  { lat: 32.7767, lon: -96.7970, code: 'DAL' },
  Phoenix: { lat: 33.4484, lon: -112.0740, code: 'PHX' },
  Houston: { lat: 29.7604, lon: -95.3698, code: 'HOU' },
};

const SCAN_INTERVAL = 30 * 60 * 1000; // 30 minutes
const MIN_GAP = 4.0; // Minimum degrees gap to consider a play

async function getForecast(lat, lon) {
  // NWS API: free, no key needed, 30-min cache
  try {
    const pointResp = await fetch(`https://api.weather.gov/points/${lat},${lon}`, {
      headers: { 'User-Agent': 'GlitchAgent/1.0' }
    });
    const point = await pointResp.json();
    const forecastUrl = point.properties?.forecast;
    if (!forecastUrl) return null;

    await new Promise(r => setTimeout(r, 500)); // Rate limit: 0.5s between calls

    const fcResp = await fetch(forecastUrl, {
      headers: { 'User-Agent': 'GlitchAgent/1.0' }
    });
    const fc = await fcResp.json();
    const periods = fc.properties?.periods || [];

    // Get today's high and tonight's low
    const dayPeriod = periods.find(p => p.isDaytime);
    const nightPeriod = periods.find(p => !p.isDaytime);

    return {
      high: dayPeriod?.temperature || null,
      low: nightPeriod?.temperature || null,
      description: dayPeriod?.shortForecast || '',
    };
  } catch (e) {
    console.error(`[Weather] Forecast error: ${e.message}`);
    return null;
  }
}

async function scan() {
  console.log(`\n⚡ GLITCH WEATHER SCAN — ${new Date().toLocaleString()}`);
  console.log('─'.repeat(50));

  const plays = [];

  for (const [city, info] of Object.entries(CITIES)) {
    const forecast = await getForecast(info.lat, info.lon);
    if (!forecast || !forecast.high) {
      console.log(`  ${city}: forecast unavailable`);
      continue;
    }

    console.log(`  ${city}: High ${forecast.high}°F / Low ${forecast.low}°F — ${forecast.description}`);

    // TODO: Compare forecast to Kalshi bucket markets
    // TODO: Find buckets where forecast is MIN_GAP+ degrees away
    // TODO: Check NO ask price — only enter at 1-20c
    // Example play structure:
    // plays.push({ city, code: info.code, forecast: forecast.high, bucket: '55-56', gap: 17.5, askCents: 5 });
  }

  if (plays.length > 0) {
    console.log(`\n  Found ${plays.length} plays`);
    // TODO: Auto-place orders via Kalshi API (with guardrail checks)
    for (const play of plays) {
      const check = checkGuardrails(2.0); // $2 risk per trade
      if (!check.allowed) {
        console.log(`  BLOCKED: ${check.reason}`);
        continue;
      }
      // TODO: place_order(play)
      // recordTrade(2.0);
      await tradeAlert('Weather', 'BUY', `${play.city} NO B${play.bucket} — gap ${play.gap}°`);
    }
  } else {
    console.log('\n  No plays found this scan');
  }
}

// Main loop
async function main() {
  await sendAlert('⚡ Glitch Weather Agent online — scanning every 30 min');

  while (true) {
    try {
      await scan();
    } catch (e) {
      console.error('[Weather] Scan error:', e.message);
      await sendAlert(`❌ Weather scan error: ${e.message}`);
    }
    console.log(`\n  Next scan in 30 min...`);
    await new Promise(r => setTimeout(r, SCAN_INTERVAL));
  }
}

main();
