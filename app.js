// iOS PWA port of TOP20 COIN PUMP 1H Android V2 with V2.1 signal filters.
const $ = id => document.getElementById(id);
const API = ['https://api.binance.com', 'https://api1.binance.com', 'https://api2.binance.com'];
let scanning = false;
let alerted = new Set();
let latestAnalysed = [];

const DB_NAME = 'radar-pump-history';
const DB_VERSION = 1;
const WIN_TARGET = 3;
const LOSS_LIMIT = -2;
const EVALUATION_MINUTES = 60;
function openSignalDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('signals')) {
        const store = db.createObjectStore('signals', { keyPath: 'id' });
        store.createIndex('createdAt', 'createdAt');
        store.createIndex('symbol', 'symbol');
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
async function readSignals() {
  const db = await openSignalDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('signals', 'readonly');
    const req = tx.objectStore('signals').getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => db.close();
  });
}
async function writeSignal(signal) {
  const db = await openSignalDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('signals', 'readwrite');
    tx.objectStore('signals').put(signal);
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror = () => { db.close(); reject(tx.error); };
  });
}
function percentMove(price, entry) { return entry > 0 ? (price / entry - 1) * 100 : 0; }
async function updateSignalHistory(rows) {
  const now = Date.now();
  const bySymbol = new Map(rows.map(row => [row.symbol, row]));
  const signals = await readSignals();
  for (const signal of signals) {
    if (signal.monitoringComplete) continue;
    const row = bySymbol.get(signal.symbol);
    if (!row) continue;
    const move = percentMove(row.price, signal.entryPrice);
    signal.maxMove = Math.max(signal.maxMove ?? 0, move);
    signal.minMove = Math.min(signal.minMove ?? 0, move);
    const elapsed = (now - signal.createdAt) / 60000;
    for (const minute of [15, 30, 60]) {
      if (elapsed >= minute && signal.checkpoints[String(minute)] === null) {
        signal.checkpoints[String(minute)] = { at: now, price: row.price, changePct: move };
      }
    }
    if (!signal.firstHit && move >= WIN_TARGET) signal.firstHit = { outcome: 'WIN', at: now, move };
    if (!signal.firstHit && move <= LOSS_LIMIT) signal.firstHit = { outcome: 'LOSS', at: now, move };
    if (signal.firstHit) {
      signal.outcome = signal.firstHit.outcome;
      signal.outcomeAt = signal.firstHit.at;
    } else if (elapsed >= EVALUATION_MINUTES && signal.outcome === 'PENDING') {
      signal.outcome = 'EXPIRED';
      signal.outcomeAt = now;
    }
    if (elapsed >= EVALUATION_MINUTES) signal.monitoringComplete = true;
    signal.lastObservedAt = now;
    await writeSignal(signal);
  }
  for (const row of rows.filter(item => item.pump)) {
    const recent = signals
      .filter(item => item.symbol === row.symbol)
      .sort((a, b) => b.createdAt - a.createdAt)[0];
    if (recent && now - recent.createdAt < EVALUATION_MINUTES * 60000) continue;
    const signal = {
      id: row.symbol + '_' + now,
      symbol: row.symbol,
      createdAt: now,
      entryPrice: row.price,
      change1h: row.change1h,
      change24h: row.change24h,
      volumeSpike: row.volumeSpike,
      volume1h: row.volume1h,
      radarScore: row.score,
      confidenceScore: row.confidence,
      breakout: row.breakout,
      outcome: 'PENDING',
      outcomeAt: null,
      monitoringComplete: false,
      maxMove: 0,
      minMove: 0,
      firstHit: null,
      lastObservedAt: now,
      checkpoints: { '15': null, '30': null, '60': null }
    };
    await writeSignal(signal);
    signals.push(signal);
  }
  renderPerformance();
}
function renderPerformance() {
  readSignals().then(signals => {
    const wins = signals.filter(s => s.outcome === 'WIN').length;
    const losses = signals.filter(s => s.outcome === 'LOSS').length;
    const pending = signals.filter(s => s.outcome === 'PENDING').length;
    const expired = signals.filter(s => s.outcome === 'EXPIRED').length;
    const decided = wins + losses;
    const rate = decided ? (wins / decided * 100).toFixed(1) + '%' : '—';
    $('historyTotal').textContent = signals.length;
    $('historyRate').textContent = rate;
    $('historyWins').textContent = wins;
    $('historyLosses').textContent = losses;
    $('historyPending').textContent = pending;
    $('historySample').textContent = 'Mẫu đã kết luận: ' + decided + ' · Chưa chạm ngưỡng: ' + expired;
    const recent = [...signals].sort((a,b)=>b.createdAt-a.createdAt).slice(0,25);
    $('historyRows').innerHTML = recent.length ? recent.map(s => {
      const outcome = s.outcome === 'WIN' ? '<span class="outcome win">THÀNH CÔNG</span>' :
        s.outcome === 'LOSS' ? '<span class="outcome loss">THẤT BẠI</span>' :
        s.outcome === 'EXPIRED' ? '<span class="outcome expired">HẾT 60 PHÚT</span>' :
        '<span class="outcome pending">ĐANG THEO DÕI</span>';
      const dt = new Date(s.createdAt).toLocaleString('vi-VN', { day:'2-digit', month:'2-digit', hour:'2-digit', minute:'2-digit' });
      return '<tr><td>' + s.symbol.replace('USDT','') + '</td><td>' + dt + '</td><td>' + formatPrice(s.entryPrice) + '</td><td>' + s.radarScore + '</td><td>' + s.confidenceScore + '</td><td>' + (s.maxMove ?? 0).toFixed(2) + '% / ' + (s.minMove ?? 0).toFixed(2) + '%</td><td>' + outcome + '</td></tr>';
    }).join('') : '<tr><td colspan="7" class="history-empty">Chưa có tín hiệu PUMP được lưu. Lịch sử bắt đầu từ lần quét sau khi cập nhật.</td></tr>';
  }).catch(error => { $('historyRows').innerHTML = '<tr><td colspan="7">Không đọc được cơ sở dữ liệu: ' + error.message + '</td></tr>'; });
}
function exportSignalHistory() {
  readSignals().then(signals => {
    const columns = ['symbol','createdAt','entryPrice','change1h','volumeSpike','radarScore','confidenceScore','outcome','maxMove','minMove','15m','30m','60m'];
    const rows = signals.map(s => [s.symbol,new Date(s.createdAt).toISOString(),s.entryPrice,s.change1h,s.volumeSpike,s.radarScore,s.confidenceScore,s.outcome,s.maxMove,s.minMove,s.checkpoints['15']?.changePct ?? '',s.checkpoints['30']?.changePct ?? '',s.checkpoints['60']?.changePct ?? '']);
    const csv = [columns, ...rows].map(row => row.map(value => '"' + String(value ?? '').replace(/"/g,'""') + '"').join(',')).join('\n');
    const url = URL.createObjectURL(new Blob(['\uFEFF' + csv], {type:'text/csv;charset=utf-8'}));
    const link = document.createElement('a'); link.href = url; link.download = 'RADAR_PUMP_HISTORY.csv'; link.click(); URL.revokeObjectURL(url);
  });
}


async function get(path) {
  let lastError;
  for (const base of API) {
    try {
      const response = await fetch(base + path, { cache: 'no-store' });
      if (!response.ok) throw new Error(`Binance HTTP ${response.status}`);
      return await response.json();
    } catch (error) { lastError = error; }
  }
  throw lastError || new Error('Binance không phản hồi');
}
async function pool(items, limit, workerFn) {
  const output = new Array(items.length); let next = 0;
  async function worker() {
    while (true) {
      const index = next++;
      if (index >= items.length) return;
      try { output[index] = await workerFn(items[index]); } catch (_) { output[index] = null; }
    }
  }
  await Promise.all(Array.from({ length: limit }, worker)); return output;
}
function radarScore(change1h, volumeSpike, breakout, pump) {
  const momentum = Math.min(Math.max(change1h, 0) / 10, 1) * 35;
  const volume = Math.min(Math.max(volumeSpike, 0) / 4, 1) * 30;
  return Math.trunc(Math.min(100, Math.max(0, momentum + volume + (breakout ? 20 : 0) + (pump ? 15 : 0))));
}
function confidenceScore(change1h, volumeSpike, breakout, change24h, volume1h) {
  const momentum = Math.min(Math.max(change1h, 0) / 8, 1) * 30;
  const volume = Math.min(Math.max(volumeSpike, 0) / 3, 1) * 30;
  const trend = Math.min(Math.max(change24h, 0) / 20, 1) * 10;
  const liquidity = Math.min(Math.max(volume1h, 0) / 500000, 1) * 10;
  return Math.trunc(Math.min(100, Math.max(0, momentum + volume + (breakout ? 20 : 0) + trend + liquidity)));
}
function strengthLabel(score) {
  if (score >= 80) return 'RẤT MẠNH';
  if (score >= 65) return 'MẠNH';
  if (score >= 50) return 'TRUNG BÌNH';
  return 'YẾU';
}
function passesFilters(coin) {
  const strength = $('strengthFilter')?.value || 'ALL';
  const confidence = $('confidenceFilter')?.value || 'ALL';
  return (strength === 'ALL' || strengthLabel(coin.score) === strength) &&
    (confidence === 'ALL' || coin.confidence >= Number(confidence));
}
function renderFilteredLists() {
  const rows = latestAnalysed.filter(passesFilters);
  renderList('top', rows.slice(0, 20));
  renderList('early', rows.filter(coin => coin.early).slice(0, 10), true);
  $('filterCount').textContent = `Đang hiển thị ${rows.length}/${latestAnalysed.length} coin sau lọc`;
}
async function analyse(symbol, change24h, inTop100) {
  const candles = await get(`/api/v3/klines?symbol=${encodeURIComponent(symbol)}&interval=1m&limit=106`);
  if (!Array.isArray(candles) || candles.length < 106) return null;
  const num = (row, index) => { const value = Number(row[index]); return Number.isFinite(value) ? value : null; };
  const open60 = num(candles[candles.length - 61], 1);
  const latest = num(candles[candles.length - 1], 4);
  if (!(open60 > 0) || !(latest > 0)) return null;
  const change1h = (latest / open60 - 1) * 100;
  const recentFive = candles.slice(-5).reduce((sum, row) => sum + (num(row, 7) || 0), 0);
  const priorStart = candles.length - 105;
  const buckets = Array.from({ length: 20 }, (_, bucket) => {
    let sum = 0;
    for (let i = priorStart + bucket * 5; i < priorStart + bucket * 5 + 5; i++) sum += num(candles[i], 7) || 0;
    return sum;
  });
  const averageFive = buckets.reduce((sum, value) => sum + value, 0) / buckets.length;
  const volumeSpike = averageFive > 0 ? recentFive / averageFive : 0;
  const highs = candles.slice(-21, -1).map(row => num(row, 2)).filter(value => value !== null);
  const previousHigh = highs.length ? Math.max(...highs) : 0;
  const breakout = latest > previousHigh && previousHigh > 0;
  const pump = change1h >= 5 && volumeSpike >= 2;
  const early = !inTop100 && change1h >= 2 && volumeSpike >= 2;
  const volume1h = candles.slice(-60).reduce((sum, row) => sum + (num(row, 7) || 0), 0);
  const score = radarScore(change1h, volumeSpike, breakout, pump);
  const confidence = confidenceScore(change1h, volumeSpike, breakout, change24h, volume1h);
  return { symbol, price: latest, change1h, change24h, volume1h, volumeSpike, breakout, pump, early, score, confidence };
}
function formatPrice(value) {
  if (value >= 1000) return value.toLocaleString('en-US', { maximumFractionDigits: 2 });
  if (value >= 1) return value.toLocaleString('en-US', { maximumFractionDigits: 5 });
  return value.toLocaleString('en-US', { maximumSignificantDigits: 7 });
}
function tag(label, cls = '') { return `<span class="tag ${cls}">${label}</span>`; }
function coinCard(coin, index, isEarly = false) {
  const tags = (coin.pump ? tag('PUMP', 'red') : '') + (coin.breakout ? tag('BREAKOUT', 'purple') : '') + (coin.early ? tag('EARLY', 'blue') : '');
  const changeClass = coin.change1h >= 0 ? 'positive' : 'negative';
  return `<article class="coin"><div class="rank">${isEarly ? '⚡' : String(index + 1).padStart(2, '0')}</div>
    <div class="coin-main"><div class="sym">${coin.symbol.replace(/USDT$/, '')}<span class="quote"> / USDT</span>${tags}</div>
    <div class="details">Giá ${formatPrice(coin.price)}</div>
    <div class="details">Vol ${coin.volumeSpike.toFixed(2)}x · Radar ${coin.score}/100 · Tin cậy ${coin.confidence}/100 (${strengthLabel(coin.score)}) · 24H ${coin.change24h >= 0 ? '+' : ''}${coin.change24h.toFixed(1)}%</div></div>
    <div class="change ${changeClass}">${coin.change1h >= 0 ? '+' : ''}${coin.change1h.toFixed(2)}%</div></article>`;
}
function renderList(id, rows, early = false) {
  const element = $(id); element.classList.toggle('empty', rows.length === 0);
  element.innerHTML = rows.length ? rows.map((coin, index) => coinCard(coin, index, early)).join('') : 'Không có tín hiệu phù hợp ở lần quét này.';
}
async function enableNotifications() {
  if (!('Notification' in window)) { $('updated').textContent = 'Trình duyệt này không hỗ trợ thông báo hệ thống.'; return; }
  const permission = await Notification.requestPermission();
  $('notify').textContent = permission === 'granted' ? 'ĐÃ BẬT THÔNG BÁO' : 'BẬT THÔNG BÁO';
  $('updated').textContent = permission === 'granted' ? 'Đã cấp quyền thông báo trên thiết bị.' : 'Bạn chưa cấp quyền thông báo.';
}
function notifyAndroidV2Style(rows) {
  const current = new Set(rows.filter(coin => coin.change1h >= 5).map(coin => coin.symbol));
  const fresh = rows.filter(coin => coin.change1h >= 5 && !alerted.has(coin.symbol));
  if (fresh.length) {
    $('alert').textContent = '⚡ COIN PUMP 1H: ' + fresh.map(coin => `${coin.symbol} +${coin.change1h.toFixed(2)}%/1H`).join(' · ');
    $('alert').classList.remove('hidden');
    if ('Notification' in window && Notification.permission === 'granted') fresh.forEach(coin => {
      const title = coin.early ? 'EARLY PUMP RADAR' : 'COIN PUMP 1H';
      const options = { body: `${coin.symbol} tăng ${coin.change1h.toFixed(2)}%/1H · Volume ${coin.volumeSpike.toFixed(1)}x`, icon: './icons/icon.svg' };
      if ('serviceWorker' in navigator) navigator.serviceWorker.ready.then(reg => reg.showNotification(title, options)).catch(() => {});
      else try { new Notification(title, options); } catch (_) {}
    });
    window.clearTimeout(notifyAndroidV2Style.timer);
    notifyAndroidV2Style.timer = window.setTimeout(() => $('alert').classList.add('hidden'), 9000);
  }
  alerted = current;
}
async function scan() {
  if (scanning) return; scanning = true;
  $('status').textContent = 'ĐANG QUÉT'; $('dot').parentElement.classList.remove('ok');
  try {
    const [info, tickers] = await Promise.all([get('/api/v3/exchangeInfo'), get('/api/v3/ticker/24hr')]);
    const allowed = new Set(info.symbols.filter(s => {
      const spotAllowed = s.isSpotTradingAllowed === undefined ? true : !!s.isSpotTradingAllowed;
      const leveraged = ['UPUSDT', 'DOWNUSDT', 'BULLUSDT', 'BEARUSDT'].some(suffix => (s.symbol || '').endsWith(suffix));
      return s.status === 'TRADING' && s.quoteAsset === 'USDT' && spotAllowed && !leveraged;
    }).map(s => s.symbol));
    const eligible = tickers.map(t => ({ symbol: t.symbol, change24h: Number(t.priceChangePercent) || 0, quoteVolume: Number(t.quoteVolume) || 0 }))
      .filter(t => allowed.has(t.symbol) && t.quoteVolume >= 100000);
    const top100 = [...eligible].sort((a,b) => b.change24h-a.change24h).slice(0,100);
    const highLiquidity = [...eligible].sort((a,b) => b.quoteVolume-a.quoteVolume).slice(0,80);
    const topSet = new Set(top100.map(t => t.symbol));
    const bySymbol = new Map(eligible.map(t => [t.symbol,t]));
    const candidates = [...new Set([...top100.map(t=>t.symbol),...highLiquidity.map(t=>t.symbol)])];
    $('scanned').textContent = candidates.length;
    const analysed = (await pool(candidates, 8, symbol => {
      const ticker = bySymbol.get(symbol); return analyse(symbol, ticker ? ticker.change24h : 0, topSet.has(symbol));
    })).filter(Boolean).sort((a,b)=>b.change1h-a.change1h);
    latestAnalysed = analysed; $('pumps').textContent = analysed.filter(c=>c.pump).length;
    renderFilteredLists(); notifyAndroidV2Style(analysed);
    await updateSignalHistory(analysed);
    $('status').textContent = 'BINANCE LIVE'; $('dot').parentElement.classList.add('ok');
    $('updated').textContent = 'Cập nhật ' + new Date().toLocaleTimeString('vi-VN') + ' · tự quét sau 60 giây';
  } catch (error) {
    $('status').textContent = 'LỖI KẾT NỐI';
    $('updated').textContent = 'Không lấy được dữ liệu: ' + error.message + ' · Nhấn QUÉT NGAY để thử lại';
    $('dot').parentElement.classList.remove('ok');
  } finally { scanning = false; }
}
$('refresh').addEventListener('click', scan);
$('strengthFilter').addEventListener('change', renderFilteredLists);
$('confidenceFilter').addEventListener('change', renderFilteredLists);
$('notify').addEventListener('click', enableNotifications);
scan();
window.setInterval(() => { if (document.visibilityState === 'visible') scan(); }, 60000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') scan(); });
$('exportHistory').addEventListener('click', exportSignalHistory);
renderPerformance();
