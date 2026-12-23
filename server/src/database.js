import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

const dataDir = process.env.DATA_DIR || '/data';
fs.mkdirSync(dataDir, { recursive: true });
const db = new Database(path.join(dataDir, 'radar.sqlite'));
db.pragma('journal_mode = WAL');
db.pragma('busy_timeout = 5000');

db.exec(`
  CREATE TABLE IF NOT EXISTS signals (
    id TEXT PRIMARY KEY,
    symbol TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    entry_price REAL NOT NULL,
    change_1h REAL,
    change_24h REAL,
    volume_spike REAL,
    volume_1h REAL,
    radar_score INTEGER,
    confidence_score INTEGER,
    breakout INTEGER DEFAULT 0,
    outcome TEXT NOT NULL DEFAULT 'PENDING',
    outcome_at INTEGER,
    first_hit TEXT,
    max_move REAL NOT NULL DEFAULT 0,
    min_move REAL NOT NULL DEFAULT 0,
    last_price REAL,
    last_observed_at INTEGER,
    checkpoints TEXT NOT NULL DEFAULT '{}'
  );
  CREATE INDEX IF NOT EXISTS idx_signals_created ON signals(created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_signals_symbol ON signals(symbol);
  CREATE INDEX IF NOT EXISTS idx_signals_outcome ON signals(outcome);
  CREATE TABLE IF NOT EXISTS push_subscriptions (
    endpoint TEXT PRIMARY KEY,
    subscription TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS system_state (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
`);

const insertSignal = db.prepare(`
  INSERT OR IGNORE INTO signals
  (id,symbol,created_at,entry_price,change_1h,change_24h,volume_spike,volume_1h,
   radar_score,confidence_score,breakout,outcome,last_price,last_observed_at,checkpoints)
  VALUES (@id,@symbol,@createdAt,@entryPrice,@change1h,@change24h,@volumeSpike,@volume1h,
   @radarScore,@confidenceScore,@breakout,'PENDING',@entryPrice,@createdAt,@checkpoints)
`);

const updateSignal = db.prepare(`
  UPDATE signals SET outcome=@outcome,outcome_at=@outcomeAt,first_hit=@firstHit,
  max_move=@maxMove,min_move=@minMove,last_price=@lastPrice,
  last_observed_at=@lastObservedAt,checkpoints=@checkpoints WHERE id=@id
`);

export function addSignal(signal) {
  return insertSignal.run({ ...signal, breakout: signal.breakout ? 1 : 0, checkpoints: JSON.stringify(signal.checkpoints) }).changes > 0;
}
export function getSignals({ limit = 100, outcome, symbol } = {}) {
  const safeLimit = Math.max(1, Math.min(1000, Number(limit) || 100));
  let sql = 'SELECT * FROM signals';
  const where = [], params = [];
  if (outcome) { where.push('outcome = ?'); params.push(outcome); }
  if (symbol) { where.push('symbol = ?'); params.push(symbol.toUpperCase()); }
  if (where.length) sql += ' WHERE ' + where.join(' AND ');
  sql += ' ORDER BY created_at DESC LIMIT ?';
  params.push(safeLimit);
  return db.prepare(sql).all(...params).map(row => ({
    id: row.id, symbol: row.symbol, createdAt: row.created_at, entryPrice: row.entry_price,
    change1h: row.change_1h, change24h: row.change_24h, volumeSpike: row.volume_spike,
    volume1h: row.volume_1h, radarScore: row.radar_score, confidenceScore: row.confidence_score,
    breakout: !!row.breakout, outcome: row.outcome, outcomeAt: row.outcome_at,
    firstHit: row.first_hit ? JSON.parse(row.first_hit) : null,
    maxMove: row.max_move, minMove: row.min_move, lastPrice: row.last_price,
    lastObservedAt: row.last_observed_at, checkpoints: JSON.parse(row.checkpoints || '{}')
  }));
}
export function getMonitoredSignals(now, minutes = 60) {
  const cutoff = now - minutes * 60000;
  return db.prepare('SELECT * FROM signals WHERE created_at >= ? ORDER BY created_at ASC').all(cutoff);
}
export function saveSignalProgress(signal) { updateSignal.run(signal); }
export function getPerformance() {
  const counts = db.prepare("SELECT outcome, COUNT(*) AS total FROM signals GROUP BY outcome").all();
  const result = { total: 0, wins: 0, losses: 0, pending: 0, expired: 0, decided: 0, winRate: null };
  for (const row of counts) {
    result.total += row.total;
    if (row.outcome === 'WIN') result.wins = row.total;
    if (row.outcome === 'LOSS') result.losses = row.total;
    if (row.outcome === 'PENDING') result.pending = row.total;
    if (row.outcome === 'EXPIRED') result.expired = row.total;
  }
  result.decided = result.wins + result.losses;
  result.winRate = result.decided ? Number((result.wins / result.decided * 100).toFixed(2)) : null;
  return result;
}
export function setState(key, value) {
  db.prepare('INSERT INTO system_state(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value')
    .run(key, JSON.stringify(value));
}
export function getState(key) {
  const row = db.prepare('SELECT value FROM system_state WHERE key=?').get(key);
  return row ? JSON.parse(row.value) : null;
}

export function savePushSubscription(subscription) {
  db.prepare('INSERT INTO push_subscriptions(endpoint,subscription,created_at) VALUES(?,?,?) ON CONFLICT(endpoint) DO UPDATE SET subscription=excluded.subscription')
    .run(subscription.endpoint, JSON.stringify(subscription), Date.now());
}
export function getPushSubscriptions() {
  return db.prepare('SELECT endpoint,subscription FROM push_subscriptions').all()
    .map(row => ({ endpoint: row.endpoint, subscription: JSON.parse(row.subscription) }));
}
export function deletePushSubscription(endpoint) {
  return db.prepare('DELETE FROM push_subscriptions WHERE endpoint=?').run(endpoint).changes > 0;
}
export function closeDatabase() { db.close(); }
