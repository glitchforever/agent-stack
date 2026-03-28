/**
 * Glitch Deal Finder
 * Scrapes property records, permits, and off-market opportunities.
 * Sends investor-grade deal reports when ROI threshold is met.
 */
import 'dotenv/config';
import { sendAlert } from '../lib/alerts.js';

const MIN_ROI = 0.20; // 20% minimum projected ROI
const MAX_ALERTS_PER_DAY = 10;
const SCAN_INTERVAL = 60 * 60 * 1000; // 1 hour

let alertsToday = 0;

async function scanNYCPermits() {
  // NYC Open Data — DOB permit filings (free, no key needed)
  try {
    const url = 'https://data.cityofnewyork.us/resource/ipu4-2vj7.json?$limit=50&$order=filing_date DESC';
    const resp = await fetch(url);
    const permits = await resp.json();

    console.log(`  Found ${permits.length} recent permit filings`);

    const opportunities = [];
    for (const permit of permits) {
      // Look for gut renovation / new building permits — these signal undervalued properties
      const workType = (permit.job_type || '').toLowerCase();
      if (workType === 'a1' || workType === 'nb') { // A1 = major alteration, NB = new building
        opportunities.push({
          address: permit.job_location || 'Unknown',
          borough: permit.borough || '',
          type: workType === 'nb' ? 'New Building' : 'Major Renovation',
          owner: permit.owner_name || '',
          filingDate: permit.filing_date || '',
          estimatedCost: permit.initial_cost || 0,
        });
      }
    }

    return opportunities;
  } catch (e) {
    console.error('[Deals] NYC permit scan error:', e.message);
    return [];
  }
}

async function analyzeROI(opportunity) {
  // TODO: Pull comparable sales data
  // TODO: Estimate ARV (After Repair Value)
  // TODO: Calculate renovation cost from permit data
  // TODO: Project ROI

  // Placeholder analysis
  return {
    ...opportunity,
    estimatedARV: 0,
    renovationCost: opportunity.estimatedCost,
    projectedROI: 0, // TODO: calculate
    grade: 'UNGRADED',
  };
}

async function scan() {
  console.log(`\n⚡ GLITCH DEAL SCAN — ${new Date().toLocaleString()}`);
  console.log('─'.repeat(50));

  const permits = await scanNYCPermits();

  if (permits.length === 0) {
    console.log('  No new opportunities found');
    return;
  }

  console.log(`  ${permits.length} potential opportunities`);

  for (const opp of permits.slice(0, 10)) {
    const analysis = await analyzeROI(opp);
    console.log(`  ${opp.type}: ${opp.address} (${opp.borough}) — ${opp.owner}`);

    if (analysis.projectedROI >= MIN_ROI && alertsToday < MAX_ALERTS_PER_DAY) {
      alertsToday++;
      await sendAlert(`🏠 Deal Alert: ${opp.address}\nType: ${opp.type}\nROI: ${(analysis.projectedROI * 100).toFixed(0)}%\nCost: $${opp.estimatedCost}`);
    }
  }
}

async function main() {
  await sendAlert('🏠 Glitch Deal Finder online — scanning NYC permits');
  console.log('  TODO: Add comparable sales lookup');
  console.log('  TODO: Add ROI calculation');
  console.log('  TODO: Add SMS alerts via Twilio');

  while (true) {
    try { await scan(); } catch (e) {
      console.error('[Deals] Error:', e.message);
    }
    console.log(`\n  Next scan in 1 hour...`);
    await new Promise(r => setTimeout(r, SCAN_INTERVAL));
  }
}

main();
