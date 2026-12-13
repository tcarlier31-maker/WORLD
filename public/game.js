import { TS, buildStaticLayer, drawCharacter } from './render.js';

const $ = (s) => document.querySelector(s);
const canvas = $('#game');
const ctx = canvas.getContext('2d');

let map = null;
let staticLayer = null;
let state = null;
let log = [];
let selected = null;
let follow = false;
const disp = new Map(); // positions affichées (interpolées) par agent
const cam = { x: 0, y: 0, zoom: 2, fitted: false };

// ---------------------------------------------------------------- flux temps réel
const es = new EventSource('/events');
es.addEventListener('meta', (e) => {
  const m = JSON.parse(e.data);
  map = m.map;
  staticLayer = buildStaticLayer(map);
  log = m.log;
  $('#brain').textContent = `🧠 ${m.brain}`;
  renderJournal(true);
  if (!cam.fitted) fit();
});
es.addEventListener('state', (e) => {
  state = JSON.parse(e.data);
  updateTopbar();
  renderRoster();
  if (activeTab === 'agent') renderAgent();
  if (activeTab === 'missions') renderMissions();
  if (activeTab === 'board') renderBoard();
});
es.addEventListener('log', (e) => {
  log.push(JSON.parse(e.data));
  if (log.length > 400) log.shift();
  if (activeTab === 'journal') renderJournal();
});

// ---------------------------------------------------------------- caméra
function resize() {
  const r = canvas.getBoundingClientRect();
  canvas.width = Math.round(r.width * devicePixelRatio);
  canvas.height = Math.round(r.height * devicePixelRatio);
}
function fit() {
  if (!map) return;
  resize();
  cam.zoom = Math.min(canvas.width / (map.w * TS), canvas.height / (map.h * TS)) * 0.96;
  cam.x = (map.w * TS) / 2; cam.y = (map.h * TS) / 2;
  cam.fitted = true;
}
window.addEventListener('resize', () => { resize(); });
resize();

const toWorld = (sx, sy) => ({ x: (sx * devicePixelRatio - canvas.width / 2) / cam.zoom + cam.x, y: (sy * devicePixelRatio - canvas.height / 2) / cam.zoom + cam.y });

let drag = null;
canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y, moved: false }; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', (e) => {
  if (!drag) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (Math.abs(dx) + Math.abs(dy) > 4) { drag.moved = true; follow = false; canvas.classList.add('dragging'); }
  cam.x = drag.cx - (dx * devicePixelRatio) / cam.zoom;
  cam.y = drag.cy - (dy * devicePixelRatio) / cam.zoom;
});
canvas.addEventListener('pointerup', (e) => {
  canvas.classList.remove('dragging');
  if (drag && !drag.moved) pickAt(e);
  drag = null;
});
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  const r = canvas.getBoundingClientRect();
  const before = toWorld(e.clientX - r.left, e.clientY - r.top);
  cam.targetZoom = null;
  cam.zoom = Math.min(8 * devicePixelRatio, Math.max(0.5, cam.zoom * (e.deltaY < 0 ? 1.12 : 1 / 1.12)));
  const after = toWorld(e.clientX - r.left, e.clientY - r.top);
  cam.x += before.x - after.x; cam.y += before.y - after.y;
}, { passive: false });
canvas.addEventListener('dblclick', () => { follow = false; cam.targetZoom = null; fit(); });
setTimeout(() => $('#hint').classList.add('hide'), 12000);

function pickAt(e) {
  if (!state) return;
  const r = canvas.getBoundingClientRect();
  const w = toWorld(e.clientX - r.left, e.clientY - r.top);
  let best = null, bestD = 14;
  for (const a of state.agents) {
    const p = disp.get(a.id); if (!p) continue;
    const d = Math.hypot(p.x * TS + 8 - w.x, p.y * TS + 6 - w.y);
    if (d < bestD) { best = a; bestD = d; }
  }
  if (best) select(best.id, true);
}

function select(id, doFollow = false) {
  selected = id;
  follow = doFollow;
  if (doFollow) cam.targetZoom = Math.max(cam.zoom, 2.8 * devicePixelRatio);
  setTab('agent');
  renderAgent();
  renderRoster();
}

// ---------------------------------------------------------------- rendu canvas
let lastT = performance.now();
function frame(now) {
  const dt = Math.min(0.1, (now - lastT) / 1000);
  lastT = now;
  const t = now / 1000;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#101218';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (!map || !staticLayer || !state) { requestAnimationFrame(frame); return; }

  for (const a of state.agents) {
    const p = disp.get(a.id) ?? { x: a.x, y: a.y };
    const k = Math.min(1, dt * 8);
    p.x += (a.x - p.x) * k; p.y += (a.y - p.y) * k;
    disp.set(a.id, p);
  }
  if (cam.targetZoom) {
    cam.zoom += (cam.targetZoom - cam.zoom) * Math.min(1, dt * 4);
    if (Math.abs(cam.targetZoom - cam.zoom) < 0.01) cam.targetZoom = null;
  }
  if (follow && selected) {
    const p = disp.get(selected);
    if (p) { cam.x += (p.x * TS + 8 - cam.x) * Math.min(1, dt * 4); cam.y += (p.y * TS + 8 - cam.y) * Math.min(1, dt * 4); }
  }

  ctx.setTransform(cam.zoom, 0, 0, cam.zoom, canvas.width / 2 - cam.x * cam.zoom, canvas.height / 2 - cam.y * cam.zoom);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(staticLayer, 0, 0);

  // Lueur de la salle de réflexion quand quelqu'un médite
  const sorted = [...state.agents].sort((a, b) => (disp.get(a.id).y - disp.get(b.id).y));
  for (const a of sorted) {
    const p = disp.get(a.id);
    const px = p.x * TS + 8, py = p.y * TS + 14;
    if (a.status === 'reflecting') {
      const rr = 10 + Math.sin(t * 3) * 2;
      ctx.fillStyle = 'rgba(190,150,255,0.25)';
      ctx.beginPath(); ctx.arc(px, py - 6, rr, 0, Math.PI * 2); ctx.fill();
    }
    if (a.id === selected) {
      ctx.strokeStyle = '#e3b23c'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(px, py + 1, 7, 3, 0, 0, Math.PI * 2); ctx.stroke();
    }
    const moving = Math.hypot(a.x - p.x, a.y - p.y) > 0.05 || a.moving;
    drawCharacter(ctx, a, px, py, t, moving);
  }

  // Textes en coordonnées écran (nets)
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const dpr = devicePixelRatio;
  for (const a of sorted) {
    const p = disp.get(a.id);
    const sx = (p.x * TS + 8 - cam.x) * cam.zoom + canvas.width / 2;
    const sy = (p.y * TS + 14 - cam.y) * cam.zoom + canvas.height / 2;
    const fs = Math.round(Math.max(10, Math.min(14, cam.zoom * 4.5)) * dpr);
    // nom
    ctx.font = `600 ${fs}px system-ui, sans-serif`;
    const label = a.name;
    const lw = ctx.measureText(label).width + 8 * dpr;
    ctx.fillStyle = '#000000aa';
    roundRect(sx - lw / 2, sy + 4 * dpr, lw, fs + 6 * dpr, 4 * dpr); ctx.fill();
    ctx.fillStyle = a.color; ctx.fillRect(sx - lw / 2, sy + 4 * dpr, 3 * dpr, fs + 6 * dpr);
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    ctx.fillText(label, sx + 1 * dpr, sy + 7 * dpr);
    // bulle ou icône d'état
    const headY = sy - 17 * cam.zoom;
    if (a.say) bubble(sx, headY, a.say, fs, a.color);
    else {
      const icon = a.status === 'thinking' ? '💭' : a.status === 'reflecting' ? '✨' : /travaille/.test(a.activity) ? '⌨️' : /relit/.test(a.activity) ? '🔍' : /café/.test(a.activity) ? '☕' : '';
      if (icon) {
        ctx.font = `${Math.round(fs * 1.3)}px system-ui`;
        const bob = Math.sin(t * 4) * 2 * dpr;
        ctx.fillText(icon, sx, headY - fs * 1.5 + bob);
      }
    }
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

function bubble(sx, sy, text, fs, color) {
  const dpr = devicePixelRatio;
  const f = Math.round(fs * 0.95);
  ctx.font = `${f}px system-ui, sans-serif`;
  const maxW = 220 * dpr;
  const words = text.split(/\s+/);
  const lines = [];
  let cur = '';
  for (const w of words) {
    const test = cur ? cur + ' ' + w : w;
    if (ctx.measureText(test).width > maxW && cur) { lines.push(cur); cur = w; } else cur = test;
  }
  if (cur) lines.push(cur);
  if (lines.length > 5) { lines.length = 5; lines[4] += '…'; }
  const lh = f * 1.25;
  const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 16 * dpr;
  const h = lines.length * lh + 10 * dpr;
  const x = sx - w / 2, y = sy - h - 10 * dpr;
  ctx.fillStyle = '#fffdf5'; ctx.strokeStyle = color; ctx.lineWidth = 2 * dpr;
  roundRect(x, y, w, h, 8 * dpr); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(sx - 6 * dpr, y + h); ctx.lineTo(sx, y + h + 8 * dpr); ctx.lineTo(sx + 6 * dpr, y + h); ctx.closePath();
  ctx.fillStyle = '#fffdf5'; ctx.fill();
  ctx.fillStyle = '#222'; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  lines.forEach((l, i) => ctx.fillText(l, x + 8 * dpr, y + 5 * dpr + i * lh));
  ctx.textAlign = 'center';
}

// ---------------------------------------------------------------- panneaux
let activeTab = 'agent';
function setTab(name) {
  activeTab = name;
  document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
  document.querySelectorAll('.tab').forEach((s) => s.classList.toggle('active', s.id === `tab-${name}`));
  if (name === 'missions') renderMissions();
  if (name === 'journal') renderJournal(true);
  if (name === 'board') renderBoard();
  if (name === 'agent') renderAgent();
}
document.querySelectorAll('#tabs button').forEach((b) => b.addEventListener('click', () => setTab(b.dataset.tab)));

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function md(text) {
  const lines = esc(text).split('\n');
  let html = '', inList = false;
  for (const raw of lines) {
    let l = raw.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\*(.+?)\*/g, '<i>$1</i>').replace(/`(.+?)`/g, '<code>$1</code>');
    const li = l.match(/^\s*(?:[-*]|\d+\.)\s+(.*)/);
    if (li) { if (!inList) { html += '<ul>'; inList = true; } html += `<li>${li[1]}</li>`; continue; }
    if (inList) { html += '</ul>'; inList = false; }
    const h = l.match(/^(#{1,4})\s+(.*)/);
    if (h) html += `<h3>${h[2]}</h3>`;
    else if (l.trim()) html += `<p>${l}</p>`;
  }
  if (inList) html += '</ul>';
  return html;
}

function updateTopbar() {
  $('#clock').textContent = `🕘 ${state.clock}`;
  const s = state.stats;
  $('#cost').textContent = `${s.decisions} décisions · ${s.reflections} réflexions · ${s.costUsd.toFixed(3)} $`;
  $('#btn-pause').textContent = state.paused ? '▶' : '⏸';
  const sp = $('#speed');
  if (document.activeElement !== sp) sp.value = String(state.speed);
}

let rosterKey = '';
function renderRoster() {
  const key = state.agents.map((a) => a.id + a.status + (a.id === selected)).join('|');
  if (key === rosterKey) return;
  rosterKey = key;
  const st = { idle: 'dispo', thinking: 'pense', busy: 'occupé·e', reflecting: 'médite' };
  $('#roster').innerHTML = state.agents.map((a) =>
    `<div class="chip ${a.id === selected ? 'sel' : ''}" data-id="${a.id}"><span class="dot" style="background:${a.color}"></span>${esc(a.name)} <span class="st">${st[a.status] ?? ''}</span></div>`).join('');
  document.querySelectorAll('.chip').forEach((c) => c.addEventListener('click', () => select(c.dataset.id, true)));
}

function renderAgent() {
  const el = $('#tab-agent');
  const a = state?.agents.find((x) => x.id === selected);
  if (!a) { el.innerHTML = '<p class="muted">Cliquez sur un agent (sur la carte ou dans la liste ci-dessus) pour voir ce qu\'il pense.</p>'; return; }
  const scroll = el.scrollTop;
  const roomNames = Object.fromEntries(Object.entries(map?.rooms ?? {}).map(([k, r]) => [k, r.name]));
  el.innerHTML = `
    <h2><span class="dot" style="background:${a.color}"></span> ${esc(a.name)}</h2>
    <div class="muted">${esc(a.role)} · ${esc(roomNames[a.room] ?? 'couloir')} · ${a.decisions} décisions</div>
    <p class="muted" style="font-size:13px">${esc(a.personality)}</p>
    <h4>En ce moment</h4><div>${esc(a.activity)}</div>
    <h4>Énergie</h4><div class="bar"><div style="width:${Math.round(a.energy)}%"></div></div>
    <h4>Pensée</h4><div class="thought">${esc(a.thought)}</div>
    ${a.plan ? `<h4>Plan</h4><div style="font-size:13px;line-height:1.45">${esc(a.plan)}</div>` : ''}
    <h4>Leçons tirées en salle de réflexion</h4>
    ${a.lessons?.length ? `<ul class="lessons">${a.lessons.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>` : '<div class="muted" style="font-size:13px">Pas encore de réflexion.</div>'}
    <h4>Dernier résultat</h4><div style="font-size:13px">${esc(a.lastResult)}</div>
    <h4>Mémoire récente</h4>
    <ul class="mem">${[...a.memory].reverse().map((m) => `<li><time>${esc(m.clock.split(', ')[1] ?? m.clock)}</time>${esc(m.text)}</li>`).join('')}</ul>`;
  el.scrollTop = scroll;
}

const STATUS = { a_faire: 'à faire', en_cours: 'en cours', en_revue: 'en revue', terminee: 'terminée', nouvelle: 'nouvelle' };
const openTasks = new Set();
let missionsKey = '';
function renderMissions() {
  const el = $('#tab-missions');
  const key = JSON.stringify(state.missions);
  if (key === missionsKey) return;
  missionsKey = key;
  const scroll = el.scrollTop;
  const names = Object.fromEntries(state.agents.map((a) => [a.id, a]));
  if (!state.missions.length) { el.innerHTML = '<p class="muted">Aucune mission pour l’instant.</p>'; return; }
  el.innerHTML = [...state.missions].reverse().map((m) => {
    const done = m.tasks.filter((t) => t.status === 'terminee').length;
    return `<div class="mission">
      <h3>${esc(m.title)} <span class="badge ${m.status}">${STATUS[m.status] ?? m.status}</span></h3>
      <p class="brief">${esc(m.brief)}</p>
      <div class="muted" style="font-size:12px;margin-bottom:6px">Par ${esc(m.createdBy)} · ${done}/${m.tasks.length} tâches terminées</div>
      ${m.tasks.map((t) => {
        const who = t.assignee ? names[t.assignee] : null;
        return `<details class="task" data-id="${t.id}" ${openTasks.has(t.id) ? 'open' : ''}>
          <summary><span class="badge ${t.status}">${STATUS[t.status]}</span> ${esc(t.title)}
            <span class="who">${who ? `<span class="dot" style="background:${who.color}"></span> ${esc(who.name)}` : '—'}</span></summary>
          <div class="muted" style="font-size:12px;margin-top:4px">Type : ${esc(t.kind)}${t.versions ? ` · version ${t.versions}` : ''}</div>
          ${t.output ? `<div class="output">${md(t.output)}</div>` : '<div class="muted" style="font-size:12px;margin-top:4px">Pas encore de contenu.</div>'}
          ${t.feedback.map((f) => `<div class="feedback"><b>${esc(f.by)}</b> ${f.verdict === 'approve' ? '✅' : '✏️'} ${esc(f.text)}</div>`).join('')}
        </details>`;
      }).join('')}
    </div>`;
  }).join('');
  el.querySelectorAll('details.task').forEach((d) => d.addEventListener('toggle', () => { if (d.open) openTasks.add(d.dataset.id); else openTasks.delete(d.dataset.id); }));
  el.scrollTop = scroll;
}

function renderJournal(full) {
  const el = $('#tab-journal');
  const atTop = el.scrollTop < 30;
  const items = log.filter((e) => e.kind !== 'quiet').slice(-200).reverse();
  el.innerHTML = items.map((e) =>
    `<div class="log ${e.kind}"><time>${esc((e.clock.split(', ')[1]) ?? e.clock)}</time><b style="color:${e.color}">${esc(e.name)}</b> <span class="txt">${e.kind === 'say' ? `« ${esc(e.text)} »` : esc(e.text)}</span></div>`).join('');
  if (atTop || full) el.scrollTop = 0;
}

let boardKey = '';
function renderBoard() {
  const key = JSON.stringify(state.board);
  if (key === boardKey) return;
  boardKey = key;
  $('#tab-board').innerHTML = [...state.board].reverse().map((n) => `<div class="note"><b>${esc(n.author)}</b>${esc(n.text)}</div>`).join('');
}

// ---------------------------------------------------------------- contrôles
const post = (url, body) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body ?? {}) });
$('#btn-pause').addEventListener('click', () => post('/api/pause'));
$('#speed').addEventListener('change', (e) => post('/api/speed', { speed: Number(e.target.value) }));
window.addEventListener('keydown', (e) => {
  if (e.target.matches('input, textarea')) return;
  if (e.code === 'Space') { e.preventDefault(); post('/api/pause'); }
  if (e.key === 'Escape') { selected = null; follow = false; renderAgent(); renderRoster(); }
});
$('#announce').addEventListener('submit', (e) => {
  e.preventDefault();
  const input = $('#announce-text');
  if (!input.value.trim()) return;
  post('/api/announce', { text: input.value });
  input.value = '';
});
const dlg = $('#mission-dialog');
$('#btn-mission').addEventListener('click', () => { $('#mission-form').reset(); dlg.showModal(); });
dlg.addEventListener('close', () => {
  if (dlg.returnValue !== 'ok') return;
  const f = new FormData($('#mission-form'));
  post('/api/mission', { title: f.get('title'), brief: f.get('brief') });
  setTab('missions');
});
