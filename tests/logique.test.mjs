import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../logique.js';
const S = '2026-12-28', P = '2027-01-04';
const appliquer = (docs, ch) => { docs = structuredClone(docs); for (const { doc, chemin: [a, b], valeur } of ch) { (docs[doc] ||= {})[a] ||= {}; if (valeur === undefined) delete docs[doc][a][b]; else docs[doc][a][b] = valeur; } return docs; };
const l = (docs, k, s = S) => L.construireCourses(docs, s).lignes.find(x => x.cle === k);
const semaine = cases => ({ [S]: { cases } });

test('dates : le dimanche ouvre la semaine suivante', () => {
  assert.equal(L.semaineParDefaut(new Date(2026, 11, 26, 9)), '2026-12-21');
  assert.equal(L.semaineParDefaut(new Date(2026, 11, 27, 9)), S);
  assert.equal(L.semaineParDefaut(new Date(2026, 11, 28, 0, 5)), S);
  assert.equal(L.plusJours('2027-03-22', 7), '2027-03-29');
});
test('lecture des quantités', () => {
  const t = (s, nom, q) => assert.deepEqual(L.lireIngredient(s), { nom, q }, s);
  t('200 g de riz', 'riz', { g: 200 }); t('riz 200g', 'riz', { g: 200 }); t('1,5 L de lait', 'lait', { ml: 1500 });
  t('2 courgettes', 'courgettes', { n: 2 }); t("1 boîte de tomates pelées", 'tomates pelées', { 'boîte': 1 });
  t('chewing-gum', 'chewing-gum', {}); t('½ chou', 'chou', { n: .5 }); t("3 gousses d'ail", 'ail', { gousse: 3 });
  t('2 c. à s. de miel', 'miel', { 'c. à s.': 2 }); t('gruyère', 'gruyère', {}); t('riz (200 g)', 'riz', { g: 200 }); t('6 œufs', 'œufs', { n: 6 });
  t('2 glaces', 'glaces', { n: 2 }); t('2 limes', 'limes', { n: 2 });
  assert.equal(L.lireListe('riz, 1,5 L lait\n- 2 oignons;sel,').length, 4);
});
test('sans doublons, quantités additionnées, produits de base à part', () => {
  const d = semaine({ '0_soir': { nom: 'Chili', ingredients: '600 g de riz, 2 oignons, sel' }, '1_soir': { nom: 'Curry', ingredients: '0,5 kg Riz, oignon, huile d’olive' } });
  const c = L.construireCourses(d, S);
  assert.equal(c.lignes.length, 2); assert.equal(l(d, 'riz').quantite, '1,1 kg'); assert.equal(l(d, 'oignon').quantite, '2');
  assert.deepEqual(c.base, ['sel', 'huile d’olive']);
});
test('restes du lendemain : le soir passe pour 4, aussi du dimanche au lundi', () => {
  const d = { [S]: { cases: { '1_soir': { nom: 'Chili', ingredients: '200 g riz' }, '2_midi': { restes: true }, '6_soir': { nom: 'Dahl', ingredients: '100 g lentilles' } } }, [P]: { cases: { '0_midi': { restes: true } } } };
  assert.equal(l(d, 'riz').quantite, '400 g'); assert.equal(l(d, 'lentille').quantite, '200 g');
  assert.equal(L.nomRepas(d, S, '2_midi'), 'Restes : Chili'); assert.equal(L.nomRepas(d, P, '0_midi'), 'Restes : Dahl');
});
test('changer un repas garde coches et ajouts manuels', () => {
  let d = { ...semaine({ '0_soir': { nom: 'Chili', ingredients: '200 g riz' } }), articles: { liste: { 'chewing gum': { nom: 'chewing-gum', q: {} } } } };
  d = appliquer(d, L.actionCocher(l(d, 'riz')));
  assert.equal(l(d, 'riz').fait, true);
  const sans = appliquer(d, [{ doc: S, chemin: ['cases', '0_soir'], valeur: undefined }]);
  assert.equal(l(sans, 'riz').fait, true); assert.ok(l(sans, 'chewing gum'));
  const plus = appliquer(d, [{ doc: S, chemin: ['cases', '1_soir'], valeur: { nom: 'Curry', ingredients: '300 g riz' } }]);
  assert.equal(l(plus, 'riz').fait, true); assert.equal(l(plus, 'riz').alerte, 'Il en faut encore 300 g');
});
test('vider : disparaît, puis seul le manque revient', () => {
  let d = { ...semaine({ '0_soir': { nom: 'Chili', ingredients: '200 g riz' } }), articles: { liste: { eponge: { nom: 'éponges', q: {}, coche: true }, savon: { nom: 'savon', q: {} } } } };
  d = appliquer(d, L.actionCocher(l(d, 'riz')));
  d = appliquer(d, L.actionViderCoches(d));
  assert.deepEqual(L.construireCourses(d, S).lignes.map(x => x.cle), ['savon']);
  d = appliquer(d, [{ doc: S, chemin: ['cases', '1_soir'], valeur: { nom: 'Curry', ingredients: '300 g riz' } }]);
  assert.equal(l(d, 'riz').quantite, '300 g'); assert.equal(l(d, 'riz').fait, false);
  assert.deepEqual(l(d, 'riz').detail, ['Chili (28/12) : 200 g', 'Curry (29/12) : 300 g', 'Déjà acheté : 200 g']);
  d = appliquer(d, L.actionCocher(l(d, 'riz'))); assert.equal(l(d, 'riz').fait, true);
  d = appliquer(d, L.actionCocher(l(d, 'riz'))); assert.equal(l(d, 'riz').quantite, '300 g');
});
test('ajout manuel et ingrédient identiques : une seule ligne', () => {
  let d = { ...semaine({ '0_soir': { nom: 'Chili', ingredients: '2 tomates' } }), articles: { liste: { tomate: { nom: 'tomate', q: { n: 1 } } } } };
  assert.equal(l(d, 'tomate').quantite, '3');
  d = appliquer(d, L.actionCocher(l(d, 'tomate')));
  assert.equal(l(d, 'tomate').fait, true); assert.equal(d.articles.liste.tomate.coche, true);
});
test('rayons', () => {
  const t = (n, r, q) => assert.equal(L.rayonDe(n, q), r, n);
  t('Sauce soja', 'Épicerie'); t('chewing-gum', 'Épicerie'); t('pommes de terre', 'Fruits et légumes'); t('petits pois surgelés', 'Surgelés'); t('petits pois', 'Fruits et légumes');
  t('lait de coco', 'Épicerie'); t('pâte brisée', 'Épicerie'); t('pâtes', 'Épicerie'); t('papier toilette', 'Maison'); t('blanc de poulet', 'Viande, poisson et œufs'); t('noix', 'Épicerie');
  t('tomates', 'Épicerie', { 'boîte': 1 }); t('jus d’orange', 'Boissons'); t('truc inconnu', 'Autres'); t('6 œufs', 'Viande, poisson et œufs'); t('yaourts', 'Produits laitiers'); t('crème fraîche', 'Produits laitiers'); t('fromage râpé', 'Produits laitiers'); t('tofu', 'Épicerie'); t('raviolis', 'Épicerie'); t('lait d’avoine', 'Boissons'); t('maïs', 'Fruits et légumes'); t('pois chiches', 'Épicerie');
  assert.equal(L.rayonDe('truc', {}, { truc: 'Viande et poisson' }), 'Viande, poisson et œufs');
  assert.equal(L.rayonDe('truc', {}, { truc: 'Frais' }), 'Épicerie');
  assert.equal(L.rayonDe('riz', {}, { riz: 'Inconnu' }), 'Épicerie');
});
test('détail de la quantité par plat', () => {
  const d = { [S]: { cases: { '0_soir': { nom: 'Chili', ingredients: '200 g riz' }, '1_midi': { restes: true }, '2_soir': { nom: 'Curry', ingredients: '150 g riz, sel' }, '3_soir': { nom: 'Dahl', ingredients: 'riz' }, '4_soir': { nom: 'curry', ingredients: '150 g riz' } } }, articles: { liste: { riz: { nom: 'riz', q: { g: 100 } } } } };
  assert.deepEqual(l(d, 'riz').detail, ['Chili (28/12), pour 4 : 400 g', 'Curry (30/12, 1/1) : 300 g', 'Dahl (31/12)', 'Ajouté à la main : 100 g']);
  assert.equal(l(d, 'riz').quantite, '800 g');
});
test('repas sans ingrédients : signalés, sauf restes, resto et jours passés', () => {
  const d = semaine({ '0_soir': { nom: 'Passé' }, '2_midi': { restes: true }, '3_midi': { nom: 'Resto' }, '4_midi': { nom: 'Restes voir maison' }, '4_soir': { nom: 'Pâtes bolo' }, '5_midi': { nom: 'Pancake', ingredients: '1 courgette' } });
  assert.deepEqual(L.repasSansIngredients(d, S, '2026-12-29'), [{ semaine: S, case: '4_soir', nom: 'Pâtes bolo', quand: 'vendredi 1/1' }]);
});
test('toutes les semaines à venir dans une seule liste, pas les passées', () => {
  let d = { '2026-12-21': { cases: { '0_soir': { nom: 'Vieux', ingredients: 'navet' } } }, [S]: { cases: { '4_soir': { nom: 'Chili', ingredients: '200 g riz' } } }, [P]: { cases: { '2_soir': { nom: 'Curry', ingredients: '300 g riz, saumon' } } } };
  assert.deepEqual(L.construireCourses(d, S).lignes.map(x => x.cle), ['saumon', 'riz']);
  assert.equal(l(d, 'riz').quantite, '500 g');
  assert.deepEqual(l(d, 'riz').detail, ['Chili (1/1) : 200 g', 'Curry (6/1) : 300 g']);
  d = appliquer(d, L.actionCocher(l(d, 'riz')));
  assert.equal(l(d, 'riz').fait, true); assert.equal(l(d, 'riz').quantite, '500 g');
  assert.equal(l(d, 'riz', P).fait, true);
  const decoche = appliquer(d, L.actionCocher(l(d, 'riz')));
  assert.equal(l(decoche, 'riz').quantite, '500 g'); assert.equal(l(decoche, 'riz').fait, false);
});
test('coché puis plat ajouté une autre semaine : la coche reste, avec une alerte', () => {
  let d = semaine({ '0_soir': { nom: 'Chili', ingredients: 'riz' } });
  d = appliquer(d, L.actionCocher(l(d, 'riz')));
  d = appliquer(d, [{ doc: P, chemin: ['cases', '0_soir'], valeur: { nom: 'Curry', ingredients: 'riz' } }]);
  assert.equal(l(d, 'riz').fait, true); assert.equal(l(d, 'riz').alerte, 'Il en faut pour un autre repas');
  d = appliquer(d, L.actionViderCoches(d));
  assert.equal(l(d, 'riz').fait, false); assert.deepEqual(l(d, 'riz').detail, ['Curry (4/1)']);
});
test('sans quantité : un nouveau plat fait revenir un ingrédient déjà vidé', () => {
  let d = semaine({ '0_soir': { nom: 'Chili', ingredients: 'tomates' } });
  d = appliquer(d, L.actionCocher(l(d, 'tomate'))); d = appliquer(d, L.actionViderCoches(d));
  assert.equal(l(d, 'tomate'), undefined);
  d = appliquer(d, [{ doc: S, chemin: ['cases', '4_soir'], valeur: { nom: 'Bolo', ingredients: 'tomates' } }]);
  assert.equal(l(d, 'tomate').fait, false);
});
test('mardi matin : efface ce qui a été coché avant, garde le reste', () => {
  const h = (j, x) => new Date(2026, 11, j, x), m = h(29, 5).getTime();
  assert.equal(L.dernierMardi(h(29, 8)), m); assert.equal(L.dernierMardi(h(29, 5)), m); assert.equal(L.dernierMardi(new Date(2027, 0, 4, 23)), m);
  assert.equal(L.dernierMardi(h(29, 4)), h(22, 5).getTime()); assert.equal(L.dernierMardi(h(28, 12)), h(22, 5).getTime());
  let d = { ...semaine({ '4_soir': { nom: 'Chili', ingredients: 'riz, saumon, tomates' } }), articles: { liste: { savon: { nom: 'savon', q: {} }, eponge: { nom: 'éponges', q: {} } } } };
  d = appliquer(d, L.actionCocher(l(d, 'riz'), h(28, 10).getTime())); d = appliquer(d, L.actionCocher(l(d, 'savon'), h(28, 10).getTime()));
  d = appliquer(d, L.actionCocher(l(d, 'tomate'), h(29, 9).getTime()));
  assert.equal(L.actionViderCoches(d, L.dernierMardi(h(28, 23))).length, 0);
  d = appliquer(d, L.actionViderCoches(d, L.dernierMardi(h(29, 10))));
  assert.deepEqual(L.construireCourses(d, S).lignes.map(x => [x.cle, x.fait]), [['tomate', true], ['saumon', false], ['eponge', false]]);
  assert.equal(L.actionViderCoches(d, L.dernierMardi(h(29, 10))).length, 0);
});
test('propose-moi : le plus ancien d’abord, jamais à moins d’une semaine, récents non cochés', () => {
  const M = new Date(2027, 0, 10, 10), N = '2027-01-11';
  const d = { '2026-12-07': { cases: { '0_soir': { nom: 'Ancien', ingredients: 'riz' }, '1_soir': { nom: 'Resto' } } }, '2026-12-21': { cases: { '0_soir': { nom: 'Moyen' } } }, [P]: { cases: { '0_soir': { nom: 'Récent' }, '6_soir': { nom: 'Hier' } } }, [N]: { cases: { '3_soir': { nom: 'Prévu' } } } };
  const x = L.proposer(d, N, M);
  assert.equal(x.length, 13); assert.equal(x[0].plat.nom, 'Ancien'); assert.equal(x[0].plat.ingredients, 'riz'); assert.equal(x[1].plat.nom, 'Moyen');
  const noms = x.filter(y => y.plat).map(y => y.plat.nom);
  assert.equal(new Set(noms).size, noms.length); assert.ok(!noms.includes('Prévu') && !noms.includes('Resto'));
  assert.ok(x.filter(y => y.plat?.nom === 'Hier').every(y => y.date === '2027-01-17'));
  const rec = x.find(y => y.plat?.nom === 'Récent'); assert.equal(rec.oui, false); assert.equal(rec.plat.proche, '2027-01-04');
});
test('propose-moi : idées, restes en gamelle, heures passées', () => {
  const N = '2027-01-11', idees = L.lireIdees('Curry : riz, 2 oignons\n- Quiche\n\n');
  assert.deepEqual(idees, [{ nom: 'Curry', ingredients: 'riz, 2 oignons' }, { nom: 'Quiche' }]);
  const d = { plats: { liste: Object.fromEntries(idees.map(p => [L.cle(p.nom), p])) }, [N]: { cases: { '1_soir': { nom: 'Chili' }, '4_soir': { nom: 'Resto' } } } };
  const x = L.proposer(d, N, new Date(2027, 0, 12, 15));
  assert.equal(x[0].case, '2_midi'); assert.equal(x[0].restes, true);
  assert.ok(!x.find(y => y.case === '5_midi').restes);
  assert.deepEqual(x.filter(y => y.plat).map(y => y.plat.nom).sort(), ['Curry', 'Quiche']);
});
test('propose-moi se met à jour au fil des semaines', () => {
  const avec = { '2027-01-04': { cases: { '0_soir': { nom: 'Chili' } } }, '2027-01-11': { cases: { '0_soir': { nom: 'Ramen', ingredients: 'nouilles' } } } };
  const le = (docs, s) => L.proposer(docs, s, new Date(2027, 0, 10, 10)).filter(x => x.oui && x.plat).map(x => x.plat.nom);
  assert.deepEqual(le(avec, '2027-01-25'), ['Chili', 'Ramen']);
  // Chili remangé entre-temps : il passe derrière ; un nouveau repas noté entre dans les suggestions.
  const apres = { ...avec, '2027-01-18': { cases: { '0_soir': { nom: 'Chili' }, '1_soir': { nom: 'Quiche' } } } };
  assert.deepEqual(le(apres, '2027-02-08'), ['Ramen', 'Chili', 'Quiche']);
});
