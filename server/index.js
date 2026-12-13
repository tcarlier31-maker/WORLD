import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { World } from './world.js';
import { DemoBrain } from './brain-demo.js';
import { MAP_W, MAP_H, ROOMS, FURNITURE } from './map.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(here, '..', 'public');
const DATA = path.join(here, '..', 'data');
const SAVE = path.join(DATA, 'world.json');

const env = process.env;
const PORT = Number(env.PORT || 3000);
const MAX_CONCURRENT = Number(env.MAX_CONCURRENT || 3);
const MAX_COST_USD = Number(env.MAX_COST_USD || 5);
const MAX_DECISIONS_PER_HOUR = Number(env.MAX_DECISIONS_PER_HOUR || 600);
const RESET = process.argv.includes('--reset');

// ---------- cerveau ----------
const wantsClaude = process.argv.includes('--demo') ? false : env.BRAIN ? env.BRAIN === 'claude' : Boolean(env.ANTHROPIC_API_KEY || env.ANTHROPIC_AUTH_TOKEN);
let brain;
if (wantsClaude) {
  const { ClaudeBrain } = await import('./brain-claude.js');
  brain = new ClaudeBrain({ model: env.CLAUDE_MODEL, effort: env.CLAUDE_EFFORT });
} else {
  brain = new DemoBrain();
}

// ---------- monde ----------
let saved = null;
if (!RESET && fs.existsSync(SAVE)) saved = fs.readFileSync(SAVE, 'utf8');
const world = new World({ saved });
if (saved) console.log('Monde rechargé depuis data/world.json (lancez avec --reset pour repartir de zéro).');

function save() {
  fs.mkdirSync(DATA, { recursive: true });
  fs.writeFileSync(SAVE, world.serialize());
}
setInterval(save, 20000);
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { save(); process.exit(0); });

// ---------- boucle de simulation (10 Hz) ----------
let last = Date.now();
setInterval(() => {
  const now = Date.now();
  world.update(Math.min(0.25, (now - last) / 1000));
  last = now;
}, 100);

// ---------- ordonnanceur des décisions ----------
let inflight = 0;
const recent = []; // horodatages des appels, pour la limite horaire
let budgetWarned = false;

function overBudget() {
  const hourAgo = Date.now() - 3600_000;
  while (recent.length && recent[0] < hourAgo) recent.shift();
  if (world.stats.costUsd >= MAX_COST_USD) return `budget de ${MAX_COST_USD} $ atteint`;
  if (recent.length >= MAX_DECISIONS_PER_HOUR) return `limite de ${MAX_DECISIONS_PER_HOUR} décisions par heure atteinte`;
  return null;
}

function track(usage) {
  if (!usage || !brain.cost) return;
  world.stats.inputTokens += (usage.input_tokens ?? 0) + (usage.cache_read_input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0);
  world.stats.outputTokens += usage.output_tokens ?? 0;
  world.stats.costUsd += brain.cost(usage);
}

async function think(agent) {
  inflight++;
  recent.push(Date.now());
  agent.status = 'thinking';
  try {
    const { data, usage } = await brain.decide(agent, world.perceive(agent), world);
    track(usage);
    if (agent.status === 'thinking') world.applyDecision(agent, data);
  } catch (e) {
    world.stats.errors++;
    console.error(`[${agent.name}] erreur de décision :`, e.message);
    world.addLog(agent, 'fail', `n'arrive pas à réfléchir (${e.message.slice(0, 120)})`);
    agent.status = 'idle';
    agent.nextDecisionAt = Date.now() + 15000;
  } finally {
    inflight--;
  }
}

async function reflect(agent) {
  inflight++;
  recent.push(Date.now());
  agent.reflectInflight = true;
  try {
    const { data, usage } = await brain.reflect(agent, world);
    track(usage);
    world.applyReflection(agent, data);
  } catch (e) {
    world.stats.errors++;
    console.error(`[${agent.name}] erreur de réflexion :`, e.message);
    world.applyReflection(agent, { insight: 'Mes pensées sont confuses, je reprendrai plus tard.', lessons: agent.lessons });
  } finally {
    agent.reflectInflight = false;
    inflight--;
  }
}

setInterval(() => {
  if (world.paused) return;
  const reason = overBudget();
  if (reason) {
    if (!budgetWarned) {
      world.paused = true;
      budgetWarned = true;
      world.addLog(null, 'announce', `Simulation mise en pause : ${reason}. Relancez avec le bouton ▶ ou augmentez la limite dans .env.`);
    }
    return;
  }
  const now = Date.now();
  const ready = world.agents
    .filter((a) => (a.status === 'idle' && a.nextDecisionAt <= now) || (a.status === 'reflecting' && a.pendingReflection && !a.reflectInflight))
    .sort((a, b) => a.nextDecisionAt - b.nextDecisionAt);
  for (const a of ready) {
    if (inflight >= MAX_CONCURRENT) break;
    if (a.status === 'reflecting') reflect(a);
    else think(a);
  }
}, 250);

// ---------- serveur HTTP ----------
const clients = new Set();
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png' };

function staticMeta() {
  return { map: { w: MAP_W, h: MAP_H, tiles: world.tiles, rooms: ROOMS, furniture: FURNITURE }, brain: brain.label, log: world.log.slice(-120) };
}

function readBody(req) {
  return new Promise((resolve) => {
    let b = '';
    req.on('data', (c) => { b += c; if (b.length > 20000) req.destroy(); });
    req.on('end', () => { try { resolve(JSON.parse(b || '{}')); } catch { resolve({}); } });
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/events') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    res.write(`event: meta\ndata: ${JSON.stringify(staticMeta())}\n\n`);
    clients.add(res);
    req.on('close', () => clients.delete(res));
    return;
  }
  if (req.method === 'POST' && url.pathname.startsWith('/api/')) {
    const body = await readBody(req);
    switch (url.pathname) {
      case '/api/pause': world.paused = body.paused ?? !world.paused; if (!world.paused) budgetWarned = false; break;
      case '/api/speed': world.speed = Math.min(4, Math.max(0.5, Number(body.speed) || 1)); break;
      case '/api/announce': world.announce(body.text || ''); break;
      case '/api/mission':
        if (String(body.title || '').trim()) world.createMission(body.title, body.brief || body.title, 'Le client');
        break;
      default: res.writeHead(404).end(); return;
    }
    res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ ok: true, paused: world.paused, speed: world.speed }));
    return;
  }
  // Fichiers statiques
  const file = path.normalize(path.join(PUBLIC, url.pathname === '/' ? 'index.html' : url.pathname));
  if (!file.startsWith(PUBLIC) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404).end('Introuvable'); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] ?? 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});

world.listeners.add((ev) => {
  if (ev.type !== 'log') return;
  const msg = `event: log\ndata: ${JSON.stringify(ev.entry)}\n\n`;
  for (const c of clients) c.write(msg);
});

setInterval(() => {
  if (!clients.size) return;
  const msg = `event: state\ndata: ${JSON.stringify(world.snapshot())}\n\n`;
  for (const c of clients) c.write(msg);
}, 200);

server.listen(PORT, () => {
  console.log(`\n  Studio des agents IA — http://localhost:${PORT}`);
  console.log(`  Cerveau : ${brain.label}`);
  if (!wantsClaude) console.log('  (Mode démo : ajoutez ANTHROPIC_API_KEY dans .env pour de vrais agents Claude.)');
  console.log(`  Garde-fous : ${MAX_CONCURRENT} appels simultanés, ${MAX_DECISIONS_PER_HOUR} décisions/h, budget ${MAX_COST_USD} $\n`);
});
