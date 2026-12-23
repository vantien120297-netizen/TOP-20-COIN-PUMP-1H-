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

async function checkForNewPumpSignals() {
  const scan = getState('last_scan');
  if (!scan?.completedAt || !Array.isArray(scan.top20)) return;
  const active = [...scan.top20, ...(scan.early || [])]
    .filter(item => item.pump === true)
    .map(item => item.symbol);
  const current = [...new Set(active)].sort();
  const previous = getState('push_active_symbols');
  if (previous === null) {
    setState('push_active_symbols', current);
    return;
  }
  const old = new Set(Array.isArray(previous) ? previous : []);
  const fresh = current.filter(symbol => !old.has(symbol));
  setState('push_active_symbols', current);
  if (!fresh.length) return;
  await sendPushToAll({
    title: '⚡ TOP 20 COIN PUMP 1H',
    body: fresh.map(symbol => symbol + ' vừa đạt điều kiện PUMP ≥ 5%/1H').join(' · '),
    url: '/',
    tag: 'radar-pump-' + fresh.join('-'),
    symbols: fresh,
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
