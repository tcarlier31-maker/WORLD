import { test } from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../server/world.js';
import { ROOMS, buildMap, buildSolid } from '../server/map.js';
import { findPath } from '../server/pathfind.js';
import { DemoBrain } from '../server/brain-demo.js';

// Fait avancer le monde jusqu'à ce que l'agent ait fini sa file d'actions.
function runUntilIdle(world, agent, maxSeconds = 120) {
  for (let i = 0; i < maxSeconds * 10 && agent.status === 'busy'; i++) world.update(0.1);
}

test('chaque pièce est accessible depuis le hall', () => {
  const solid = buildSolid(buildMap());
  for (const [id, r] of Object.entries(ROOMS)) {
    const path = findPath(solid, ROOMS.hall.spot, r.spot);
    assert.ok(path, `pas de chemin vers ${id}`);
  }
});

test('la mission initiale existe et peut être planifiée puis menée à bien', () => {
  const w = new World();
  assert.equal(w.missions.length, 1);
  const m = w.missions[0];
  const ada = w.findAgent('ada');
  w.applyDecision(ada, { action: 'plan_mission', mission: m.id, tasks: [{ title: 'Étude', kind: 'recherche' }, { title: 'Concept', kind: 'strategie' }] });
  runUntilIdle(w, ada);
  assert.equal(m.tasks.length, 2);
  assert.equal(m.status, 'en_cours');
  assert.equal(w.roomOf(ada), 'reunion');

  const noe = w.findAgent('noé');
  w.applyDecision(noe, { action: 'claim_task', task: m.tasks[0].id });
  runUntilIdle(w, noe);
  assert.equal(m.tasks[0].assignee, 'noe');

  w.applyDecision(noe, { action: 'work_on_task', task: m.tasks[0].id, content: 'Voici une étude des besoins assez longue pour être acceptée par le studio.' });
  runUntilIdle(w, noe);
  assert.equal(w.roomOf(noe), 'biblio');
  assert.equal(m.tasks[0].status, 'en_revue');

  const oskar = w.findAgent('oskar');
  w.applyDecision(oskar, { action: 'review_task', task: m.tasks[0].id, verdict: 'revise', content: 'Ajoute des chiffres.' });
  runUntilIdle(w, oskar);
  assert.equal(m.tasks[0].status, 'en_cours');
  assert.ok(noe.inbox.some((x) => x.text.includes('retravaillée')));

  // Second rendu puis validation
  w.applyDecision(noe, { action: 'work_on_task', task: m.tasks[0].id, content: 'Version 2 avec des chiffres : 60 % des habitants veulent trier mieux.' });
  runUntilIdle(w, noe);
  w.applyDecision(oskar, { action: 'review_task', task: m.tasks[0].id, verdict: 'approve', content: 'Parfait.' });
  runUntilIdle(w, oskar);
  assert.equal(m.tasks[0].status, 'terminee');

  w.applyDecision(ada, { action: 'claim_task', task: m.tasks[1].id });
  runUntilIdle(w, ada);
  w.applyDecision(ada, { action: 'work_on_task', task: m.tasks[1].id, content: 'Le concept : un parcours ludique pour réduire ses déchets semaine après semaine.' });
  runUntilIdle(w, ada);
  w.applyDecision(oskar, { action: 'review_task', task: m.tasks[1].id, verdict: 'approve', content: 'Clair.' });
  runUntilIdle(w, oskar);
  assert.equal(m.status, 'terminee');
});

test('on ne relit pas son propre travail et on ne travaille pas sur la tâche d’un autre', () => {
  const w = new World();
  const m = w.missions[0];
  const ada = w.findAgent('ada');
  w.applyDecision(ada, { action: 'plan_mission', mission: m.id, tasks: [{ title: 'A', kind: 'conception' }] });
  runUntilIdle(w, ada);
  const teo = w.findAgent('teo');
  w.applyDecision(teo, { action: 'work_on_task', task: m.tasks[0].id, content: 'x'.repeat(60) });
  runUntilIdle(w, teo);
  assert.match(teo.lastResult, /ÉCHEC/);
  w.applyDecision(teo, { action: 'claim_task', task: m.tasks[0].id });
  runUntilIdle(w, teo);
  w.applyDecision(teo, { action: 'work_on_task', task: m.tasks[0].id, content: 'x'.repeat(60) });
  runUntilIdle(w, teo);
  w.applyDecision(teo, { action: 'review_task', task: m.tasks[0].id, verdict: 'approve', content: 'ok' });
  runUntilIdle(w, teo);
  assert.match(teo.lastResult, /propre travail/);
});

test('la réflexion met à jour les leçons de l’agent', () => {
  const w = new World();
  const mira = w.findAgent('mira');
  w.applyDecision(mira, { action: 'reflect' });
  runUntilIdle(w, mira);
  assert.equal(mira.status, 'reflecting');
  assert.equal(w.roomOf(mira), 'reflexion');
  w.applyReflection(mira, { insight: 'Je dois demander plus tôt.', lessons: ['Demander tôt', 'Relire'] });
  assert.deepEqual(mira.lessons, ['Demander tôt', 'Relire']);
  assert.equal(mira.status, 'idle');
});

test('les paroles atteignent les collègues proches ou nommés', () => {
  const w = new World();
  const ada = w.findAgent('ada');
  const oskar = w.findAgent('oskar');
  w.say(ada, 'Oskar, tu peux relire ?');
  assert.ok(oskar.inbox.length >= 1);
});

test('sauvegarde et rechargement', () => {
  const w = new World();
  w.announce('Bonjour équipe');
  const w2 = new World({ saved: w.serialize() });
  assert.equal(w2.missions.length, 1);
  assert.equal(w2.board.at(-1).text, 'Bonjour équipe');
});

test('le cerveau démo produit des décisions valides et fait avancer le studio', async () => {
  const w = new World();
  const brain = new DemoBrain();
  for (let round = 0; round < 25; round++) {
    for (const a of w.agents) {
      if (a.status === 'reflecting') { w.applyReflection(a, (await brain.reflect(a)).data); continue; }
      if (a.status !== 'idle') continue;
      const { data } = await brain.decide(a, w.perceive(a), w);
      w.applyDecision(a, data);
    }
    for (let i = 0; i < 150; i++) w.update(0.1);
  }
  const tasks = w.missions.flatMap((m) => m.tasks);
  assert.ok(tasks.length >= 3, 'la mission a été planifiée');
  assert.ok(tasks.some((t) => t.status === 'terminee'), 'au moins une tâche terminée');
});
