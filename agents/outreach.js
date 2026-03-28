/**
 * Glitch Outreach Bot
 * Automated email sequences, follow-ups, and lead tracking.
 */
import 'dotenv/config';
import { sendAlert } from '../lib/alerts.js';

const RESEND_KEY = process.env.RESEND_API_KEY || '';
const MAX_EMAILS_PER_DAY = 50;
let emailsSent = 0;

const SEQUENCES = {
  cold_intro: [
    { delay: 0, subject: 'Quick question about {company}', body: 'Hey {name},\n\nSaw your work on {platform}. I built an AI system that {value_prop}.\n\nWorth a 2-min look?\n\n{link}' },
    { delay: 3, subject: 'Re: Quick question about {company}', body: 'Hey {name},\n\nJust following up — {social_proof}.\n\nHappy to show you a quick demo.\n\n{link}' },
    { delay: 7, subject: 'Last one from me', body: 'Hey {name},\n\nNo worries if the timing isn\'t right. Just wanted to make sure this landed.\n\n{one_liner}\n\n{link}' },
  ],

  warm_followup: [
    { delay: 0, subject: '{name} — your system is ready', body: 'Hey {name},\n\nYour AI agent stack is configured and ready to deploy.\n\nHere\'s what we built: {agent_list}\n\nDeploy now: {link}' },
  ],
};

function fillTemplate(template, data) {
  let result = template;
  for (const [key, value] of Object.entries(data)) {
    result = result.replace(new RegExp(`\\{${key}\\}`, 'g'), value);
  }
  return result;
}

async function sendEmail(to, subject, body) {
  if (!RESEND_KEY) {
    console.log(`  [DRY RUN] Would send to ${to}: "${subject}"`);
    return true;
  }

  if (emailsSent >= MAX_EMAILS_PER_DAY) {
    console.log(`  Daily email limit reached (${MAX_EMAILS_PER_DAY})`);
    return false;
  }

  try {
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${RESEND_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: 'Glitch Network <onboarding@resend.dev>',
        to, subject,
        text: body,
      }),
    });

    if (resp.ok) {
      emailsSent++;
      console.log(`  ✓ Sent to ${to} (${emailsSent}/${MAX_EMAILS_PER_DAY} today)`);
      return true;
    } else {
      console.error(`  ✗ Failed to send to ${to}: ${resp.status}`);
      return false;
    }
  } catch (e) {
    console.error(`  ✗ Email error: ${e.message}`);
    return false;
  }
}

async function runSequence(sequenceName, leads) {
  const sequence = SEQUENCES[sequenceName];
  if (!sequence) {
    console.log(`  Unknown sequence: ${sequenceName}`);
    return;
  }

  console.log(`\n  Running "${sequenceName}" for ${leads.length} leads`);

  for (const lead of leads) {
    const step = sequence[lead.step || 0];
    if (!step) continue;

    const subject = fillTemplate(step.subject, lead);
    const body = fillTemplate(step.body, lead);

    await sendEmail(lead.email, subject, body);
  }
}

async function main() {
  console.log('⚡ GLITCH OUTREACH BOT');
  console.log('─'.repeat(50));
  console.log(`  Max emails/day: ${MAX_EMAILS_PER_DAY}`);
  console.log(`  Sequences: ${Object.keys(SEQUENCES).join(', ')}`);
  console.log(`  Resend: ${RESEND_KEY ? 'configured' : 'NOT configured (dry run mode)'}`);
  console.log('\n  TODO: Load leads from CSV/database');
  console.log('  TODO: Track opens and clicks');
  console.log('  TODO: Auto-advance sequence steps based on delays');

  await sendAlert('📧 Glitch Outreach Bot online');

  // TODO: Load leads and run sequences
  // Example:
  // const leads = loadLeads();
  // await runSequence('cold_intro', leads);
}

main();
