import { buildMap, buildSolid, ROOMS, roomAt } from './map.js';
import { findPath, nearestFree } from './pathfind.js';
import { AGENT_DEFS } from './agents.js';

export const ACTIONS = [
  'move_to', 'propose_mission', 'plan_mission', 'claim_task', 'work_on_task', 'review_task',
  'coffee_break', 'reflect', 'post_note', 'wait',
];

// Type de tâche -> pièce où elle se travaille
export const TASK_KINDS = {
  recherche: 'biblio',
  redaction: 'biblio',
  conception: 'dev',
  developpement: 'dev',
  strategie: 'direction',
};

export const STATUS_FR = { a_faire: 'à faire', en_cours: 'en cours', en_revue: 'en revue', terminee: 'terminée' };

const MOVE_SPEED = 4; // cases par seconde réelle
const SAY_RADIUS = 8;
const MAX_OPEN_MISSIONS = 2;
const MAX_TASKS_PER_MISSION = 8;
const MAX_ACTIVE_TASKS = 2;
const DUR = { work: 10, review: 6, coffee: 6, reflect: 10, instant: 0.6, wait: 6 };

export const DEFAULT_MISSION = {
  title: 'Parcours Vert',
  brief: "Concevoir « Parcours Vert », une petite application qui aide les habitants d'une ville à réduire leurs déchets au quotidien. Livrables attendus : une courte étude des besoins, le concept et les fonctionnalités clés, la description des écrans principaux, un plan technique simple, et un texte de présentation.",
};

const norm = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
const clip = (s, n) => { const t = String(s ?? ''); return t.length > n ? t.slice(0, n) + '…' : t; };

export class World {
  constructor({ saved, initialMission = DEFAULT_MISSION } = {}) {
    this.tiles = buildMap();
    this.solid = buildSolid(this.tiles);
    this.time = 8 * 60; // minutes de jeu (jour 1, 8h00)
    this.paused = false;
    this.speed = 1;
    this.missions = [];
    this.board = [{ author: 'Accueil', text: 'Bienvenue au studio ! Les missions sont au tableau de la salle de réunion.', time: this.time }];
    this.log = [];
    this.stats = { decisions: 0, reflections: 0, inputTokens: 0, outputTokens: 0, costUsd: 0, errors: 0 };
    this.listeners = new Set();
    this.seq = 1;
    const taken = new Set();
    this.agents = AGENT_DEFS.map((d) => {
      const spot = nearestFree(this.solid, ROOMS[d.desk].spot.x, ROOMS[d.desk].spot.y, taken);
      taken.add(`${spot.x},${spot.y}`);
      return {
        ...d,
        x: spot.x, y: spot.y, tx: spot.x, ty: spot.y, facing: 1,
        energy: 75 + Math.floor(Math.random() * 25),
        queue: [], current: null,
        status: 'idle', // idle | thinking | busy | reflecting
        thought: 'J’arrive au bureau.',
        plan: '',
        lessons: [],
        say: null,
        memory: [],
        inbox: [],
        lastResult: 'Début de la journée.',
        nextDecisionAt: 0,
        decisions: 0,
        pendingReflection: false,
      };
    });
    if (saved) this.load(saved);
    else if (initialMission) this.createMission(initialMission.title, initialMission.brief, 'Le client');
  }

  // ---------- utilitaires ----------
  clockLabel(t = this.time) {
    const day = Math.floor(t / 1440) + 1;
    const h = Math.floor((t % 1440) / 60);
    const m = Math.floor(t % 60);
    return `Jour ${day}, ${String(h).padStart(2, '0')}h${String(m).padStart(2, '0')}`;
  }

  roomOf(a) { return roomAt(a.x, a.y); }
  roomName(id) { return ROOMS[id]?.name ?? 'couloir'; }

  findAgent(ref) {
    const r = norm(ref);
    if (!r) return null;
    return this.agents.find((a) => a.id === r || norm(a.name) === r) ?? null;
  }

  findMission(ref) {
    const r = norm(ref);
    if (!r) return null;
    return this.missions.find((m) => m.id === r || norm(m.title) === r) ?? null;
  }

  findTask(ref) {
    const r = norm(ref);
    if (!r) return null;
    for (const m of this.missions) for (const t of m.tasks) if (t.id === r || norm(t.title) === r) return t;
    return null;
  }

  resolveTarget(target) {
    const t = norm(target);
    if (ROOMS[t]) return { room: t, x: ROOMS[t].spot.x, y: ROOMS[t].spot.y, label: ROOMS[t].name };
    const byName = Object.entries(ROOMS).find(([, r]) => norm(r.name) === t);
    if (byName) return { room: byName[0], x: byName[1].spot.x, y: byName[1].spot.y, label: byName[1].name };
    const a = this.findAgent(t);
    if (a) return { room: roomAt(a.tx, a.ty), x: a.tx, y: a.ty, label: a.name };
    return null;
  }

  emit(event) { for (const fn of this.listeners) fn(event); }

  addLog(agent, kind, text) {
    const entry = { time: this.time, clock: this.clockLabel(), agentId: agent?.id ?? null, name: agent?.name ?? 'Studio', color: agent?.color ?? '#ccc', kind, text };
    this.log.push(entry);
    if (this.log.length > 400) this.log.shift();
    this.emit({ type: 'log', entry });
  }

  remember(agent, text) {
    agent.memory.push({ time: this.time, clock: this.clockLabel(), text });
    if (agent.memory.length > 80) agent.memory.shift();
  }

  // ---------- missions ----------
  createMission(title, brief, by) {
    const m = {
      id: `m${this.seq++}`, title: clip(title, 60), brief: clip(brief, 800), createdBy: by,
      status: 'nouvelle', tasks: [], createdAt: this.time, clock: this.clockLabel(),
    };
    this.missions.push(m);
    this.board.push({ author: by, text: `Nouvelle mission [${m.id}] ${m.title}`, time: this.time });
    this.addLog(null, 'milestone', `Nouvelle mission [${m.id}] « ${m.title} » (par ${by})`);
    for (const a of this.agents) this.remember(a, `Nouvelle mission [${m.id}] « ${m.title} » créée par ${by}.`);
    this.emit({ type: 'missions' });
    return m;
  }

  openMissions() { return this.missions.filter((m) => m.status !== 'terminee'); }

  // ---------- décisions ----------
  applyDecision(agent, d) {
    agent.decisions++;
    this.stats.decisions++;
    if (d.thought) agent.thought = clip(d.thought, 600);
    if (d.plan) agent.plan = clip(d.plan, 600);
    agent.inbox = [];
    if (d.say && String(d.say).trim()) this.say(agent, clip(String(d.say).trim(), 280));

    const action = ACTIONS.includes(d.action) ? d.action : 'wait';
    const step = { ...d, type: action };
    const queue = [];
    let dest = null;
    if (action === 'move_to') {
      dest = this.resolveTarget(d.target);
      if (!dest) return this.fail(agent, `Je ne connais pas la destination « ${d.target} ». Pièces : ${Object.keys(ROOMS).join(', ')}.`);
    } else {
      const room = this.roomForAction(action, step);
      if (room) dest = { room, x: ROOMS[room].spot.x, y: ROOMS[room].spot.y, label: ROOMS[room].name };
    }
    if (dest && (action === 'move_to' || this.roomOf(agent) !== dest.room)) queue.push({ type: 'move', dest });
    if (action !== 'move_to') queue.push(step);
    agent.queue = queue;
    agent.current = null;
    agent.status = 'busy';
    this.addLog(agent, 'decision', this.describeIntent(action, step, dest));
  }

  roomForAction(action, step) {
    switch (action) {
      case 'propose_mission': return 'direction';
      case 'plan_mission': case 'review_task': return 'reunion';
      case 'coffee_break': return 'cuisine';
      case 'reflect': return 'reflexion';
      case 'post_note': return 'hall';
      case 'work_on_task': { const t = this.findTask(step.task); return t ? TASK_KINDS[t.kind] ?? 'dev' : null; }
      default: return null;
    }
  }

  describeIntent(action, step = {}, dest = null) {
    const t = this.findTask(step.task);
    const m = this.findMission(step.mission);
    switch (action) {
      case 'move_to': return `se rend : ${dest?.label ?? step.target}`;
      case 'propose_mission': return `propose une mission : ${step.name}`;
      case 'plan_mission': return `planifie la mission ${m?.title ?? step.mission}`;
      case 'claim_task': return `prend la tâche « ${t?.title ?? step.task} »`;
      case 'work_on_task': return `travaille sur « ${t?.title ?? step.task} »`;
      case 'review_task': return `relit « ${t?.title ?? step.task} »`;
      case 'coffee_break': return 'fait une pause café';
      case 'reflect': return 'va réfléchir et s’améliorer';
      case 'post_note': return 'écrit au tableau d’affichage';
      case 'wait': return 'observe et réfléchit';
      case 'move': return `marche vers ${step.dest?.label ?? ''}`;
      default: return action ?? 'attend';
    }
  }

  fail(agent, msg) {
    agent.lastResult = `ÉCHEC : ${msg}`;
    this.remember(agent, agent.lastResult);
    agent.queue = [];
    agent.current = null;
    agent.status = 'idle';
    agent.nextDecisionAt = Date.now() + 1500;
    this.addLog(agent, 'fail', msg);
  }

  complete(agent, msg, kind = 'done') {
    agent.lastResult = msg;
    this.remember(agent, msg);
    this.addLog(agent, kind, msg);
    agent.current = null;
    if (!agent.queue.length) this.finish(agent);
  }

  finish(agent) {
    agent.status = agent.pendingReflection ? 'reflecting' : 'idle';
    agent.current = null;
    agent.nextDecisionAt = Date.now() + 800;
  }

  say(agent, text) {
    agent.say = { text, until: Date.now() + 8000 };
    this.addLog(agent, 'say', text);
    this.remember(agent, `J'ai dit : « ${text} »`);
    const myRoom = this.roomOf(agent);
    for (const other of this.agents) {
      if (other === agent) continue;
      const close = Math.hypot(other.x - agent.x, other.y - agent.y) <= SAY_RADIUS;
      const sameRoom = myRoom && myRoom !== 'hall' && this.roomOf(other) === myRoom;
      const named = norm(text).includes(norm(other.name));
      if (close || sameRoom || named) this.deliver(other, agent.name, text);
    }
  }

  deliver(agent, from, text) {
    agent.inbox.push({ from, text, clock: this.clockLabel() });
    if (agent.inbox.length > 8) agent.inbox.shift();
    this.remember(agent, `${from} m'a dit : « ${text} »`);
    if (agent.status === 'busy' && agent.current?.type === 'wait') agent.current.remaining = Math.min(agent.current.remaining, 0.4);
  }

  // Message du joueur (le "client") à toute l'équipe.
  announce(text) {
    const clean = clip(String(text).trim(), 400);
    if (!clean) return;
    this.board.push({ author: 'Le client', text: clean, time: this.time });
    for (const a of this.agents) this.deliver(a, 'Le client (l’humain qui observe le studio)', clean);
    this.addLog(null, 'announce', `Le client : « ${clean} »`);
  }

  // ---------- boucle de simulation ----------
  update(dt) {
    if (this.paused) return;
    const sdt = dt * this.speed;
    this.time += sdt; // 1 s réelle = 1 minute de jeu
    const now = Date.now();
    for (const a of this.agents) {
      a.energy = Math.max(0, a.energy - sdt * 0.12);
      if (a.say && a.say.until < now) a.say = null;
      if (a.status !== 'busy') continue;
      if (!a.current) {
        a.current = a.queue.shift() ?? null;
        if (!a.current) { this.finish(a); continue; }
        this.startStep(a, a.current);
        if (!a.current) continue;
      }
      this.runStep(a, a.current, sdt);
    }
  }

  startStep(a, step) {
    if (step.type === 'move') {
      const taken = new Set(this.agents.filter((o) => o !== a).flatMap((o) => [`${o.tx},${o.ty}`, o.goal]));
      const goal = nearestFree(this.solid, step.dest.x, step.dest.y, taken);
      a.goal = `${goal.x},${goal.y}`;
      const path = findPath(this.solid, { x: a.tx, y: a.ty }, goal);
      if (!path) return this.fail(a, `Impossible de trouver un chemin vers ${step.dest.label}.`);
      step.path = path;
      return;
    }
    step.remaining = { work_on_task: DUR.work, review_task: DUR.review, coffee_break: DUR.coffee, reflect: DUR.reflect, wait: DUR.wait }[step.type] ?? DUR.instant;
  }

  runStep(a, step, sdt) {
    const tired = a.energy < 15 ? 0.5 : 1;
    if (step.type === 'move') {
      let budget = MOVE_SPEED * tired * sdt;
      while (budget > 0 && step.path.length) {
        const next = step.path[0];
        const dx = next.x - a.x, dy = next.y - a.y;
        const dist = Math.hypot(dx, dy);
        if (dx) a.facing = Math.sign(dx);
        if (dist <= budget) {
          a.x = next.x; a.y = next.y; a.tx = next.x; a.ty = next.y;
          step.path.shift();
          budget -= dist;
        } else {
          a.x += (dx / dist) * budget; a.y += (dy / dist) * budget;
          budget = 0;
        }
      }
      if (!step.path.length) {
        a.lastResult = `Je suis arrivé·e : ${step.dest.label}.`;
        a.current = null;
        if (!a.queue.length) { this.remember(a, a.lastResult); this.finish(a); }
      }
      return;
    }
    step.remaining -= sdt * tired;
    if (step.remaining > 0) return;
    this.execute(a, step);
  }

  execute(a, s) {
    const here = this.roomOf(a);
    switch (s.type) {
      case 'propose_mission': {
        const name = clip(String(s.name || '').trim(), 60);
        if (!name) return this.fail(a, 'Une mission doit avoir un nom (champ name).');
        if (this.openMissions().length >= MAX_OPEN_MISSIONS) return this.fail(a, `Il y a déjà ${MAX_OPEN_MISSIONS} missions ouvertes. Terminons-en une d'abord.`);
        if (this.missions.some((m) => norm(m.title) === norm(name))) return this.fail(a, 'Cette mission existe déjà.');
        const m = this.createMission(name, s.description || name, a.name);
        return this.complete(a, `J'ai créé la mission [${m.id}] ${m.title}.`, 'milestone');
      }
      case 'plan_mission': {
        const m = this.findMission(s.mission);
        if (!m) return this.fail(a, `Mission inconnue « ${s.mission} ».`);
        if (m.status === 'terminee') return this.fail(a, 'Cette mission est déjà terminée.');
        const tasks = Array.isArray(s.tasks) ? s.tasks : [];
        const room = MAX_TASKS_PER_MISSION - m.tasks.length;
        if (room <= 0) return this.fail(a, `La mission a déjà ${MAX_TASKS_PER_MISSION} tâches.`);
        const added = [];
        for (const t of tasks.slice(0, room)) {
          const title = clip(String(t?.title || '').trim(), 80);
          if (!title || m.tasks.some((x) => norm(x.title) === norm(title))) continue;
          const kind = TASK_KINDS[t.kind] ? t.kind : 'conception';
          const task = { id: `${m.id}-t${m.tasks.length + 1}`, missionId: m.id, title, kind, status: 'a_faire', assignee: null, output: '', feedback: [], versions: 0 };
          m.tasks.push(task);
          added.push(task);
        }
        if (!added.length) return this.fail(a, 'Aucune tâche valable (champ tasks : liste de {title, kind}).');
        m.status = 'en_cours';
        this.emit({ type: 'missions' });
        for (const o of this.agents) if (o !== a) this.remember(o, `${a.name} a découpé la mission ${m.title} en tâches : ${added.map((t) => `[${t.id}] ${t.title}`).join(' ; ')}.`);
        return this.complete(a, `J'ai planifié ${added.length} tâches pour ${m.title} : ${added.map((t) => `[${t.id}] ${t.title}`).join(' ; ')}.`, 'milestone');
      }
      case 'claim_task': {
        const t = this.findTask(s.task);
        if (!t) return this.fail(a, `Tâche inconnue « ${s.task} ».`);
        if (t.status !== 'a_faire') return this.fail(a, `La tâche est déjà ${STATUS_FR[t.status]}${t.assignee ? ` (${this.findAgent(t.assignee)?.name})` : ''}.`);
        const mine = this.missions.flatMap((m) => m.tasks).filter((x) => x.assignee === a.id && x.status !== 'terminee').length;
        if (mine >= MAX_ACTIVE_TASKS) return this.fail(a, `J'ai déjà ${mine} tâches en cours, je dois les finir d'abord.`);
        t.status = 'en_cours'; t.assignee = a.id;
        this.emit({ type: 'missions' });
        return this.complete(a, `J'ai pris la tâche [${t.id}] ${t.title}.`);
      }
      case 'work_on_task': {
        const t = this.findTask(s.task);
        if (!t) return this.fail(a, `Tâche inconnue « ${s.task} ».`);
        if (t.assignee !== a.id) return this.fail(a, 'Ce n’est pas ma tâche. Je dois d’abord la prendre (claim_task).');
        if (t.status === 'terminee') return this.fail(a, 'Cette tâche est déjà terminée.');
        if (t.status === 'en_revue') return this.fail(a, 'Cette tâche attend une relecture par quelqu’un d’autre.');
        const content = String(s.content || '').trim();
        if (content.length < 40) return this.fail(a, 'Mon travail est trop court : il faut écrire le contenu réel du livrable dans le champ content.');
        t.output = clip(content, 4000);
        t.versions++;
        t.status = 'en_revue';
        a.energy = Math.max(0, a.energy - 6);
        this.emit({ type: 'missions' });
        return this.complete(a, `J'ai rendu la version ${t.versions} de [${t.id}] ${t.title}. Elle attend une relecture.`, 'work');
      }
      case 'review_task': {
        const t = this.findTask(s.task);
        if (!t) return this.fail(a, `Tâche inconnue « ${s.task} ».`);
        if (t.status !== 'en_revue') return this.fail(a, `La tâche n'est pas en revue (statut : ${STATUS_FR[t.status]}).`);
        if (t.assignee === a.id) return this.fail(a, 'Je ne peux pas relire mon propre travail.');
        const approve = s.verdict === 'approve' || t.versions >= 3; // au 3e passage, on valide pour avancer
        const comment = clip(String(s.content || '').trim() || (approve ? 'Validé.' : 'À améliorer.'), 800);
        t.feedback.push({ by: a.name, verdict: approve ? 'approve' : 'revise', text: comment, clock: this.clockLabel() });
        const owner = this.findAgent(t.assignee);
        if (approve) {
          t.status = 'terminee';
          if (owner) this.deliver(owner, a.name, `J'ai validé ta tâche « ${t.title} ». ${comment}`);
          this.checkMissionDone(t.missionId, a);
        } else {
          t.status = 'en_cours';
          if (owner) this.deliver(owner, a.name, `Ta tâche « ${t.title} » doit être retravaillée : ${comment}`);
        }
        a.energy = Math.max(0, a.energy - 3);
        this.emit({ type: 'missions' });
        return this.complete(a, approve ? `J'ai validé [${t.id}] ${t.title}.` : `J'ai demandé des corrections sur [${t.id}] ${t.title}.`, 'review');
      }
      case 'coffee_break': {
        if (here !== 'cuisine') return this.fail(a, 'Il faut être dans la cuisine.');
        a.energy = Math.min(100, a.energy + 45);
        return this.complete(a, 'Pause café : je suis rechargé·e.');
      }
      case 'reflect': {
        if (here !== 'reflexion') return this.fail(a, 'Il faut être dans la salle de réflexion.');
        a.pendingReflection = true;
        a.energy = Math.min(100, a.energy + 15);
        a.current = null;
        a.queue = [];
        a.status = 'reflecting';
        this.addLog(a, 'reflect', 'médite sur son travail récent…');
        return;
      }
      case 'post_note': {
        const text = clip(String(s.content || s.say || '').trim(), 280);
        if (!text) return this.fail(a, 'Je n’avais rien à écrire (champ content).');
        this.board.push({ author: a.name, text, time: this.time });
        if (this.board.length > 40) this.board.shift();
        return this.complete(a, `J'ai écrit au tableau : « ${text} »`);
      }
      case 'wait':
        return this.complete(a, 'J’ai pris un moment pour observer.', 'quiet');
      default:
        return this.fail(a, `Action inconnue ${s.type}.`);
    }
  }

  // Résultat d'une réflexion (appelé par le serveur une fois le cerveau revenu).
  applyReflection(agent, r) {
    agent.pendingReflection = false;
    this.stats.reflections++;
    if (Array.isArray(r?.lessons) && r.lessons.length) agent.lessons = r.lessons.map((l) => clip(String(l), 200)).slice(0, 6);
    const insight = clip(r?.insight || 'J’ai pris du recul.', 400);
    agent.thought = insight;
    this.remember(agent, `Réflexion : ${insight}`);
    agent.lastResult = `J'ai réfléchi. Nouvelle leçon : ${insight}`;
    this.addLog(agent, 'reflect', `💡 ${insight}`);
    agent.status = 'idle';
    agent.nextDecisionAt = Date.now() + 800;
  }

  checkMissionDone(missionId, by) {
    const m = this.findMission(missionId);
    if (!m || !m.tasks.length || m.tasks.some((t) => t.status !== 'terminee')) return;
    m.status = 'terminee';
    m.doneClock = this.clockLabel();
    this.board.push({ author: by.name, text: `Mission terminée : ${m.title} 🎉`, time: this.time });
    this.addLog(by, 'milestone', `🎉 Mission « ${m.title} » terminée !`);
    for (const o of this.agents) this.remember(o, `La mission « ${m.title} » est terminée !`);
  }

  // ---------- perception d'un agent (texte envoyé au cerveau) ----------
  perceive(agent) {
    const here = this.roomOf(agent);
    const others = this.agents.filter((o) => o !== agent).map((o) => {
      const d = Math.round(Math.hypot(o.x - agent.x, o.y - agent.y));
      const act = o.status === 'thinking' ? 'réfléchit à sa prochaine action' : o.status === 'reflecting' ? 'médite en salle de réflexion' : o.status === 'busy' ? this.describeIntent((o.queue.at(-1) ?? o.current)?.type, o.queue.at(-1) ?? o.current ?? {}) : 'disponible';
      return `- ${o.name} (${o.role}) — ${this.roomName(this.roomOf(o))}, à ${d} cases${d <= SAY_RADIUS ? ' (à portée de voix)' : ''} — ${act}.`;
    });
    const missionLines = [];
    for (const m of this.missions.slice(-4)) {
      missionLines.push(`### [${m.id}] ${m.title} — ${m.status === 'terminee' ? 'TERMINÉE' : m.status === 'nouvelle' ? 'NOUVELLE, pas encore planifiée (plan_mission)' : 'en cours'} (par ${m.createdBy})`);
      if (m.status !== 'terminee') missionLines.push(`Brief : ${m.brief}`);
      for (const t of m.tasks) {
        const who = t.assignee ? this.findAgent(t.assignee)?.name : 'personne';
        missionLines.push(`- [${t.id}] (${t.kind}) ${t.title} — ${STATUS_FR[t.status]}, assignée à ${who}${t.versions ? `, v${t.versions}` : ''}`);
        const mineActive = t.assignee === agent.id && t.status === 'en_cours';
        const toReview = t.status === 'en_revue' && t.assignee !== agent.id;
        if (mineActive || toReview) {
          if (t.output) missionLines.push(`    Contenu actuel :\n    """${clip(t.output, 1800)}"""`);
          const fb = t.feedback.at(-1);
          if (fb) missionLines.push(`    Dernier retour (${fb.by}) : ${fb.text}`);
        } else if (t.status === 'terminee' && m.status !== 'terminee') {
          missionLines.push(`    Résumé : ${clip(t.output, 280)}`);
        }
      }
    }
    const lines = [
      `HEURE : ${this.clockLabel()}.`,
      `TOI : ${agent.name}, ${agent.role}. Pièce actuelle : ${this.roomName(here)}. Énergie : ${Math.round(agent.energy)}/100${agent.energy < 25 ? ' — FATIGUÉ·E : une pause café s’impose.' : ''}`,
      `TES LEÇONS (issues de tes réflexions) : ${agent.lessons.length ? agent.lessons.map((l) => `\n- ${l}`).join('') : 'aucune pour l’instant'}`,
      `TON PLAN / NOTES : ${agent.plan || '(vide)'}`,
      '', '## MISSIONS ET TÂCHES', ...(missionLines.length ? missionLines : ['Aucune mission. La directrice peut en proposer une (propose_mission).']),
      '', '## L’ÉQUIPE', ...others,
      '', "## TABLEAU D'AFFICHAGE", ...this.board.slice(-6).map((n) => `- ${n.author} : ${n.text}`),
      '', `## RÉSULTAT DE TA DERNIÈRE ACTION\n${agent.lastResult}`,
      '', '## TES SOUVENIRS RÉCENTS', ...agent.memory.slice(-14).map((m) => `- [${m.clock}] ${m.text}`),
    ];
    if (agent.inbox.length) lines.push('', '## MESSAGES REÇUS', ...agent.inbox.map((m) => `- ${m.from} : « ${m.text} »`));
    lines.push('', 'Décide de ta prochaine action.');
    return lines.join('\n');
  }

  // ---------- sérialisation ----------
  snapshot() {
    return {
      time: this.time, clock: this.clockLabel(), paused: this.paused, speed: this.speed,
      board: this.board.slice(-12), stats: this.stats, missions: this.missions,
      agents: this.agents.map((a) => {
        const step = a.queue.at(-1) ?? a.current;
        return {
          id: a.id, name: a.name, role: a.role, color: a.color, hair: a.hair, personality: a.personality,
          x: a.x, y: a.y, facing: a.facing, energy: a.energy, status: a.status, room: this.roomOf(a),
          thought: a.thought, plan: a.plan, lessons: a.lessons, say: a.say?.text ?? null, lastResult: a.lastResult,
          moving: a.current?.type === 'move',
          activity: a.status === 'thinking' ? 'réfléchit…' : a.status === 'reflecting' ? 'médite et tire des leçons…' : a.status === 'busy' ? this.describeIntent(step?.type, step ?? {}, a.queue[0]?.dest ?? a.current?.dest) : 'disponible',
          memory: a.memory.slice(-25), decisions: a.decisions,
        };
      }),
    };
  }

  serialize() {
    return JSON.stringify({
      version: 2, seq: this.seq, time: this.time, missions: this.missions, board: this.board, log: this.log.slice(-150), stats: this.stats,
      agents: this.agents.map((a) => ({ id: a.id, x: a.tx, y: a.ty, energy: a.energy, thought: a.thought, plan: a.plan, lessons: a.lessons, memory: a.memory, lastResult: a.lastResult, decisions: a.decisions })),
    });
  }

  load(saved) {
    try {
      const s = typeof saved === 'string' ? JSON.parse(saved) : saved;
      if (s.version !== 2) return;
      Object.assign(this, { seq: s.seq, time: s.time, missions: s.missions, board: s.board, log: s.log ?? [], stats: { ...this.stats, ...s.stats } });
      for (const sa of s.agents) {
        const a = this.agents.find((x) => x.id === sa.id);
        if (!a) continue;
        Object.assign(a, { x: sa.x, y: sa.y, tx: sa.x, ty: sa.y, energy: sa.energy, thought: sa.thought, plan: sa.plan, lessons: sa.lessons ?? [], memory: sa.memory, lastResult: sa.lastResult, decisions: sa.decisions ?? 0 });
      }
      // Les tâches "en cours" d'agents disparus redeviennent libres
      for (const m of this.missions) for (const t of m.tasks) if (t.assignee && !this.findAgent(t.assignee)) { t.assignee = null; t.status = 'a_faire'; }
    } catch (e) {
      console.warn('Sauvegarde illisible, nouveau monde.', e.message);
    }
  }
}
