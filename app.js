// iOS PWA port of TOP20 COIN PUMP 1H Android V2 with V2.1 signal filters.
const $ = id => document.getElementById(id);
const API = ['https://api.binance.com', 'https://api1.binance.com', 'https://api2.binance.com'];
let scanning = false;
let alerted = new Set();
let latestAnalysed = [];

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
