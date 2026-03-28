import 'dotenv/config';

const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || '';
const CHAT_ID = process.env.TELEGRAM_CHAT_ID || '';

export async function sendAlert(message) {
  if (!BOT_TOKEN || !CHAT_ID) {
    console.log('[ALERT] No Telegram config — logging only:', message);
    return;
  }

  try {
    const resp = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: CHAT_ID, text: message, parse_mode: 'HTML' }),
    });
    if (!resp.ok) console.error('[ALERT] Telegram error:', resp.status);
  } catch (e) {
    console.error('[ALERT] Failed:', e.message);
  }
}

export async function tradeAlert(agent, action, details) {
  const emoji = action === 'BUY' ? '🟢' : action === 'SELL' ? '🔴' : '⚡';
  const msg = `${emoji} <b>${agent}</b>\n${action}: ${details}`;
  await sendAlert(msg);
}
