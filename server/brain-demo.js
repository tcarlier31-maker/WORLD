// Cerveau "démo" : des règles simples, sans IA, pour voir le monde tourner gratuitement.
// Le vrai comportement autonome vient du cerveau Claude (voir brain-claude.js).

const ROLE_KINDS = {
  ada: ['strategie'],
  noe: ['recherche'],
  teo: ['developpement', 'conception'],
  mira: ['conception'],
  lina: ['redaction', 'recherche'],
  oskar: [],
};

const PLAN_TEMPLATE = [
  { title: 'Étudier les besoins des utilisateurs', kind: 'recherche' },
  { title: 'Définir le concept et les fonctionnalités clés', kind: 'strategie' },
  { title: 'Décrire les écrans principaux', kind: 'conception' },
  { title: 'Rédiger un plan technique simple', kind: 'developpement' },
  { title: 'Écrire le texte de présentation', kind: 'redaction' },
];

const IDEAS = [
  ['Atelier Mémoire', 'Concevoir un petit guide pour aider l’équipe à garder une mémoire partagée de ses décisions.'],
  ['Jardin de Quartier', 'Imaginer une plateforme pour organiser des jardins partagés dans un quartier.'],
  ['Lecture Facile', 'Concevoir un outil qui reformule des textes administratifs en langage simple.'],
];

const CHATTER = [
  'Quelqu’un a besoin d’un coup de main ?',
  'Je m’occupe de ça, je vous tiens au courant.',
  'Bonne idée, on avance bien !',
  'Je relis ça dès que possible.',
  'Petite pause, je reviens vite.',
];

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const empty = { thought: '', plan: '', say: '', action: 'wait', target: '', mission: '', task: '', content: '', verdict: '', name: '', description: '', tasks: [] };

function fakeContent(agent, task, mission) {
  const v = task.versions + 1;
  return `## ${task.title}\n\n*(Contenu de démonstration, version ${v}, par ${agent.name} — branchez une clé API pour du vrai travail.)*\n\n` +
    `**Contexte** : mission « ${mission.title} ».\n\n` +
    `- Point clé 1 : clarifier pour qui on travaille et pourquoi.\n- Point clé 2 : proposer une solution simple et testable.\n- Point clé 3 : lister les prochaines étapes.\n\n` +
    (task.feedback.length ? `**Corrections apportées** : ${task.feedback.at(-1).text}\n` : '');
}

export class DemoBrain {
  constructor() { this.label = 'Démo (sans IA)'; }

  async decide(agent, _perception, world) {
    await new Promise((r) => setTimeout(r, 400 + Math.random() * 900));
    const d = { ...empty, tasks: [] };
    const all = world.missions.flatMap((m) => m.tasks.map((t) => ({ t, m })));
    const mine = all.filter(({ t }) => t.assignee === agent.id && t.status === 'en_cours');
    const toReview = all.filter(({ t }) => t.status === 'en_revue' && t.assignee !== agent.id);
    const free = all.filter(({ t }) => t.status === 'a_faire');
    const fresh = world.missions.find((m) => m.status === 'nouvelle');

    if (agent.inbox.length && Math.random() < 0.4) d.say = pick(CHATTER);

    if (agent.energy < 30) {
      return { data: { ...d, action: 'coffee_break', thought: 'Je fatigue, un café me fera du bien.' } };
    }
    if (agent.decisions > 0 && agent.decisions % 14 === 0) {
      return { data: { ...d, action: 'reflect', thought: 'Je vais prendre du recul sur ma façon de travailler.' } };
    }
    if (agent.id === 'ada' && fresh) {
      return { data: { ...d, action: 'plan_mission', mission: fresh.id, tasks: PLAN_TEMPLATE, say: `Je découpe la mission ${fresh.title}, venez voir le tableau !`, thought: 'Il faut structurer ce travail avant de commencer.' } };
    }
    if (agent.id === 'ada' && !world.missions.some((m) => m.status !== 'terminee')) {
      const [name, description] = IDEAS.find(([n]) => !world.missions.some((m) => m.title === n)) ?? pick(IDEAS);
      return { data: { ...d, action: 'propose_mission', name, description, thought: 'L’équipe est disponible, lançons un nouveau projet.' } };
    }
    if (toReview.length && (agent.id === 'oskar' || Math.random() < 0.25)) {
      const { t } = toReview[0];
      const ok = t.versions >= 2 || Math.random() < 0.6;
      return { data: { ...d, action: 'review_task', task: t.id, verdict: ok ? 'approve' : 'revise', content: ok ? 'Clair et complet, bravo.' : 'Ajoute un exemple concret et précise les priorités.', thought: `Je relis le travail sur « ${t.title} ».` } };
    }
    if (mine.length) {
      const { t, m } = mine[0];
      return { data: { ...d, action: 'work_on_task', task: t.id, content: fakeContent(agent, t, m), thought: `Je m’attaque à « ${t.title} ».` } };
    }
    const wanted = free.find(({ t }) => ROLE_KINDS[agent.id]?.includes(t.kind)) ?? (Math.random() < 0.3 ? free[0] : null);
    if (wanted) {
      return { data: { ...d, action: 'claim_task', task: wanted.t.id, say: `Je prends « ${wanted.t.title} ».`, thought: 'Cette tâche correspond à mes compétences.' } };
    }
    if (Math.random() < 0.15) {
      return { data: { ...d, action: 'post_note', content: `${agent.name} : je suis disponible pour aider.`, thought: 'Je signale ma disponibilité.' } };
    }
    if (Math.random() < 0.3) {
      return { data: { ...d, action: 'move_to', target: pick(['hall', 'cuisine', 'reunion', agent.desk]), thought: 'Je fais un tour pour voir où en sont les autres.' } };
    }
    return { data: { ...d, action: 'wait', thought: 'J’observe ce que font les autres.' } };
  }

  async reflect(agent) {
    await new Promise((r) => setTimeout(r, 800));
    return {
      data: {
        insight: 'Je dois annoncer plus tôt ce que je fais pour éviter les doublons.',
        lessons: ['Annoncer ses tâches à voix haute.', 'Relire les retours avant de rendre une nouvelle version.', 'Faire une pause avant d’être épuisé·e.'],
      },
    };
  }
}
