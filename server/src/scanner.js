import {
  addSignal, getMonitoredSignals, getSignals, saveSignalProgress, setState
} from './database.js';

const API_HOSTS = (process.env.BINANCE_API_HOSTS || 'https://api.binance.com,https://api1.binance.com,https://api2.binance.com')
  .split(',').map(x => x.trim()).filter(Boolean);
const SCAN_INTERVAL_MS = Math.max(30000, Number(process.env.SCAN_INTERVAL_MS) || 60000);
const WIN_TARGET = Number(process.env.WIN_TARGET_PCT) || 3;
const LOSS_LIMIT = Number(process.env.LOSS_LIMIT_PCT) || -2;
const EVALUATION_MINUTES = Number(process.env.EVALUATION_MINUTES) || 60;
const MIN_QUOTE_VOLUME = Number(process.env.MIN_QUOTE_VOLUME_USDT) || 100000;
let scanning = false;
let timer = null;

async function binanceGet(path) {
  let lastError;
  for (const host of API_HOSTS) {
    try {
      const response = await fetch(host + path, { signal: AbortSignal.timeout(12000), headers: { 'User-Agent': 'TOP20-RADAR-SERVER/2.3' } });
      if (!response.ok) throw new Error(`Binance HTTP ${response.status}`);
      return await response.json();
    } catch (error) { lastError = error; }
  }
  throw lastError || new Error('Không kết nối được Binance');
}
async function pool(items, limit, workerFn) {
  const output = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: limit }, async () => {
    while (true) {
      const i = next++;
      if (i >= items.length) return;
      try { output[i] = await workerFn(items[i]); } catch { output[i] = null; }
    }
  }));
  return output;
}
function score(change1h, volumeSpike, breakout, pump) {
  const momentum = Math.min(Math.max(change1h, 0) / 10, 1) * 35;
  const volume = Math.min(Math.max(volumeSpike, 0) / 4, 1) * 30;
  return Math.trunc(Math.min(100, momentum + volume + (breakout ? 20 : 0) + (pump ? 15 : 0)));
}
function confidence(change1h, volumeSpike, breakout, change24h, volume1h) {
  const momentum = Math.min(Math.max(change1h, 0) / 8, 1) * 30;
  const volume = Math.min(Math.max(volumeSpike, 0) / 3, 1) * 30;
  const trend = Math.min(Math.max(change24h, 0) / 20, 1) * 10;
  const liquidity = Math.min(Math.max(volume1h, 0) / 500000, 1) * 10;
  return Math.trunc(Math.min(100, momentum + volume + (breakout ? 20 : 0) + trend + liquidity));
}
async function analyse(symbol, change24h, inTop100) {
  const candles = await binanceGet(`/api/v3/klines?symbol=${encodeURIComponent(symbol)}&interval=1m&limit=106`);
  if (!Array.isArray(candles) || candles.length < 106) return null;
  const open60 = Number(candles[candles.length - 61][1]);
  const latest = Number(candles[candles.length - 1][4]);
  if (!(open60 > 0) || !(latest > 0)) return null;
  const change1h = (latest / open60 - 1) * 100;
  const recentFive = candles.slice(-5).reduce((sum, row) => sum + Number(row[7] || 0), 0);
  const priorStart = candles.length - 105;
  const buckets = Array.from({ length: 20 }, (_, bucket) => {
    let sum = 0;
    for (let i = priorStart + bucket * 5; i < priorStart + bucket * 5 + 5; i++) sum += Number(candles[i][7] || 0);
    return sum;
  });
  const averageFive = buckets.reduce((sum, value) => sum + value, 0) / buckets.length;
  const volumeSpike = averageFive > 0 ? recentFive / averageFive : 0;
  const highs = candles.slice(-21, -1).map(row => Number(row[2])).filter(Number.isFinite);
  const previousHigh = highs.length ? Math.max(...highs) : 0;
  const breakout = latest > previousHigh && previousHigh > 0;
  const pump = change1h >= 5 && volumeSpike >= 2;
  const early = !inTop100 && change1h >= 2 && volumeSpike >= 2;
  const volume1h = candles.slice(-60).reduce((sum, row) => sum + Number(row[7] || 0), 0);
  return { symbol, price: latest, change1h, change24h, volume1h, volumeSpike, breakout, pump, early,
    score: score(change1h, volumeSpike, breakout, pump),
    confidence: confidence(change1h, volumeSpike, breakout, change24h, volume1h) };
}
function updateOpenSignals(tickerBySymbol, now) {
  const active = getMonitoredSignals(now, EVALUATION_MINUTES);
  for (const signal of active) {
    const ticker = tickerBySymbol.get(signal.symbol);
    if (!ticker || !(ticker.price > 0)) continue;
    const move = (ticker.price / signal.entry_price - 1) * 100;
    const elapsed = (now - signal.created_at) / 60000;
    const checkpoints = JSON.parse(signal.checkpoints || '{}');
    for (const minute of [15, 30, 60]) {
      if (elapsed >= minute && !checkpoints[String(minute)]) {
        checkpoints[String(minute)] = { at: now, price: ticker.price, changePct: move };
      }
    }
    let firstHit = signal.first_hit ? JSON.parse(signal.first_hit) : null;
    let outcome = signal.outcome;
    let outcomeAt = signal.outcome_at;
    if (!firstHit && move >= WIN_TARGET) firstHit = { outcome: 'WIN', at: now, move };
    if (!firstHit && move <= LOSS_LIMIT) firstHit = { outcome: 'LOSS', at: now, move };
    if (firstHit) { outcome = firstHit.outcome; outcomeAt = firstHit.at; }
    else if (elapsed >= EVALUATION_MINUTES) { outcome = 'EXPIRED'; outcomeAt = now; }
    saveSignalProgress({
      id: signal.id, outcome, outcomeAt, firstHit: firstHit ? JSON.stringify(firstHit) : null,
      maxMove: Math.max(signal.max_move || 0, move), minMove: Math.min(signal.min_move || 0, move),
      lastPrice: ticker.price, lastObservedAt: now, checkpoints: JSON.stringify(checkpoints)
    });
  }
}
export async function runScan() {
  if (scanning) return { skipped: true, reason: 'scan_in_progress' };
  scanning = true;
  const startedAt = Date.now();
  try {
    const [info, tickers] = await Promise.all([
      binanceGet('/api/v3/exchangeInfo'),
      binanceGet('/api/v3/ticker/24hr')
    ]);
    const allowed = new Set(info.symbols.filter(s => {
      const spotAllowed = s.isSpotTradingAllowed === undefined ? true : !!s.isSpotTradingAllowed;
      const leveraged = ['UPUSDT','DOWNUSDT','BULLUSDT','BEARUSDT'].some(suffix => s.symbol.endsWith(suffix));
      return s.status === 'TRADING' && s.quoteAsset === 'USDT' && spotAllowed && !leveraged;
    }).map(s => s.symbol));
    const eligible = tickers.map(t => ({
      symbol: t.symbol, change24h: Number(t.priceChangePercent) || 0,
      quoteVolume: Number(t.quoteVolume) || 0, price: Number(t.lastPrice) || 0
    })).filter(t => allowed.has(t.symbol) && t.quoteVolume >= MIN_QUOTE_VOLUME);
    const top100 = [...eligible].sort((a,b) => b.change24h-a.change24h).slice(0,100);
    const highLiquidity = [...eligible].sort((a,b) => b.quoteVolume-a.quoteVolume).slice(0,80);
    const topSet = new Set(top100.map(t => t.symbol));
    const bySymbol = new Map(eligible.map(t => [t.symbol,t]));
    const candidates = [...new Set([...top100.map(t=>t.symbol), ...highLiquidity.map(t=>t.symbol)])];
    const analysed = (await pool(candidates, 8, symbol => {
      const ticker = bySymbol.get(symbol);
      return analyse(symbol, ticker?.change24h || 0, topSet.has(symbol));
    })).filter(Boolean).sort((a,b) => b.change1h-a.change1h);
    const now = Date.now();
    // Use the full 24h ticker snapshot to monitor existing signals, even when a coin
    // is no longer part of the current analysis candidate set.
    updateOpenSignals(new Map(tickers.map(t => [t.symbol, { price: Number(t.lastPrice) || 0 }])), now);
    const existing = getSignals({ limit: 1000 });
    for (const row of analysed.filter(item => item.pump)) {
      const latest = existing.find(s => s.symbol === row.symbol);
      if (latest && now - latest.createdAt < EVALUATION_MINUTES * 60000) continue;
      addSignal({
        id: row.symbol + '_' + now, symbol: row.symbol, createdAt: now, entryPrice: row.price,
        change1h: row.change1h, change24h: row.change24h, volumeSpike: row.volumeSpike,
        volume1h: row.volume1h, radarScore: row.score, confidenceScore: row.confidence,
        breakout: row.breakout, checkpoints: { '15': null, '30': null, '60': null }
      });
    }
    const result = {
      startedAt, completedAt: Date.now(), durationMs: Date.now() - startedAt,
      candidates: candidates.length, analysed: analysed.length,
      pumpCount: analysed.filter(x => x.pump).length,
      earlyCount: analysed.filter(x => x.early).length,
      top20: analysed.slice(0,20), early: analysed.filter(x => x.early).slice(0,10)
    };
    setState('last_scan', result);
    setState('server_status', { state: 'online', lastSuccessAt: Date.now(), lastError: null });
    return result;
  } catch (error) {
    setState('server_status', { state: 'degraded', lastError: error.message, lastErrorAt: Date.now() });
    throw error;
  } finally { scanning = false; }
}
export function startScanner() {
  if (timer) return;
  const run = () => runScan().catch(error => console.error('[scanner]', error.message));
  run();
  timer = setInterval(run, SCAN_INTERVAL_MS);
}
export function stopScanner() {
  if (timer) clearInterval(timer);
  timer = null;
}
export function scannerConfig() {
  return { intervalMs: SCAN_INTERVAL_MS, winTargetPct: WIN_TARGET, lossLimitPct: LOSS_LIMIT, evaluationMinutes: EVALUATION_MINUTES };
}
