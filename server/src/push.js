import webpush from 'web-push';
import { getPushSubscriptions, deletePushSubscription, getState, setState } from './database.js';

const publicKey = process.env.VAPID_PUBLIC_KEY || '';
const privateKey = process.env.VAPID_PRIVATE_KEY || '';
const subject = process.env.VAPID_SUBJECT || 'mailto:admin@example.com';
let timer = null;
let configured = false;

if (publicKey && privateKey) {
  webpush.setVapidDetails(subject, publicKey, privateKey);
  configured = true;
}

export function getPublicPushKey() { return configured ? publicKey : null; }

export async function sendPushToAll(payload) {
  if (!configured) return { sent: 0, skipped: true, reason: 'vapid_not_configured' };
  const subscriptions = getPushSubscriptions();
  let sent = 0;
  await Promise.all(subscriptions.map(async ({ endpoint, subscription }) => {
    try {
      await webpush.sendNotification(subscription, JSON.stringify(payload), { TTL: 300, urgency: 'high' });
      sent++;
    } catch (error) {
      if (error.statusCode === 404 || error.statusCode === 410) deletePushSubscription(endpoint);
      else console.error('[web-push] delivery failed:', error.statusCode || error.message);
    }
  }));
  return { sent };
}

// Notify once when a coin enters the +2% to under +5% 1H range.
// At +5% or higher, mute that coin for the current move. It can alert again
// only after its 1H change falls below +2% and later crosses +2% again.
async function checkForNewPumpSignals() {
  const scan = getState('last_scan');
  if (!scan?.completedAt || !Array.isArray(scan.top20)) return;

  const visible = [...scan.top20, ...(scan.early || [])];
  const previous = getState('push_2pct_1h_states');
  const states = previous && typeof previous === 'object' && !Array.isArray(previous)
    ? { ...previous }
    : {};
  const alerts = [];

  for (const item of visible) {
    if (!item?.symbol || !Number.isFinite(Number(item.change1h))) continue;
    const symbol = item.symbol;
    const change1h = Number(item.change1h);

    if (change1h >= 5) {
      states[symbol] = 'muted_at_5pct';
    } else if (change1h >= 2) {
      if (states[symbol] !== 'alerted') alerts.push({ symbol, change1h });
      states[symbol] = 'alerted';
    } else {
      delete states[symbol];
    }
  }

  setState('push_2pct_1h_states', states);
  if (!alerts.length) return;

  await sendPushToAll({
    title: '⚡ COIN TĂNG +2% TRONG 1H',
    body: alerts.map(item => item.symbol + ' +' + item.change1h.toFixed(2) + '%/1H').join(' · '),
    url: '/',
    tag: 'radar-2pct-1h-' + alerts.map(item => item.symbol).join('-'),
    symbols: alerts.map(item => item.symbol),
    timestamp: Date.now()
  });
}

export function startPushMonitor() {
  if (timer) return;
  if (!configured) {
    console.warn('[web-push] VAPID keys are not configured; push delivery is disabled.');
    return;
  }
  checkForNewPumpSignals().catch(error => console.error('[web-push]', error.message));
  timer = setInterval(() => checkForNewPumpSignals().catch(error => console.error('[web-push]', error.message)), 15000);
}
export function stopPushMonitor() {
  if (timer) clearInterval(timer);
  timer = null;
}
