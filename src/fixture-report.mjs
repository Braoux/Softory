// A display-only projection over four separate, internally produced fixtures.
// It neither accepts mission data from the CLI nor verifies operational evidence.
const fail = () => { throw new Error('inconsistent fixture report'); };
const need = condition => { if (!condition) fail(); };
const units = n => Number.isSafeInteger(n) && n >= 0;
const budget = b => {
  need(b && units(b.limit) && units(b.spent) && units(b.reserved) &&
    b.spent <= b.limit && b.reserved <= b.limit - b.spent);
  return [b.limit, b.spent, b.reserved].join(' / ');
};
const known = (value, values) => { need(values.includes(value)); return value; };
const status = (r, key, value) => need(r?.[key] === value);
const base = (r, name) => need(r && r.mode === 'simulation' &&
  r.operational === false && r.externalEffects === 0 && r.scenario === name);
const hex = n => typeof n === 'string' && /^[a-f0-9]{64}$/u.test(n);

function scenario(r, nominal) {
  base(r, nominal ? 'nominal' : 'refused');
  const p = r.plan;
  need(p?.type === 'fixture:team-proposal' && p.executed === false && p.operational === false &&
    Array.isArray(p.team) && p.team.length === 3 && units(p.cap) && units(p.proposedUnits) &&
    p.proposedUnits <= p.cap && p.cap <= r.budget?.limit);
  const roles = p.team.map(a => known(a?.role, ['implementer', 'tester', 'verifier']));
  need(new Set(roles).size === 3 && p.team.every(a => units(a.units) && typeof a.agentId === 'string') &&
    new Set(p.team.map(a => a.agentId)).size === 3 &&
    p.team.reduce((sum, a) => sum + a.units, 0) === p.proposedUnits);
  const b = budget(r.budget);
  status(r.consent, 'status', nominal ? 'granted' : 'refused');
  const pub = r.publication;
  status(pub, 'initial', nominal ? 'recorded' : 'not-attempted');
  status(pub, 'observed', nominal ? 'recorded' : 'not-attempted');
  status(pub, 'count', nominal ? 1 : 0);
  if (nominal) {
    need(hex(r.planDigest) && pub.receipt?.kind === 'fixture:synthetic-pr' &&
      pub.receipt.fixtureOnly === true && pub.receipt.githubCreated === false &&
      pub.receipt.verifiedDigest === r.planDigest && pub.receipt.base === r.discoveryRevision &&
      r.discoveryRevision === 'fixture:r1' && r.budget.reserved === 0 && r.budget.spent <= p.cap);
  } else {
    need(pub.receipt === null && r.budget.spent === 0 && r.budget.reserved === 0);
  }
  return [
    nominal ? '## 1. Parcours nominal (scénario nominal)' : '## 2. Refus du mandat (scénario refused)',
    '- Équipe proposée : réalisation, test, vérification ; exécutée : non.',
    '- Proposition : ' + p.proposedUnits + ' / plafond ' + p.cap + ' unités fictives.',
    '- Consentement de fixture : ' + (nominal ? 'accordé' : 'refusé') + '.',
    '- Budget (limite / consommé / réservé) : ' + b + '.',
    nominal ? '- Révision fictive : fixture:r1 ; empreinte du candidat fictif : ' + r.planDigest + '.'
      : '- Aucune empreinte de candidat affichée dans cette réponse.',
    nominal ? '- Reçu synthétique observé : 1 (aucune PR GitHub créée).'
      : '- Publication non tentée ; reçu synthétique : 0.',
  ];
}

function interruption(r) {
  base(r, 'stop-after-unknown');
  status(r, 'consent', 'granted');
  status(r, 'phase', 'suspended');
  status(r, 'quarantined', true);
  status(r, 'receipts', 0);
  const b = budget(r.budget);
  need(r.budget.reserved > 0 && r.budget.spent === 0 &&
    Array.isArray(r.journal) && r.journal.length > 0 &&
    r.journal.every((entry, i) => entry?.sequence === i + 1));
  const unknown = r.journal.find(e => e?.event === 'departure-declared-uncertain');
  const last = r.journal.at(-1);
  need(unknown && last?.phase === r.phase && last.receipts === r.receipts &&
    last.quarantined === r.quarantined && budget(last.budget) === b);
  for (const k of ['crossMission', 'oldPlan', 'freshPlan', 'freshDeparture', 'oldPublication', 'freshPublication'])
    status(r.checks, k, 'refused');
  return ['## 3. Interruption (scénario stop-after-unknown)',
    '- Émission déclarée incertaine dans le journal ; mission suspendue, publication en quarantaine.',
    '- Budget (limite / consommé / réservé) : ' + b + '.',
    '- Reçus synthétiques : 0 ; cela ne prouve pas une absence d’effet externe réel.',
    '- Anciennes et nouvelles actions refusées dans cette fixture. Aucune reprise montrée ici.',
  ];
}

function view(v, phase, evidence) {
  status(v, 'phase', phase);
  status(v, 'evidence', evidence);
  need(units(v.version));
  return 'version ' + v.version + ', état ' + (phase === 'active' ? 'actif' : 'arrêté') +
    ', budget ' + budget(v.budget) + ', comptabilité ' + (evidence === 'unknown' ? 'incertaine' : 'rapprochée');
}

function lifecycle(r) {
  base(r, 'lifecycle');
  const initial = view(r.initial, 'active', 'unknown');
  const stopped = view(r.after, 'stopped', 'unknown');
  const final = view(r.final, 'active', 'reconciled');
  need(r.initial.version < r.after.version && r.after.version < r.final.version &&
    r.initial.budget.limit === r.after.budget.limit && r.after.budget.limit === r.final.budget.limit &&
    r.initial.budget.spent === r.after.budget.spent &&
    r.initial.budget.reserved === r.after.budget.reserved &&
    r.after.budget.reserved > 0 && r.final.budget.reserved === 0 &&
    r.final.budget.spent >= r.after.budget.spent &&
    r.final.budget.spent - r.after.budget.spent <= r.after.budget.reserved);
  for (const k of ['oldSession', 'prematureResume', 'unresolvedResume', 'staleResume'])
    status(r, k, 'refused');
  for (const k of ['stop', 'resume']) status(r, k, 'control-recorded');
  status(r, 'readerReconnect', 'connected');
  return ['## 4. Supervision et reprise (scénario lifecycle distinct)',
    '- Avant arrêt : ' + initial + '.',
    '- Après arrêt et reconnexion : ' + stopped + '.',
    '- Ancienne session, reprise prématurée, incertaine et périmée : refusées.',
    '- Après rapprochement interne et reprise logique : ' + final + '.',
    '- Cette fixture séparée ne reprend pas la mission du scénario 3 et ne prouve aucune clôture réelle.'];
}

export function renderFixtureReport(results) {
  need(Array.isArray(results) && results.length === 4);
  return ['# Softory — rapport local de démonstration',
    '**SIMULATION — DONNÉES FABRIQUÉES — NON OPÉRATIONNELLE**',
    'Quatre exercices indépendants sur données de fixture. Les valeurs sont des unités synthétiques, jamais des euros. Les résultats ci-dessous sont produits localement, pas des preuves indépendantes du rapporteur.',
    '', ...scenario(results[0], true), '', ...scenario(results[1], false),
    '', ...interruption(results[2]), '', ...lifecycle(results[3]),
    '', '## Limites',
    '- Aucun fournisseur, compte, dépôt client, PR réelle, écriture externe, fusion ou déploiement par ces exercices.',
    '- Aucune preuve d’isolation opérationnelle, d’identité authentifiée ou de persistance réelle.',
    '- Aucun des 50 états opérationnels du registre n’est promu. Le dossier ne satisfait pas les scénarios réels attendus par #17.'
  ].join('\n');
}
