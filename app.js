'use strict';

// --- Elements ---
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

const els = {
  title: $('#titleInput'),
  maxPoints: $('#maxPointsInput'),
  halfToggle: $('#halfPointsToggle'),
  compareToggle: $('#compareToggle'),
  classAName: $('#classAName'),
  classBName: $('#classBName'),
  table: $('#tableContainer'),
  canvas: $('#chartCanvas'),
  legend: $('#legend'),
  stats: $('#stats'),
  reset: $('#resetBtn'),
  export: $('#exportBtn'),
  share: $('#shareBtn'),
  quickEntry: $('#quickEntry'),
  quickCommit: $('#quickCommit'),
  quickUndo: $('#quickUndo'),
  quickClear: $('#quickClear'),
  preList: $('#preList'),
  selectA: $('#selectA'),
  selectB: $('#selectB'),
  classSelector: $('#classSelector'),
  nameABox: $('#nameABox'),
  nameBBox: $('#nameBBox'),
};

// --- State ---
const STORAGE_KEY = 'results_state_v2';

const defaultState = () => ({
  title: '',
  maxPoints: 20,
  halfPoints: false,
  compare: false,
  activeClass: 'A',
  classAName: 'Classe A',
  classBName: 'Classe B',
  countsA: [],
  countsB: [],
});

let state = loadState();

function loadState() {
  try {
    const fromHash = readSharedStateFromHash();
    const s = fromHash ?? JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null') ?? defaultState();
    // sanitize
    if (typeof s.maxPoints !== 'number' || s.maxPoints < 1) s.maxPoints = 20;
    s.halfPoints = !!s.halfPoints;
    s.compare = !!s.compare;
    s.activeClass = s.activeClass === 'B' ? 'B' : 'A';
    s.classAName = s.classAName || 'Classe A';
    s.classBName = s.classBName || 'Classe B';
    if (!Array.isArray(s.countsA)) s.countsA = [];
    if (!Array.isArray(s.countsB)) s.countsB = [];
    if (fromHash) localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
    return s;
  } catch (e) {
    console.warn('Failed to load state', e);
    return defaultState();
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  realtimeSchedulePush();
}

// --- Helpers ---
function step() { return state.halfPoints ? 0.5 : 1; }
function stepsCount() { return Math.floor(state.maxPoints / step() + 0.00001) + 1; }
function scoreAt(index) { return +(index * step()).toFixed(2); }
function formatScore(v) { return Number.isInteger(v) ? `${v}` : v.toString().replace('.', ','); }
function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }

function ensureCounts() {
  const n = stepsCount();
  const zeroes = (len) => Array.from({ length: len }, () => 0);
  if (state.countsA.length !== n) state.countsA = zeroes(n);
  if (state.countsB.length !== n) state.countsB = zeroes(n);
}

function confirmReset(message) {
  return window.confirm(message + '\nCette action réinitialise tous les compteurs.');
}

// --- Partage par lien (GitHub Pages, etc.) ---
function utf8ToB64Url(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}
function b64UrlToUtf8(b64) {
  b64 = b64.replace(/-/g, '+').replace(/_/g, '/');
  while (b64.length % 4) b64 += '=';
  const bin = atob(b64);
  const bytes = new Uint8Array([...bin].map((c) => c.charCodeAt(0)));
  return new TextDecoder().decode(bytes);
}
function readSharedStateFromHash() {
  try {
    const h = (location.hash || '').replace(/^#/, '');
    if (!h) return null;
    const params = new URLSearchParams(h);
    const s = params.get('s');
    if (!s) return null;
    const json = b64UrlToUtf8(s);
    const obj = JSON.parse(json);
    return obj && typeof obj === 'object' ? obj : null;
  } catch (e) { return null; }
}
function makeShareLinkForAddingB() {
  const payload = {
    title: state.title,
    maxPoints: state.maxPoints,
    halfPoints: state.halfPoints,
    compare: true,
    activeClass: 'B',
    classAName: state.classAName || 'Classe A',
    classBName: state.classBName || 'Classe B',
    countsA: state.countsA,
    countsB: state.countsB,
  };
  const json = JSON.stringify(payload);
  const encoded = utf8ToB64Url(json);
  return location.origin + location.pathname + '#s=' + encoded;
}

// --- Realtime (Firestore) ---
const realtime = {
  active: false,
  app: null,
  db: null,
  docRef: null,
  sessionId: null,
  scheduled: null,
  suppress: false,
};

function uidHex(n = 16) {
  const a = new Uint8Array(n);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
}

function getHashParams() {
  const h = (location.hash || '').replace(/^#/, '');
  return new URLSearchParams(h);
}

function setHashParams(params) {
  const s = params.toString();
  history.replaceState(null, '', s ? `#${s}` : location.pathname);
}

function realtimeMakePayload() {
  return {
    title: state.title,
    maxPoints: state.maxPoints,
    halfPoints: state.halfPoints,
    compare: true,
    classAName: state.classAName,
    classBName: state.classBName,
    countsA: state.countsA,
    countsB: state.countsB,
    updatedAt: Date.now(),
  };
}

function realtimeApplyPayload(p) {
  if (!p) return;
  realtime.suppress = true;
  try {
    state.title = p.title ?? state.title;
    state.maxPoints = typeof p.maxPoints === 'number' ? p.maxPoints : state.maxPoints;
    state.halfPoints = !!p.halfPoints;
    state.compare = p.compare !== undefined ? !!p.compare : state.compare;
    state.classAName = p.classAName ?? state.classAName;
    state.classBName = p.classBName ?? state.classBName;
    state.countsA = Array.isArray(p.countsA) ? p.countsA : state.countsA;
    state.countsB = Array.isArray(p.countsB) ? p.countsB : state.countsB;
    ensureCounts();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    renderAll();
  } finally {
    realtime.suppress = false;
  }
}

function realtimeSchedulePush() {
  if (!realtime.active || realtime.suppress) return;
  if (realtime.scheduled) clearTimeout(realtime.scheduled);
  realtime.scheduled = setTimeout(() => { realtimePushNow().catch(()=>{}); }, 200);
}

async function realtimePushNow() {
  if (!realtime.active || !realtime.docRef || realtime.suppress) return;
  try {
    await realtime.docRef.set(realtimeMakePayload());
  } catch (e) { console.warn('Realtime push failed', e); }
}

function canUseRealtime() { return !!(window.firebase && window.FIREBASE_CONFIG); }

async function realtimeEnsureSession(sessionId) {
  if (!canUseRealtime()) throw new Error('Firebase non configuré');
  if (!realtime.app) realtime.app = firebase.initializeApp(window.FIREBASE_CONFIG);
  if (!realtime.db) realtime.db = firebase.firestore();
  realtime.sessionId = sessionId || `sess-${uidHex(8)}`;
  realtime.docRef = realtime.db.collection('sessions').doc(realtime.sessionId);
  // subscribe once
  if (!realtime.active) {
    realtime.docRef.onSnapshot((snap) => {
      if (!snap.exists) return;
      const data = snap.data();
      realtimeApplyPayload(data);
    });
  }
  // create if not exists
  const cur = await realtime.docRef.get();
  if (!cur.exists) await realtime.docRef.set(realtimeMakePayload());
  realtime.active = true;
  return realtime.sessionId;
}

async function startOrShareLive(roleForLink = 'B') {
  try {
    const params = getHashParams();
    let sid = params.get('r');
    sid = await realtimeEnsureSession(sid);
    params.set('r', sid);
    params.set('role', roleForLink);
    setHashParams(params);
    const link = location.origin + location.pathname + '#' + params.toString();
    try {
      await navigator.clipboard.writeText(link);
      const prev = els.share.textContent; els.share.textContent = 'Lien live copié !';
      setTimeout(() => { els.share.textContent = prev; }, 1500);
    } catch {
      window.prompt('Copiez le lien ci-dessous :', link);
    }
  } catch (e) {
    alert('Activez le live en configurant Firebase (firebase-config.js).');
    console.warn(e);
  }
}


// --- Saisie rapide: liste pré‑enregistrée ---
let preItems = [];

function parseTokenToValue(tok) {
  const t = (tok || '').trim();
  if (!t) return null;
  const inHalf = !!state.halfPoints;

  if (inHalf) {
    if (t === ',' || t === ',5') return 0.5;
    if (/^\d+,$/.test(t)) return parseInt(t.slice(0, -1), 10) + 0.5;
  }

  if (/^\d+[\.,]\d+$/.test(t)) {
    const v = parseFloat(t.replace(',', '.'));
    if (!Number.isFinite(v)) return null;
    if (!inHalf && Math.round(v) !== v) return null;
    return clamp(v, 0, state.maxPoints);
  }

  if (/^\d+$/.test(t)) {
    return clamp(parseInt(t, 10), 0, state.maxPoints);
  }
  return null;
}

function formatValueForChip(v) {
  return Number.isInteger(v) ? String(v) : String(v).replace('.', ',');
}

function addPreItemsFromTokens(tokens) {
  const arr = Array.isArray(tokens) ? tokens : [tokens];
  for (const tok of arr) {
    const value = parseTokenToValue(tok);
    preItems.push({ raw: String(tok), value });
  }
  renderPreList();
}

function renderPreList() {
  els.preList.innerHTML = '';
  const frag = document.createDocumentFragment();
  preItems.forEach((it, idx) => {
    const chip = document.createElement('span');
    chip.className = 'pre-chip' + (it.value == null ? ' invalid' : '');
    chip.title = it.value == null ? 'Invalide' : 'OK';
    chip.textContent = it.value == null ? it.raw : formatValueForChip(+it.value.toFixed(2));
    const x = document.createElement('button');
    x.className = 'xbtn'; x.type = 'button'; x.textContent = '×';
    x.addEventListener('click', () => { preItems.splice(idx, 1); renderPreList(); });
    chip.appendChild(x);
    frag.appendChild(chip);
  });
  if (!preItems.length) {
    const hint = document.createElement('span');
    hint.className = 'pre-chip';
    hint.style.opacity = '0.6';
    hint.textContent = 'Tapez un nombre puis espace (ex: 14, = 14,5)';
    frag.appendChild(hint);
  }
  els.preList.appendChild(frag);
}

function commitCurrentToken() {
  const s = (els.quickEntry.value || '').trim();
  if (!s) return;
  addPreItemsFromTokens(s);
  els.quickEntry.value = '';
}

function commitPasted(text) {
  if (!text) return;
  const tokens = text.trim().split(/[\s]+/).filter(Boolean);
  if (tokens.length) addPreItemsFromTokens(tokens);
  els.quickEntry.value = '';
}

// --- Rendering: table ---
function renderTable() {
  ensureCounts();
  const compare = state.compare;
  const n = stepsCount();
  const frag = document.createDocumentFragment();
  els.table.innerHTML = '';

  for (let idx = n - 1; idx >= 0; idx--) {
    const row = document.createElement('div');
    row.className = 'score-row';

    const lbl = document.createElement('div');
    lbl.className = 'score-label';
    lbl.textContent = `${formatScore(scoreAt(idx))}`;
    row.appendChild(lbl);

    const ctrls = document.createElement('div');
    ctrls.className = 'score-controls single';
    ctrls.append(
      minusBtn(() => adjust(state.activeClass, idx, -1)),
      countInput(state.activeClass, idx),
      plusBtn(() => adjust(state.activeClass, idx, +1))
    );
    row.appendChild(ctrls);
    frag.appendChild(row);
  }

  els.table.appendChild(frag);
}

function roleTag(which, isB = false) {
  const e = document.createElement('span');
  e.className = 'role-tag' + (isB ? ' b' : '');
  e.textContent = which;
  return e;
}

function minusBtn(onClick) {
  const b = document.createElement('button');
  b.className = 'btn-round danger';
  b.textContent = '−';
  b.addEventListener('click', onClick);
  return b;
}

function plusBtn(onClick) {
  const b = document.createElement('button');
  b.className = 'btn-round';
  b.textContent = '+';
  b.addEventListener('click', onClick);
  return b;
}

function countInput(which, i) {
  const inp = document.createElement('input');
  inp.className = 'count-input';
  inp.type = 'number';
  inp.min = '0';
  inp.step = '1';
  inp.value = which === 'A' ? state.countsA[i] : state.countsB[i];
  inp.addEventListener('change', () => {
    let v = parseInt(inp.value || '0', 10);
    if (!Number.isFinite(v) || v < 0) v = 0;
    setCount(which, i, v);
  });
  return inp;
}

function setCount(which, i, v) {
  ensureCounts();
  if (which === 'A') state.countsA[i] = v; else state.countsB[i] = v;
  saveState();
  renderStats();
  renderCanvas();
}

function adjust(which, i, delta) {
  ensureCounts();
  const arr = which === 'A' ? state.countsA : state.countsB;
  arr[i] = Math.max(0, (arr[i] || 0) + delta);
  // reflect in the input
  // rows are reversed; find row by nth-child from top
  const n = stepsCount();
  const sel = `.score-row:nth-child(${(n - i)}) .score-controls.single`;
  const rowCtrls = els.table.querySelector(sel);
  if (rowCtrls) {
    const inputs = rowCtrls.querySelectorAll('input.count-input');
    if (inputs[0]) inputs[0].value = arr[i];
  }
  saveState();
  renderStats();
  renderCanvas();
}

// --- Stats & math ---
function totalStudents(arr) { return arr.reduce((a, b) => a + b, 0); }
function meanFromCounts(arr) {
  const n = totalStudents(arr);
  if (!n) return 0;
  let sum = 0;
  for (let i = 0; i < arr.length; i++) sum += scoreAt(i) * arr[i];
  return sum / n;
}

function medianFromCounts(arr) {
  const n = totalStudents(arr);
  if (!n) return 0;
  const positions = arr.reduce((acc, c, i) => {
    if (c > 0) acc.push([i, c]);
    return acc;
  }, []);
  if (!positions.length) return 0;

  if (n % 2 === 1) {
    const mid = Math.floor(n / 2);
    let cum = 0;
    for (const [i, c] of positions) {
      if (cum + c > mid) return scoreAt(i);
      cum += c;
    }
    return scoreAt(positions[positions.length - 1][0]);
  } else {
    const mid1 = n / 2 - 1;
    const mid2 = n / 2;
    let cum = 0, v1 = null, v2 = null;
    for (const [i, c] of positions) {
      const next = cum + c;
      if (v1 === null && next > mid1) v1 = scoreAt(i);
      if (v2 === null && next > mid2) { v2 = scoreAt(i); break; }
      cum = next;
    }
    return ((v1 ?? 0) + (v2 ?? 0)) / 2;
  }
}

function minMaxFromCounts(arr) {
  let min = null, max = null;
  for (let i = 0; i < arr.length; i++) {
    if (arr[i] > 0) { min = scoreAt(i); break; }
  }
  for (let i = arr.length - 1; i >= 0; i--) {
    if (arr[i] > 0) { max = scoreAt(i); break; }
  }
  return { min, max };
}

// --- Rendering: stats ---
function renderStats() {
  const nA = totalStudents(state.countsA);
  const meanA = meanFromCounts(state.countsA);
  const medA = medianFromCounts(state.countsA);
  const mmA = minMaxFromCounts(state.countsA);

  let html = `
    <div class="card">
      <h3>${escapeHtml(state.classAName || 'Classe A')}</h3>
      <div>Élèves: <b>${nA}</b></div>
      <div>Moyenne: <b>${formatScore(round1(meanA))} / ${state.maxPoints}</b> (${round1(meanA / state.maxPoints * 100)}%)</div>
      <div>Médiane: <b>${formatScore(round1(medA))} / ${state.maxPoints}</b></div>
      <div>Min/Max: <b>${mmA.min ?? '—'} / ${mmA.max ?? '—'}</b></div>
    </div>
  `;

  if (state.compare) {
    const nB = totalStudents(state.countsB);
    const meanB = meanFromCounts(state.countsB);
    const medB = medianFromCounts(state.countsB);
    const mmB = minMaxFromCounts(state.countsB);
    html += `
      <div class="card">
        <h3>${escapeHtml(state.classBName || 'Classe B')}</h3>
        <div>Élèves: <b>${nB}</b></div>
        <div>Moyenne: <b>${formatScore(round1(meanB))} / ${state.maxPoints}</b> (${round1(meanB / state.maxPoints * 100)}%)</div>
        <div>Médiane: <b>${formatScore(round1(medB))} / ${state.maxPoints}</b></div>
        <div>Min/Max: <b>${mmB.min ?? '—'} / ${mmB.max ?? '—'}</b></div>
      </div>
    `;
  } else {
    // Fill grid second column nicely
    html += '<div class="card" style="opacity:0.5"><h3>—</h3><div>Aucune comparaison</div></div>';
  }

  els.stats.innerHTML = html;
}

function round1(v) { return Math.round(v * 10) / 10; }
function escapeHtml(s) { return (s || '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','\'':'&#39;'}[c])); }

// --- Rendering: legend ---
function renderLegend() {
  const aName = escapeHtml(state.classAName || 'Classe A');
  const bName = escapeHtml(state.classBName || 'Classe B');
  const items = [
    `<span class="item"><span class="swatch" style="background: var(--accentA)"></span>${aName}</span>`,
  ];
  if (state.compare) items.push(`<span class="item"><span class="swatch" style="background: var(--accentB)"></span>${bName}</span>`);
  els.legend.innerHTML = items.join('');
}

// --- Rendering: canvas chart ---
function renderCanvas() {
  ensureCounts();
  const canvas = els.canvas;
  const ctx = canvas.getContext('2d');

  // High-DPI scaling
  const dpr = window.devicePixelRatio || 1;
  const styleWidth = canvas.clientWidth;
  const styleHeight = canvas.clientHeight;
  if (canvas.width !== Math.floor(styleWidth * dpr) || canvas.height !== Math.floor(styleHeight * dpr)) {
    canvas.width = Math.floor(styleWidth * dpr);
    canvas.height = Math.floor(styleHeight * dpr);
  }

  const W = canvas.width;
  const H = canvas.height;
  const padL = 70 * dpr;
  const padR = 24 * dpr;
  const padT = 70 * dpr;
  const padB = 70 * dpr;

  ctx.clearRect(0, 0, W, H);

  // Background
  ctx.fillStyle = '#071327';
  ctx.fillRect(0, 0, W, H);

  // Title
  ctx.fillStyle = '#f1f5f9';
  ctx.font = `${16 * dpr}px system-ui, -apple-system, Segoe UI, Roboto`;
  const title = state.title?.trim() ? state.title.trim() : 'Résultats d\'évaluation';
  ctx.fillText(title, padL, padT - 30 * dpr);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = `${13 * dpr}px system-ui, -apple-system, Segoe UI, Roboto`;
  const subtitle = `Max: ${state.maxPoints} • ${state.halfPoints ? 'Demi-points' : 'Points entiers'}`;
  ctx.fillText(subtitle, padL, padT - 12 * dpr);

  const n = stepsCount();
  const availW = W - padL - padR;
  const availH = H - padT - padB;
  const groupW = availW / n;
  const single = !state.compare;
  const barGap = Math.max(2 * dpr, Math.min(6 * dpr, groupW * 0.08));
  const barW = single ? Math.max(6 * dpr, groupW * 0.6) : Math.max(4 * dpr, (groupW - barGap) / 2);

  // Y scale based on max count
  const maxA = Math.max(...state.countsA, 0);
  const maxB = Math.max(...state.countsB, 0);
  const maxY = Math.max(maxA, single ? 0 : maxB, 1);

  // Axes
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1 * dpr;
  // y axis
  ctx.beginPath();
  ctx.moveTo(padL, padT - 6 * dpr);
  ctx.lineTo(padL, H - padB);
  ctx.stroke();
  // x axis
  ctx.beginPath();
  ctx.moveTo(padL, H - padB);
  ctx.lineTo(W - padR + 6 * dpr, H - padB);
  ctx.stroke();

  // Y ticks (0..maxY)
  ctx.fillStyle = '#cbd5e1';
  ctx.font = `${12 * dpr}px system-ui, -apple-system`;
  const ticks = Math.min(6, maxY);
  for (let t = 0; t <= ticks; t++) {
    const v = Math.round(maxY * (t / ticks));
    const y = H - padB - (v / maxY) * availH;
    ctx.strokeStyle = 'rgba(148,163,184,0.18)';
    ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(W - padR, y); ctx.stroke();
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(String(v), padL - 24 * dpr, y + 4 * dpr);
  }

  // Bars
  for (let i = 0; i < n; i++) {
    const xc = padL + i * groupW + groupW / 2;
    const xA = single ? xc - barW / 2 : xc - barGap / 2 - barW;
    const xB = single ? null : xc + barGap / 2;

    const hA = (state.countsA[i] / maxY) * availH;
    const yA = H - padB - hA;
    ctx.fillStyle = 'rgba(96,165,250,0.95)';
    ctx.fillRect(xA, yA, barW, hA);

    if (!single) {
      const hB = (state.countsB[i] / maxY) * availH;
      const yB = H - padB - hB;
      ctx.fillStyle = 'rgba(249,115,22,0.95)';
      ctx.fillRect(xB, yB, barW, hB);
    }

    // Count labels (if tall enough)
    ctx.fillStyle = '#f8fafc';
    ctx.font = `${11 * dpr}px system-ui`;
    if (hA > 16 * dpr && state.countsA[i] > 0) {
      ctx.fillText(String(state.countsA[i]), xA + barW / 2 - 4 * dpr, yA + 12 * dpr);
    }
    if (!single) {
      const hB = (state.countsB[i] / maxY) * availH;
      const yB = H - padB - hB;
      if (hB > 16 * dpr && state.countsB[i] > 0) {
        ctx.fillText(String(state.countsB[i]), xB + barW / 2 - 4 * dpr, yB + 12 * dpr);
      }
    }

    // x labels: show every full point to avoid clutter
    const score = scoreAt(i);
    const showLabel = Number.isInteger(score) || (!state.halfPoints && i % 2 === 0);
    if (showLabel) {
      ctx.fillStyle = '#e2e8f0';
      ctx.font = `${11 * dpr}px system-ui`;
      const label = formatScore(score);
      const tw = ctx.measureText(label).width;
      ctx.fillText(label, xc - tw / 2, H - padB + 16 * dpr);
    }
  }

  // Average lines
  drawAverageLine(ctx, dpr, padL, padR, padT, padB, availW, availH, '#60a5fa', meanFromCounts(state.countsA));
  if (!single) drawAverageLine(ctx, dpr, padL, padR, padT, padB, availW, availH, '#f97316', meanFromCounts(state.countsB));

  // X axis title
  ctx.fillStyle = '#e2e8f0';
  ctx.font = `${12 * dpr}px system-ui`;
  ctx.fillText('Points', W - padR - 48 * dpr, H - 24 * dpr);
}

function drawAverageLine(ctx, dpr, padL, padR, padT, padB, availW, availH, color, avg) {
  const n = stepsCount();
  const x = padL + (avg / (state.maxPoints)) * (availW);
  const H = ctx.canvas.height;
  ctx.strokeStyle = color;
  ctx.setLineDash([4 * dpr, 4 * dpr]);
  ctx.beginPath();
  ctx.moveTo(x, H - padB);
  ctx.lineTo(x, padT);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = color;
  ctx.font = `${11 * dpr}px system-ui`;
  const label = `Moy: ${formatScore(round1(avg))}`;
  ctx.fillText(label, x + 6 * dpr, padT + 12 * dpr);
}

// --- Export ---
function exportImage() {
  // Compose a white-background image that includes the chart and some metadata
  const src = els.canvas;
  const scale = 1; // can increase for higher DPI
  const w = Math.floor(src.width * scale / (window.devicePixelRatio || 1));
  const h = Math.floor(src.height * scale / (window.devicePixelRatio || 1));
  const pad = 40;
  const metaH = 90;
  const legendH = 30;
  const outW = w + pad * 2;
  const outH = metaH + h + legendH + pad * 2;

  const cvs = document.createElement('canvas');
  cvs.width = outW;
  cvs.height = outH;
  const ctx = cvs.getContext('2d');

  // White background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, outW, outH);

  // Title/meta
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 18px system-ui, -apple-system, Segoe UI, Roboto';
  const title = state.title?.trim() ? state.title.trim() : 'Résultats d\'évaluation';
  ctx.fillText(title, pad, pad + 20);
  ctx.font = '13px system-ui, -apple-system, Segoe UI, Roboto';
  const meta = `Max: ${state.maxPoints} • ${state.halfPoints ? 'Demi-points (0,5)' : 'Points entiers'} • Date: ${formatDate(new Date())}`;
  ctx.fillText(meta, pad, pad + 20 + 22);

  // Chart image (draw the actual canvas into white background canvas)
  ctx.drawImage(src, pad, pad + metaH - 20, w, h);

  // Legend & simple stats
  let y = pad + metaH + h + 16;
  ctx.font = '13px system-ui, -apple-system, Segoe UI, Roboto';
  ctx.fillStyle = '#0f172a';
  ctx.fillText('Légende et statistiques', pad, y);
  y += 8;

  // Legend swatches
  const aName = state.classAName || 'Classe A';
  const bName = state.classBName || 'Classe B';
  drawLegendItem(ctx, pad, y + 10, '#60a5fa', aName);
  if (state.compare) drawLegendItem(ctx, pad + 180, y + 10, '#f97316', bName);

  // Summary lines
  y += 28;
  const aSummary = summaryLine(state.countsA, aName);
  ctx.fillStyle = '#0f172a';
  ctx.fillText(aSummary, pad, y);
  if (state.compare) {
    const bSummary = summaryLine(state.countsB, bName);
    ctx.fillText(bSummary, pad, y + 20);
  }

  const dataUrl = cvs.toDataURL('image/jpeg', 0.95);
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = `${makeFileSafe(`Resultats_${title}_${timestampForName()}`)}.jpg`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

function drawLegendItem(ctx, x, y, color, name) {
  ctx.fillStyle = color; ctx.fillRect(x, y - 10, 16, 16);
  ctx.fillStyle = '#0f172a'; ctx.fillText(name, x + 22, y + 2);
}

function summaryLine(counts, name) {
  const n = totalStudents(counts);
  const mean = meanFromCounts(counts);
  const med = medianFromCounts(counts);
  return `${name}: N=${n} • Moy=${formatScore(round1(mean))}/${state.maxPoints} (${round1(mean/state.maxPoints*100)}%) • Méd=${formatScore(round1(med))}`;
}

function formatDate(d) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}.${pad(d.getMonth()+1)}.${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function timestampForName() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth()+1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}`;
}
function makeFileSafe(s) { return s.replace(/[^\p{L}\p{N}_\-\.]+/gu, '_'); }

// --- Saisie rapide ---
function addQuickValues(which) {
  if (els.quickEntry.value.trim()) commitCurrentToken();
  const valid = preItems.filter((it) => it.value != null).map((it) => +it.value);
  if (!valid.length) return;
  ensureCounts();
  const s = step();
  const arr = which === 'A' ? state.countsA : state.countsB;
  for (const v of valid) {
    const snapped = Math.round(v / s) * s;
    const idx = Math.round(snapped / s);
    if (idx >= 0 && idx < arr.length) arr[idx] = (arr[idx] || 0) + 1;
  }
  preItems = [];
  saveState();
  renderTable();
  renderStats();
  renderCanvas();
  renderPreList();
}

// --- UI Wiring ---
function syncInputs() {
  els.title.value = state.title || '';
  els.maxPoints.value = String(state.maxPoints);
  els.halfToggle.checked = !!state.halfPoints;
  els.compareToggle.checked = !!state.compare;
  els.classAName.value = state.classAName || 'Classe A';
  els.classBName.value = state.classBName || 'Classe B';
  // class selector visibility
  els.selectB.disabled = !state.compare;
  els.selectB.classList.toggle('hidden', !state.compare);
  els.nameBBox.classList.toggle('hidden', !state.compare);
  if (!state.compare && state.activeClass === 'B') state.activeClass = 'A';
  // active style
  els.selectA.classList.toggle('active', state.activeClass === 'A');
  els.selectB.classList.toggle('active', state.activeClass === 'B');
  // quick commit label
  els.quickCommit.textContent = `Valider vers ${state.activeClass}`;
}

function onChangeMaxPoints() {
  const v = parseInt(els.maxPoints.value || '0', 10);
  if (!Number.isFinite(v) || v < 1) return; // ignore
  if (v === state.maxPoints) return;
  if (!confirmReset('Modifier les points max ?')) {
    els.maxPoints.value = String(state.maxPoints);
    return;
  }
  state.maxPoints = v;
  state.countsA = [];
  state.countsB = [];
  ensureCounts();
  saveState();
  renderAll();
}

function onToggleHalfPoints() {
  const v = !!els.halfToggle.checked;
  if (v === state.halfPoints) return;
  if (!confirmReset('Basculer l\'option demi-points ?')) {
    els.halfToggle.checked = !!state.halfPoints;
    return;
  }
  state.halfPoints = v;
  state.countsA = [];
  state.countsB = [];
  ensureCounts();
  saveState();
  renderAll();
}

function onToggleCompare() {
  const v = !!els.compareToggle.checked;
  state.compare = v;
  if (!v) state.activeClass = 'A';
  saveState();
  syncInputs();
  renderTable();
  renderLegend();
  renderCanvas();
}

function renderAll() {
  syncInputs();
  renderTable();
  renderLegend();
  renderStats();
  renderCanvas();
}

// --- Event listeners ---
els.title.addEventListener('input', () => { state.title = els.title.value; saveState(); renderCanvas(); });
els.maxPoints.addEventListener('change', onChangeMaxPoints);
els.halfToggle.addEventListener('change', onToggleHalfPoints);
els.compareToggle.addEventListener('change', onToggleCompare);
els.classAName.addEventListener('input', () => { state.classAName = els.classAName.value; saveState(); renderLegend(); renderStats(); });
els.classBName.addEventListener('input', () => { state.classBName = els.classBName.value; saveState(); renderLegend(); renderStats(); });

els.reset.addEventListener('click', () => {
  if (!confirmReset('Tout remettre à zéro ?')) return;
  state.countsA = [];
  state.countsB = [];
  ensureCounts();
  saveState();
  renderAll();
});

els.export.addEventListener('click', exportImage);
els.share.addEventListener('click', () => startOrShareLive('B'));
els.quickCommit.addEventListener('click', () => addQuickValues(state.activeClass));
els.quickEntry.addEventListener('keydown', (e) => {
  if (e.key === ' ' || e.key === 'Enter') {
    e.preventDefault();
    commitCurrentToken();
  }
});
els.quickEntry.addEventListener('paste', (e) => {
  const text = (e.clipboardData || window.clipboardData).getData('text');
  if (text) { e.preventDefault(); commitPasted(text); }
});
els.quickUndo.addEventListener('click', () => { preItems.pop(); renderPreList(); });
els.quickClear.addEventListener('click', () => { preItems = []; renderPreList(); });
els.selectA.addEventListener('click', () => { state.activeClass = 'A'; saveState(); syncInputs(); renderTable(); });
els.selectB.addEventListener('click', () => { if (!state.compare) return; state.activeClass = 'B'; saveState(); syncInputs(); renderTable(); });

// --- Init ---
ensureCounts();
renderAll();
renderPreList();

// Auto-connexion live si #r=... présent
(async function initRealtimeOnLoad() {
  try {
    const params = getHashParams();
    const sid = params.get('r');
    if (sid && canUseRealtime()) {
      await realtimeEnsureSession(sid);
      const role = (params.get('role') || '').toUpperCase();
      if (role === 'B') { state.activeClass = 'B'; }
      state.compare = true;
      saveState();
      syncInputs();
      renderTable();
    }
  } catch (e) { console.warn('Realtime init error', e); }
})();
