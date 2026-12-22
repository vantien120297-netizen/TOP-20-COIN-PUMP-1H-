import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { getSignals, getPerformance, getState, closeDatabase } from './database.js';
import { runScan, startScanner, stopScanner, scannerConfig } from './scanner.js';

const app = express();
const port = Number(process.env.PORT) || 8080;
const origins = (process.env.ALLOWED_ORIGINS || 'https://vantien120297-netizen.github.io')
  .split(',').map(x => x.trim()).filter(Boolean);
app.disable('x-powered-by');
app.use(helmet());
app.use(cors({ origin(origin, callback) {
  if (!origin || origins.includes('*') || origins.includes(origin)) return callback(null, true);
  return callback(new Error('Origin not allowed'));
} }));
app.use(express.json({ limit: '32kb' }));

app.get('/health', (_req, res) => res.json({ ok: true, service: 'top20-radar-server', time: Date.now() }));
app.get('/api/status', (_req, res) => {
  res.json({ server: getState('server_status') || { state: 'starting' }, lastScan: getState('last_scan'), config: scannerConfig() });
});
app.get('/api/market', (_req, res) => {
  const last = getState('last_scan');
  if (!last) return res.status(503).json({ error: 'Market scan is not ready yet' });
  res.json({ updatedAt: last.completedAt, candidates: last.candidates, analysed: last.analysed,
    pumpCount: last.pumpCount, earlyCount: last.earlyCount, top20: last.top20, early: last.early });
});
app.get('/api/signals', (req, res) => {
  const limit = Math.min(1000, Math.max(1, Number(req.query.limit) || 100));
  const outcome = ['PENDING','WIN','LOSS','EXPIRED'].includes(req.query.outcome) ? req.query.outcome : undefined;
  const symbol = typeof req.query.symbol === 'string' ? req.query.symbol : undefined;
  res.json({ signals: getSignals({ limit, outcome, symbol }) });
});
app.get('/api/performance', (_req, res) => res.json(getPerformance()));
app.post('/api/scan', async (req, res) => {
  const token = process.env.ADMIN_TOKEN;
  if (!token || req.get('authorization') !== `Bearer ${token}`) return res.status(401).json({ error: 'Unauthorized' });
  try { res.json(await runScan()); }
  catch (error) { res.status(502).json({ error: error.message }); }
});
app.use((error, _req, res, _next) => {
  if (error.message === 'Origin not allowed') return res.status(403).json({ error: error.message });
  console.error('[api]', error);
  res.status(500).json({ error: 'Internal server error' });
});

const server = app.listen(port, '0.0.0.0', () => {
  console.log(`[radar-server] listening on :${port}`);
  startScanner();
});
function shutdown() {
  console.log('[radar-server] shutting down');
  stopScanner();
  server.close(() => { closeDatabase(); process.exit(0); });
  setTimeout(() => process.exit(1), 10000).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
