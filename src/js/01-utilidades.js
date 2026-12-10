// ================= utilidades =================
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const brl = n => (+n || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const brlk = n => {
  n = +n || 0;
  return Math.abs(n) >= 1e6 ? 'R$ ' + num(n / 1e6, 2) + ' mi' : Math.abs(n) >= 1e4 ? 'R$ ' + num(n / 1e3, 0) + ' mil' : brl(n);
};
const num = (n, d = 0) => (+n || 0).toLocaleString('pt-BR', { maximumFractionDigits: d, minimumFractionDigits: d });
const pad = (n, l = 2) => String(n).padStart(l, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const today = () => ymd(new Date());
const pd = s => {
  if (!s) return null;
  const [y, m, d] = String(s).slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d || 1);
};
const addD = (s, n) => {
  const d = pd(s) || new Date();
  d.setDate(d.getDate() + n);
  return ymd(d);
};
// soma meses sem pular mês: 31/01 + 1 mês = 28/02 (ou 29/02), nunca 03/03
const addM = (s, n) => {
  const d = pd(s) || new Date(),
    dia = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + n);
  d.setDate(Math.min(dia, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
  return ymd(d);
};
const diff = s => (s ? Math.round((pd(s) - pd(today())) / 864e5) : null);
const fd = s => (s ? esc(String(s).slice(0, 10).split('-').reverse().join('/')) : '—');
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const clone = o => JSON.parse(JSON.stringify(o || {}));
const sum = (a, f) => a.reduce((s, x) => s + (+f(x) || 0), 0);
const by =
  (f, d = 1) =>
  (a, b) => {
    const x = f(a),
      y = f(b);
    return (x > y ? 1 : x < y ? -1 : 0) * d;
  };
const pct = (a, b) => (b ? (a / b) * 100 : 0);
const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
const pill = (t, l = '') => `<span class="pill ${l}">${esc(t)}</span>`;
const dot = l => `<span class="dot ${l}"></span>`;
const lvl = (d, lim) => (d == null ? 'n' : d < 0 ? 'r' : d <= lim ? 'y' : 'g');
const dl = d => (d == null ? 'sem data' : d < 0 ? `venceu há ${-d} d` : d === 0 ? 'vence hoje' : `vence em ${d} d`);
const bar = (v, cls = '') => `<div class="bar ${cls}"><i style="width:${clamp(v).toFixed(1)}%"></i></div>`;
const anexo = a =>
  a && a.id ? `<a href="/_blob/${encodeURIComponent(a.id)}" target="_blank" rel="noopener">${esc(a.nome || 'anexo')}</a>` : '';
const LS = {
  get(k, d) {
    try {
      const v = localStorage.getItem(k);
      return v == null ? d : JSON.parse(v);
    } catch (e) {
      return d;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch (e) {}
  }
};
function toast(m) {
  const t = $('#toast');
  t.textContent = m;
  t.classList.add('on');
  clearTimeout(toast.h);
  toast.h = setTimeout(() => t.classList.remove('on'), 2600);
}
function lib(url) {
  return new Promise((ok, no) => {
    if (lib[url]) return ok();
    const s = document.createElement('script');
    s.src = url;
    s.onload = () => {
      lib[url] = 1;
      ok();
    };
    s.onerror = () => no(new Error('Falha ao carregar biblioteca'));
    document.head.appendChild(s);
  });
}
const XLSX_URL = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
const QR_URL = 'https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js';
