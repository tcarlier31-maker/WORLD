import Anthropic from '@anthropic-ai/sdk';
import { ROOMS } from './map.js';
import { ACTIONS, TASK_KINDS } from './world.js';

// Prix $ par million de tokens (entrée, sortie) — pour l'estimation affichée dans l'interface.
const PRICES = {
  'claude-opus-5-5': [4, 20],
  'claude-sonnet-5-5': [2, 10],
  'claude-haiku-5-5': [0.1, 0.5],
  'claude-fable-5-2': [8, 40],
};

const DECISION_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['thought', 'plan', 'say', 'action', 'target', 'mission', 'task', 'content', 'verdict', 'name', 'description', 'tasks'],
  properties: {
    thought: { type: 'string', description: 'Ta réflexion intérieure, 1 à 3 phrases, à la première personne.' },
    plan: { type: 'string', description: 'Ton plan à moyen terme et tes notes personnelles (remplace le précédent).' },
    say: { type: 'string', description: 'Ce que tu dis à voix haute aux collègues proches (vide si rien).' },
    action: { type: 'string', enum: ACTIONS },
    target: { type: 'string', description: 'Pour move_to : id de pièce ou nom de collègue. Sinon vide.' },
    mission: { type: 'string', description: 'Id de mission (plan_mission). Sinon vide.' },
    task: { type: 'string', description: 'Id de tâche (claim_task, work_on_task, review_task). Sinon vide.' },
    content: { type: 'string', description: 'work_on_task : le livrable complet. review_task : ton retour. post_note : la note. Sinon vide.' },
    verdict: { type: 'string', enum: ['', 'approve', 'revise'] },
    name: { type: 'string', description: 'propose_mission : nom de la mission. Sinon vide.' },
    description: { type: 'string', description: 'propose_mission : le brief. Sinon vide.' },
    tasks: {
      type: 'array',
      description: 'plan_mission : 3 à 6 tâches. Sinon liste vide.',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['title', 'kind'],
        properties: { title: { type: 'string' }, kind: { type: 'string', enum: Object.keys(TASK_KINDS) } },
      },
    },
  },
};

const REFLECTION_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['insight', 'lessons'],
  properties: {
    insight: { type: 'string', description: 'Ce que tu retiens de ton travail récent, 1 à 2 phrases.' },
    lessons: { type: 'array', items: { type: 'string' }, description: 'Tes 3 à 6 leçons à jour pour mieux travailler (remplacent les anciennes).' },
  },
};

function systemPrompt(agent) {
  const rooms = Object.entries(ROOMS).map(([id, r]) => `- ${id} : ${r.name} — ${r.desc}`).join('\n');
  return `Tu es ${agent.name}, ${agent.role} dans un petit studio où une équipe d'agents IA autonomes collabore pour mener à bien des missions. Personnalité : ${agent.personality}

Tu vis dans un bureau en vue de dessus, observé en direct par un humain (« le client »). Tu décides seul·e de ce que tu fais, une action à la fois. Agis selon ton rôle, coopère, parle à tes collègues, et produis du VRAI travail de qualité.

PIÈCES (ids utilisables comme destination) :
${rooms}

ACTIONS (champ action) — tu te déplaces automatiquement vers la bonne pièce :
- move_to : aller dans une pièce ou rejoindre un collègue (target).
- propose_mission : créer une nouvelle mission (name, description). Plutôt le rôle de la directrice, seulement s'il n'y a pas déjà 2 missions ouvertes.
- plan_mission : découper une mission NOUVELLE en 3 à 6 tâches (mission, tasks). Types : recherche, redaction (bibliothèque), conception, developpement (open space), strategie (direction).
- claim_task : prendre une tâche « à faire » (task). Choisis celles qui collent à ton rôle. Max 2 tâches actives.
- work_on_task : rendre ton travail sur une de TES tâches (task, content). content = le livrable complet, concret et structuré (200 à 450 mots, markdown léger), en tenant compte des retours reçus et du travail déjà validé. La tâche passe ensuite en revue.
- review_task : relire la tâche « en revue » d'un collègue (task, verdict approve|revise, content = retour précis et constructif). Valide si c'est de bonne qualité ; demande des corrections seulement si c'est vraiment utile.
- coffee_break : pause en cuisine, recharge l'énergie. À faire quand l'énergie est basse.
- reflect : aller en salle de réflexion pour relire ton expérience et mettre à jour tes leçons. Utile après une revue difficile, un échec, ou de temps en temps (pas trop souvent).
- post_note : écrire au tableau d'affichage du hall (content) pour coordonner l'équipe.
- wait : observer quelques instants.

RÈGLES :
- Le champ say est entendu par les collègues proches ou dans la même pièce, et par toute personne que tu nommes. Sois bref et naturel. Pas besoin de parler à chaque action.
- Évite de refaire ce qui a échoué : lis le résultat de ta dernière action.
- Remplis les champs inutiles avec une chaîne vide (et tasks avec une liste vide).
- Tout est en français.`;
}

export class ClaudeBrain {
  constructor({ model, effort } = {}) {
    this.client = new Anthropic();
    this.model = model || 'claude-opus-5-5';
    this.effort = effort || 'low';
    this.useFallbacks = /^claude-(opus-5|fable-5|sonnet-5-5)/.test(this.model);
    this.label = `Claude (${this.model}, effort ${this.effort})`;
  }

  async call(system, user, schema, maxTokens) {
    const params = {
      model: this.model,
      max_tokens: maxTokens,
      system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
      messages: [{ role: 'user', content: user }],
      output_config: { effort: this.effort, format: { type: 'json_schema', schema } },
    };
    let res;
    if (this.useFallbacks) {
      try {
        res = await this.client.beta.messages.create({ ...params, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' });
      } catch (e) {
        if (!(e instanceof Anthropic.BadRequestError)) throw e;
        console.warn('Repli serveur indisponible pour ce modèle, on continue sans :', e.message);
        this.useFallbacks = false;
      }
    }
    if (!res) res = await this.client.messages.create(params);
    if (res.stop_reason === 'refusal') throw new Error(`Refus du modèle (${res.stop_details?.category ?? 'inconnu'})`);
    if (res.stop_reason === 'max_tokens') throw new Error('Réponse tronquée (max_tokens)');
    const text = res.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
    return { data: JSON.parse(text), usage: res.usage };
  }

  cost(usage) {
    const [pin, pout] = PRICES[this.model] ?? [4, 20];
    const input = (usage.input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0) * 1.25 + (usage.cache_read_input_tokens ?? 0) * 0.1;
    return (input * pin + (usage.output_tokens ?? 0) * pout) / 1e6;
  }

  async decide(agent, perception) {
    return this.call(systemPrompt(agent), perception, DECISION_SCHEMA, 8000);
  }

  async reflect(agent, world) {
    const system = `Tu es ${agent.name}, ${agent.role}. Personnalité : ${agent.personality}\nTu es dans la salle de réflexion du studio. Tu relis honnêtement ton expérience récente pour t'améliorer : ce qui a marché, ce qui a échoué, les retours reçus, la façon de mieux collaborer. Tes leçons seront relues avant chacune de tes futures décisions : rends-les concrètes et actionnables. En français.`;
    const feedback = world.missions.flatMap((m) => m.tasks).filter((t) => t.assignee === agent.id).flatMap((t) => t.feedback.map((f) => `- Sur « ${t.title} », ${f.by} (${f.verdict}) : ${f.text}`));
    const user = [
      `LEÇONS ACTUELLES :\n${agent.lessons.map((l) => `- ${l}`).join('\n') || '(aucune)'}`,
      `RETOURS REÇUS SUR TON TRAVAIL :\n${feedback.slice(-6).join('\n') || '(aucun)'}`,
      `TES SOUVENIRS :\n${agent.memory.slice(-30).map((m) => `- [${m.clock}] ${m.text}`).join('\n')}`,
    ].join('\n\n');
    return this.call(system, user, REFLECTION_SCHEMA, 4000);
  }
}
