const $ = id => document.getElementById(id);
const DAY = 86400000;
let assets = [], selected = [], points = [], series = [], rules = [], settings = {}, request = 0;
const chart = echarts.init($('chart'), 'dark');
const iso = t => new Date(t).toISOString().slice(0, 10);
const fmt = v => v.toLocaleString('ru-RU', { maximumFractionDigits: Math.abs(v) < 10 ? 5 : 2 });
const el = (tag, text, parent) => { const e = document.createElement(tag); e.textContent = text; parent.append(e); return e; };

function movingAverage(values, n, type) {
  let ema;
  return values.map((_, i) => {
    if (i < n - 1) return null;
    const sma = () => values.slice(i - n + 1, i + 1).reduce((s, v) => s + v, 0) / n;
    if (type === 'SMA') return sma();
    ema = ema === undefined ? sma() : ema + (values[i] - ema) * 2 / (n + 1);
    return ema;
  });
}

// Carry the last close forward so assets with different calendars can be aligned
function align(lists) {
  const times = [...new Set(lists.flatMap(l => l.map(c => c.timestamp)))].sort((a, b) => a - b);
  const cols = lists.map(list => {
    let i = 0, last = null;
    return times.map(t => { while (i < list.length && list[i].timestamp <= t) last = list[i++].close; return last; });
  });
  const start = times.findIndex((_, i) => cols.every(c => c[i] != null));
  if (start < 0) return { times: [], cols: cols.map(() => []) };
  return { times: times.slice(start), cols: cols.map(c => c.slice(start)) };
}

async function draw() {
  const id = ++request, mode = $('mode').value;
  points = []; series = []; $('card').hidden = true;
  const need = mode === 'price' ? 1 : 2;
  if (selected.length < need) { chart.clear(); $('status').textContent = `Отметьте активы: минимум ${need}`; return; }
  const ids = mode === 'price' ? selected.slice(-1) : mode === 'ratio' ? selected.slice(0, 2) : selected;
  const from = Date.parse($('from').value), to = Math.min(Date.parse($('to').value) + DAY - 1, Date.now());
  if (!(from < to)) { $('status').textContent = 'Проверьте даты'; return; }
  $('status').textContent = 'Загрузка…';
  try {
    const lists = await Promise.all(ids.map(a => window.api.invoke('history', a, '1d', from, to)));
    if (id !== request) return;
    const names = ids.map(i => assets.find(a => a.id === i).name);
    let times, out, candles = null;
    if (mode === 'price') {
      times = lists[0].map(c => c.timestamp);
      out = [{ name: names[0], values: lists[0].map(c => c.close) }];
      if ($('type').value === 'candlestick') candles = lists[0].map(c => [c.open, c.close, c.low, c.high]);
    } else {
      const a = align(lists);
      times = a.times;
      out = mode === 'compare'
        ? a.cols.map((c, i) => ({ name: names[i], values: c.map(v => (v / c[0] - 1) * 100) }))
        : [{ name: `${names[0]} / ${names[1]}`, values: a.cols[0].map((v, i) => v / a.cols[1][i]) }];
    }
    if (!times.length) throw new Error('нет данных за период');
    series = out.map(s => ({ ...s, times }));
    const lines = out.map((s, i) => ({ name: s.name, showSymbol: false, type: candles && !i ? 'candlestick' : 'line', data: candles && !i ? candles : s.values }));
    const n = +$('period').value, type = $('ma').value;
    if (type && n > 1) for (const s of out) lines.push({ name: `${type}${n} ${s.name}`, type: 'line', showSymbol: false, data: movingAverage(s.values, n, type) });
    chart.setOption({
      backgroundColor: 'transparent',
      textStyle: { fontSize: 15 },
      tooltip: { trigger: 'axis', axisPointer: { type: 'cross' } },
      legend: { textStyle: { fontSize: 15 } },
      grid: { left: 20, right: 30, bottom: 70, containLabel: true },
      xAxis: { type: 'category', data: times.map(iso), axisLabel: { fontSize: 14 } },
      yAxis: { scale: true, axisLabel: { fontSize: 14, formatter: mode === 'compare' ? '{value}%' : '{value}' } },
      dataZoom: [{ type: 'inside' }, { type: 'slider' }],
      series: lines
    }, true);
    $('status').textContent = 'Два клика по графику измеряют отрезок.';
  } catch (e) {
    if (id !== request) return;
    chart.clear(); $('status').textContent = `Не удалось загрузить: ${e.message}`;
  }
}

function measure(i, j) {
  const card = $('card'), percent = $('mode').value === 'compare';
  card.replaceChildren(); card.hidden = false;
  for (const s of series) {
    // In compare mode convert percent back to a growth index
    const v = s.values.slice(i, j + 1).map(x => percent ? 100 + x : x);
    let peak = v[0], drawdown = 0;
    for (const x of v) { peak = Math.max(peak, x); drawdown = Math.min(drawdown, x / peak - 1); }
    const r = v.slice(1).map((x, k) => Math.log(x / v[k]));
    const mean = r.reduce((a, b) => a + b, 0) / (r.length || 1);
    const sd = Math.sqrt(r.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(r.length - 1, 1));
    el('b', s.name, card);
    for (const row of [
      `${iso(s.times[i])} — ${iso(s.times[j])}`,
      `Изменение: ${fmt(v.at(-1) - v[0])}${percent ? ' п.п.' : ''} (${fmt((v.at(-1) / v[0] - 1) * 100)}%)`,
      `Максимум: ${fmt(Math.max(...v) - (percent ? 100 : 0))}`,
      `Минимум: ${fmt(Math.min(...v) - (percent ? 100 : 0))}`,
      `Макс. просадка: ${fmt(drawdown * 100)}%`,
      `Волатильность за период: ${fmt(sd * Math.sqrt(r.length) * 100)}%`
    ]) el('div', row, card);
  }
  el('button', 'Закрыть', card).onclick = () => { card.hidden = true; };
}

chart.getZr().on('click', e => {
  const p = [e.offsetX, e.offsetY];
  if (!series.length || !chart.containPixel('grid', p)) return;
  const i = Math.round(chart.convertFromPixel({ gridIndex: 0 }, p)[0]);
  points.push(Math.max(0, Math.min(i, series[0].times.length - 1)));
  if (points.length === 1) $('status').textContent = 'Начало отмечено, кликните конец отрезка.';
  else { measure(...points.sort((a, b) => a - b)); points = []; }
});

function renderRules() {
  $('alerts').replaceChildren();
  for (const r of rules) {
    const row = el('div', '', $('alerts'));
    row.className = r.active ? 'rule' : 'rule off';
    el('span', `${assets.find(a => a.id === r.asset)?.name} ${r.op} ${r.value}`, row);
    el('button', '✕', row).onclick = async () => {
      rules = (await window.api.invoke('load', 'alerts')).filter(x => x.id !== r.id);
      await window.api.invoke('save', 'alerts', rules); renderRules();
    };
  }
}

function beep() {
  const ctx = new AudioContext(), osc = ctx.createOscillator();
  osc.frequency.value = 880; osc.connect(ctx.destination);
  osc.start(); osc.stop(ctx.currentTime + 0.6); osc.onended = () => ctx.close();
}

function preset(key) {
  const now = new Date(), from = new Date(now);
  const days = { '7Д': 7, '1М': 30, '3М': 91, '1Г': 365, '3Г': 1095 };
  $('to').value = iso(now);
  $('from').value = days[key] ? iso(now - days[key] * DAY) : key === 'YTD' ? `${now.getFullYear()}-01-01` : '2017-08-17';
  for (const b of $('presets').children) b.className = b.textContent === key ? 'on' : '';
  draw();
}

(async () => {
  assets = await window.api.invoke('assets');
  rules = await window.api.invoke('load', 'alerts');
  settings = await window.api.invoke('load', 'settings');
  selected = (settings.selected || [assets[0].id]).filter(i => assets.some(a => a.id === i));
  for (const a of assets) {
    const label = el('label', '', $('assets')), box = el('input', '', label);
    label.style.display = 'block';
    box.type = 'checkbox'; box.checked = selected.includes(a.id);
    label.append(` ${a.name} (${a.currency})`);
    box.onchange = () => {
      selected = box.checked ? [...selected, a.id] : selected.filter(x => x !== a.id);
      if (selected.length > 5) { selected.pop(); box.checked = false; }
      window.api.invoke('save', 'settings', Object.assign(settings, { selected }));
      draw();
    };
    el('option', a.name, $('aAsset')).value = a.id;
  }
  for (const k of ['7Д', '1М', '3М', 'YTD', '1Г', '3Г', 'Всё время']) el('button', k, $('presets')).onclick = () => preset(k);
  for (const k of ['popup', 'autostart']) {
    $(k).checked = !!settings[k];
    $(k).onchange = () => window.api.invoke('save', 'settings', Object.assign(settings, { [k]: $(k).checked }));
  }
  for (const k of ['mode', 'from', 'to', 'type', 'ma', 'period']) $(k).onchange = draw;
  $('alertForm').onsubmit = async e => {
    e.preventDefault();
    rules = await window.api.invoke('load', 'alerts');
    rules.push({ id: crypto.randomUUID(), asset: $('aAsset').value, op: $('aOp').value, value: +$('aValue').value, repeat: $('aRepeat').checked, active: true });
    await window.api.invoke('save', 'alerts', rules); renderRules(); e.target.reset();
  };
  window.api.onAlert(async ({ text, mp3 }) => {
    $('status').textContent = `Сработал алерт: ${text}`;
    if (mp3) new Audio(mp3).play().catch(beep); else beep();
    setTimeout(async () => { rules = await window.api.invoke('load', 'alerts'); renderRules(); }, 500);
  });
  window.addEventListener('resize', () => chart.resize());
  renderRules();
  preset('1Г');
})();
