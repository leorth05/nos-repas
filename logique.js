// Calculs purs : dates, lecture des ingrédients, liste de courses. Aucun accès à l'écran ni au réseau.

export const JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
export const MOMENTS = ['midi', 'soir'];
export const RAYONS = ['Fruits et légumes', 'Viande, poisson et œufs', 'Produits laitiers', 'Épicerie', 'Surgelés', 'Boissons', 'Maison', 'Autres'];

/* ---------- Dates (toujours en heure locale) ---------- */
export const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const depuisIso = s => { const [a, m, j] = s.split('-').map(Number); return new Date(a, m - 1, j, 12); };
export const plusJours = (s, n) => { const d = depuisIso(s); d.setDate(d.getDate() + n); return iso(d); };
export const lundiDe = d => { const x = new Date(d); x.setHours(12, 0, 0, 0); x.setDate(x.getDate() - (x.getDay() + 6) % 7); return iso(x); };
// Le dimanche, on prépare la semaine qui commence le lendemain.
export const semaineParDefaut = d => d.getDay() === 0 ? plusJours(lundiDe(d), 7) : lundiDe(d);

/* ---------- Cases : « j_moment », j de 0 (lundi) à 6 ---------- */
export const nomCase = c => { const [j, m] = c.split('_'); return `${JOURS[j]} ${m}`; };
export const gamelleParDefaut = c => c === '2_midi' || c === '5_midi';
export const estGamelle = (c, repas) => repas?.gamelle ?? gamelleParDefaut(c);
export function veille(semaine, c) {
  const j = Number(c.split('_')[0]);
  return j ? { semaine, case: `${j - 1}_soir` } : { semaine: plusJours(semaine, -7), case: '6_soir' };
}
export const lireCase = (docs, semaine, c) => docs[semaine]?.cases?.[c];
export function nomRepas(docs, semaine, c) {
  const r = lireCase(docs, semaine, c);
  if (!r) return '';
  if (!r.restes) return r.nom || '';
  const v = veille(semaine, c), s = lireCase(docs, v.semaine, v.case);
  return s && !s.restes && s.nom ? `Restes : ${s.nom}` : 'Restes de la veille';
}
// Un soir dont les restes servent le lendemain midi se cuisine pour 4.
export function enDouble(docs, semaine, c) {
  const [j, m] = c.split('_').map((x, i) => i ? x : Number(x));
  if (m !== 'soir') return false;
  const s = j === 6 ? plusJours(semaine, 7) : semaine;
  return !!lireCase(docs, s, `${(j + 1) % 7}_midi`)?.restes;
}

/* ---------- Texte et quantités ---------- */
export const sansAccent = s => s.toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
// Clé de dédoublonnage : « Tomates » et « tomate » donnent la même, « pâte » et « pâtes » restent distinctes.
export const cle = s => sansAccent(s).replace(/[^a-z0-9]+/g, ' ').trim().split(' ')
  .map(m => m.length > 3 && m !== 'pates' ? m.replace(/[sx]$/, '') : m).join(' ');

const UNITES = [
  ['kg|kilos?', 'g', 1000], ['g|gr|grammes?', 'g', 1],
  ['ml', 'ml', 1], ['cl', 'ml', 10], ['dl', 'ml', 100], ['l|litres?', 'ml', 1000],
  ['c\\.? ?[aà] ?s\\.?|cuill[eè]res? [aà] soupe', 'c. à s.', 1], ['c\\.? ?[aà] ?c\\.?|cuill[eè]res? [aà] caf[eé]', 'c. à c.', 1],
  ...['boîte', 'sachet', 'paquet', 'tranche', 'gousse', 'pot', 'brique', 'bouteille', 'botte', 'barquette', 'filet', 'rouleau', 'pack']
    .map(u => [u.replace('î', '[iî]') + '[sx]?', u, 1]),
];
const NB = '(\\d+(?:[.,]\\d+)?(?:/\\d+)?|[½¼¾])';
const UN = '(' + UNITES.map(u => u[0]).join('|') + ')';
const AVANT = new RegExp(`^${NB}\\s*(?:x\\s+)?(?:${UN}(?=\\s|$))?\\s*(?:de\\s+|d['’]\\s*|du\\s+|des\\s+)?(.+)$`, 'i');
const APRES = new RegExp(`^(.+?)\\s*(?:[:(]\\s*|\\s|\\sx\\s*)${NB}\\s*${UN}?\\)?$`, 'i');
const nombre = s => ({ '½': .5, '¼': .25, '¾': .75 })[s] ?? (s.includes('/') ? s.split('/').reduce((a, b) => a / b) : parseFloat(s.replace(',', '.')));

export function lireIngredient(texte) {
  const t = texte.trim().replace(/\s+/g, ' ');
  let nb, un, nom, m;
  if ((m = t.match(AVANT))) [, nb, un, nom] = m;
  else if ((m = t.match(APRES))) [, nom, nb, un] = m;
  const v = nb && nombre(nb);
  if (!nom || !cle(nom) || !(v > 0) || !isFinite(v)) return { nom: t, q: {} };
  const u = un && UNITES.find(x => new RegExp(`^(?:${x[0]})$`, 'i').test(un));
  return { nom: nom.trim(), q: { [u ? u[1] : 'n']: v * (u ? u[2] : 1) } };
}
// Virgule, point-virgule ou retour à la ligne séparent ; « 1,5 L » reste entier.
export const lireListe = texte => (texte || '').replace(/(\d),(?=\d)/g, '$1.').split(/[\n;,]/).map(s => s.replace(/^[\s•*–-]+/, '').trim()).filter(s => cle(s)).map(lireIngredient);

const fr = n => String(Math.round(n * 100) / 100).replace('.', ',');
export function ecrireQuantite(q) {
  return Object.entries(q).filter(([, v]) => v > 0.001).map(([u, v]) => {
    if (u === 'n') return fr(v);
    if (u === 'g') return v >= 1000 ? `${fr(v / 1000)} kg` : `${fr(v)} g`;
    if (u === 'ml') return v >= 1000 ? `${fr(v / 1000)} L` : v >= 10 ? `${fr(v / 10)} cl` : `${fr(v)} ml`;
    if (u.startsWith('c.')) return `${fr(v)} ${u}`;
    return `${fr(v)} ${u}${v >= 2 ? (u === 'rouleau' ? 'x' : 's') : ''}`;
  }).join(' + ');
}
const somme = (a, b, k = 1) => { const r = { ...a }; for (const u in b) r[u] = (r[u] || 0) + b[u] * k; return r; };
const manque = (besoin, achete) => Object.fromEntries(Object.entries(besoin).map(([u, v]) => [u, v - (achete?.[u] || 0)]).filter(([, v]) => v > 0.001));

/* ---------- Rayons ---------- */
const MOTS = {
  'Fruits et légumes': 'pomme de terre,patate,patate douce,carotte,courgette,aubergine,poivron,tomate,tomate cerise,oignon,echalote,ail,salade,laitue,roquette,mache,epinard,brocoli,chou,chou fleur,poireau,champignon,concombre,avocat,haricot vert,petit pois,radi,betterave,navet,celeri,fenouil,courge,butternut,potiron,potimarron,citrouille,endive,asperge,artichaut,mai,gingembre,persil,basilic,coriandre,menthe,ciboulette,aneth,thym frai,pomme,poire,banane,orange,citron,citron vert,clementine,mandarine,kiwi,raisin,fraise,framboise,myrtille,peche,abricot,nectarine,melon,pasteque,ananas,mangue,cerise,prune,grenade,pamplemousse,fruit,legume,crudite',
  'Viande, poisson et œufs': 'oeuf,poulet,boeuf,porc,veau,agneau,dinde,canard,lapin,steak,steak hache,viande,viande hachee,escalope,cote,cotelette,saucisse,merguez,chipolata,roti,jambon,lardon,bacon,chorizo,saucisson,poisson,saumon,cabillaud,colin,truite,dorade,bar,crevette,moule,calamar,filet mignon,aiguillette,cordon bleu,charcuterie,coppa,mortadelle',
  'Produits laitiers': 'lait,beurre,creme,creme fraiche,creme liquide,yaourt,yogourt,fromage,fromage rape,fromage blanc,skyr,mozzarella,emmental,gruyere,comte,parmesan,feta,chevre,ricotta,mascarpone,burrata,camembert,raclette,reblochon,cheddar,halloumi,dessert,saint moret,boursin,petit suisse,margarine',
  'Épicerie': 'pate brisee,pate feuilletee,pate a pizza,pate sablee,tofu,gnocchi,ravioli,tortellini,houmou,riz,pates,spaghetti,penne,coquillette,tagliatelle,lasagne,nouille,semoule,quinoa,boulgour,ble,lentille,poi chiche,haricot rouge,haricot blanc,farine,sucre,levure,sauce,sauce soja,sauce tomate,coulis de tomate,puree de tomate,concentre de tomate,tomate pelee,tomate concassee,lait de coco,creme de coco,bouillon,bouillon de poulet,bouillon de boeuf,bouillon de legume,moutarde,ketchup,mayonnaise,vinaigre,miel,confiture,compote,chocolat,biscuit,gateau,cereale,muesli,avoine,flocon d avoine,pain,pain de mie,baguette,brioche,tortilla,wrap,burger,pain burger,pain pita,galette,mai en boite,thon,sardine,olive,cornichon,capre,pesto,chewing gum,bonbon,chip,cacahuete,noix,amande,noisette,beurre de cacahuete,puree mousseline,soupe,cafe,the,tisane,maizena,chapelure,crouton,barre,fruit sec,raisin sec,datte,vermicelle,galette de riz',
  'Surgelés': 'surgele,glace,sorbet,frite,glacon,nugget,poisson pane',
  'Boissons': 'eau,eau gazeuse,jus,jus d orange,jus de pomme,jus de citron,coca,soda,limonade,biere,vin,vin blanc,vin rouge,sirop,ice tea,the glace,boisson,lait d avoine,lait d amande,cidre,champagne',
  'Maison': 'papier toilette,essuie tout,sopalin,mouchoir,lessive,adoucissant,liquide vaisselle,pastille lave vaisselle,eponge,sac poubelle,savon,gel douche,shampoing,shampooing,dentifrice,brosse a dent,deodorant,coton,javel,nettoyant,papier cuisson,papier alu,aluminium,film alimentaire,pile,ampoule,rasoir,serviette hygienique,tampon,croquette,litiere,allumette,bougie',
};
const DICO = Object.entries(MOTS).flatMap(([r, l]) => l.split(',').map(m => [` ${cle(m)} `, r])).sort((a, b) => b[0].length - a[0].length);
// Rayons renommés : les choix déjà enregistrés restent valables.
const ANCIENS = { 'Viande et poisson': 'Viande, poisson et œufs', Frais: 'Épicerie' };
export function rayonDe(nom, q = {}, choisis = {}) {
  const k = cle(nom), t = ` ${k} `;
  const choisi = ANCIENS[choisis[k]] || choisis[k];
  if (RAYONS.includes(choisi)) return choisi;
  if (t.includes(' surgele')) return 'Surgelés';
  if (q['boîte'] && !/ (oeuf|camembert) /.test(t)) return 'Épicerie';
  return DICO.find(([m]) => t.includes(m))?.[1] || 'Autres';
}
// Produits qu'on a toujours à la maison : signalés, mais pas ajoutés tout seuls.
export const estDeBase = nom => /^(sel|gros sel|fleur de sel|poivre|sel poivre|sel et poivre|huile( .*)?|epice.*|paprika|curry|cumin|curcuma|cannelle|muscade|noix de muscade|piment( d espelette| en poudre)?|herbe de provence|origan|thym|laurier|ras el hanout|quatre epice|garam masala)$/.test(cle(nom));

/* ---------- Liste de courses ---------- */
// La liste réunit la semaine « debut » et toutes les suivantes.
// docs.articles.liste : ajouts manuels. docs[semaine].coches : coches des ingrédients de cette semaine-là.
// Une coche garde le nom, la quantité achetée et les plats couverts : elle survit donc à un changement de repas.
const estSemaine = k => /^\d{4}-\d\d-\d\d$/.test(k);
export const semainesDepuis = (docs, debut) => Object.keys(docs).filter(k => estSemaine(k) && k >= debut).sort();
const jourMois = s => { const [, m, j] = s.split('-').map(Number); return `${j}/${m}`; };
const pleine = q => Object.keys(q).length > 0;

// « Chili (29/12), pour 4 : 400 g » : la part de chaque plat dans le total.
function detailRepas(parts, article) {
  const ecrit = (nom, q) => { const t = ecrireQuantite(q || {}); return t ? `${nom} : ${t}` : nom; };
  const plats = {};
  let pris = {};
  for (const p of parts) {
    if (p.coche?.vide && !p.manque) continue;
    if (p.coche?.vide) pris = somme(pris, p.coche.q || {});
    for (const [k, x] of Object.entries(p.repas)) {
      const y = plats[k] ||= { nom: x.nom, q: {}, dates: [], pour4: false };
      y.q = somme(y.q, x.q); y.dates.push(...x.dates); y.pour4 ||= x.pour4;
    }
  }
  const lignes = Object.values(plats).map(p =>
    ecrit(`${p.nom} (${[...new Set(p.dates)].map(jourMois).join(', ')})${p.pour4 && p.dates.length === 1 ? ', pour 4' : ''}`, p.q));
  if (lignes.length && article) lignes.push(ecrit('Ajouté à la main', article.q));
  // Articles vidés puis redemandés : on n'affiche que le manque, donc on dit ce qui est déjà pris.
  if (lignes.length && ecrireQuantite(pris)) lignes.push(`Déjà acheté : ${ecrireQuantite(pris)}`);
  return lignes;
}
export function construireCourses(docs, debut) {
  const choisis = docs.reglages?.rayons || {}, lignes = {}, base = new Map();
  const ligne = (k, nom) => lignes[k] ||= { cle: k, nom, parts: {}, article: null };
  const part = (k, nom, semaine) => ligne(k, nom).parts[semaine] ||= { semaine, repas: {}, besoin: null, coche: null, manque: null };

  for (const semaine of semainesDepuis(docs, debut)) {
    for (let j = 0; j < 7; j++) for (const m of MOMENTS) {
      const c = `${j}_${m}`, r = lireCase(docs, semaine, c);
      if (!r || r.restes) continue;
      const fois = enDouble(docs, semaine, c) ? 2 : 1;
      for (const ing of lireListe(r.ingredients)) {
        const k = cle(ing.nom);
        if (estDeBase(ing.nom)) { base.set(k, ing.nom); continue; }
        const p = part(k, ing.nom, semaine);
        p.besoin = somme(p.besoin || {}, ing.q, fois);
        const plat = p.repas[cle(r.nom)] ||= { nom: r.nom, q: {}, dates: [], pour4: false };
        plat.q = somme(plat.q, ing.q, fois);
        plat.dates.push(plusJours(semaine, j));
        plat.pour4 ||= fois === 2;
      }
    }
    for (const [k, c] of Object.entries(docs[semaine].coches || {})) if (c?.nom) {
      if (c.vide && !lignes[k]?.parts[semaine]) continue;
      part(k, c.nom, semaine).coche = c;
    }
  }
  for (const [k, a] of Object.entries(docs.articles?.liste || {})) if (a?.nom) ligne(k, a.nom).article = a;

  const sortie = [];
  for (const { cle: k, nom, parts: parSemaine, article } of Object.values(lignes)) {
    const parts = Object.values(parSemaine);
    let aFaire = null, fait = null;
    for (const p of parts) {
      const c = p.coche;
      if (p.besoin && !c) p.manque = p.besoin;
      else if (p.besoin) {
        const reste = manque(p.besoin, c.q);
        // Sans quantité, on se fie aux plats déjà couverts par la coche.
        const nouveau = c.plats && Object.entries(p.repas).some(([x, r]) => !pleine(r.q) && !c.plats.includes(x));
        if (pleine(reste) || nouveau) p.manque = reste;
      }
      if (p.manque) aFaire = somme(aFaire || {}, p.manque);
      if (c && !c.vide) fait = somme(fait || {}, c.q || {});
    }
    // Une ligne cochée le reste, avec une alerte s'il en faut plus, sauf si on vient d'en redemander à la main.
    const redemande = article && !article.coche;
    if (article) { if (redemande) aFaire = somme(aFaire || {}, article.q || {}); else fait = somme(fait || {}, article.q || {}); }
    if (!aFaire && !fait) continue;
    const coche = !!fait && !redemande;
    const encore = coche && aFaire ? ecrireQuantite(aFaire) : '';
    const besoin = parts.some(p => p.besoin);
    sortie.push({
      cle: k, nom, parts, article, fait: coche, aCocher: !!fait,
      quantite: ecrireQuantite(coche ? fait : aFaire),
      alerte: coche && aFaire ? (encore ? `Il en faut encore ${encore}` : 'Il en faut pour un autre repas') : '',
      detail: !besoin && parts.length && !article ? ["N'est plus dans un repas"] : detailRepas(parts, article),
      rayon: rayonDe(nom, parts.find(p => p.besoin)?.besoin || article?.q || {}, choisis),
    });
  }
  const tri = new Intl.Collator('fr').compare;
  sortie.sort((a, b) => RAYONS.indexOf(a.rayon) - RAYONS.indexOf(b.rayon) || tri(a.nom, b.nom));
  return { lignes: sortie, base: [...base].filter(([k]) => !lignes[k]).map(([, n]) => n) };
}

// Chaque action renvoie des changements { doc, chemin, valeur } ; valeur undefined = effacer.
// « t » date la coche, pour le nettoyage du mardi.
export function actionCocher(l, t = Date.now()) {
  const ch = [];
  const article = valeur => ch.push({ doc: 'articles', chemin: ['liste', l.cle], valeur });
  if (!l.fait) {
    for (const p of l.parts) if (p.manque) {
      const v = { nom: l.nom, q: p.besoin, plats: Object.keys(p.repas), t };
      if (p.coche?.vide) v.avant = { q: p.coche.q || {}, ...(p.coche.plats && { plats: p.coche.plats }) };
      ch.push({ doc: p.semaine, chemin: ['coches', l.cle], valeur: v });
    }
    if (l.article && !l.article.coche) article({ ...l.article, coche: true, t });
  } else {
    for (const p of l.parts) if (p.coche && !p.coche.vide)
      ch.push({ doc: p.semaine, chemin: ['coches', l.cle], valeur: p.coche.avant ? { nom: l.nom, ...p.coche.avant, vide: true } : undefined });
    if (l.article?.coche) article({ nom: l.article.nom, q: l.article.q || {}, coche: false });
  }
  return ch;
}
// Vider : un ajout manuel disparaît ; un ingrédient est noté comme acheté et ne revient que s'il en faut plus.
// « avant » limite aux coches plus anciennes que cet instant.
export function actionViderCoches(docs, avant = Infinity) {
  const ch = [], vieux = c => (c.t || 0) < avant;
  for (const semaine of Object.keys(docs).filter(estSemaine)) for (const [k, c] of Object.entries(docs[semaine].coches || {}))
    if (c?.nom && !c.vide && vieux(c))
      ch.push({ doc: semaine, chemin: ['coches', k], valeur: { nom: c.nom, q: c.q || {}, ...(c.plats && { plats: c.plats }), vide: true } });
  for (const [k, a] of Object.entries(docs.articles?.liste || {}))
    if (a?.coche && vieux(a)) ch.push({ doc: 'articles', chemin: ['liste', k], valeur: undefined });
  return ch;
}
// Le dernier mardi à 5 h du matin, à l'heure du téléphone.
export function dernierMardi(d) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate() - (d.getDay() + 5) % 7, 5);
  if (x > d) x.setDate(x.getDate() - 7);
  return x.getTime();
}

// Repas à venir notés sans ingrédients : rien n'arrive dans les courses, il faut le dire.
export function repasSansIngredients(docs, debut, aujourdhui) {
  const sans = [];
  for (const semaine of semainesDepuis(docs, debut)) for (let j = 0; j < 7; j++) for (const m of MOMENTS) {
    const c = `${j}_${m}`, r = lireCase(docs, semaine, c), date = plusJours(semaine, j);
    if (!r?.nom || r.restes || date < aujourdhui || /^rest(e|o)/.test(cle(r.nom))) continue;
    if (!lireListe(r.ingredients).length) sans.push({ semaine, case: c, nom: r.nom, quand: `${JOURS[j]} ${jourMois(date)}` });
  }
  return sans;
}

/* ---------- Repas déjà faits, du plus récent au plus ancien ---------- */
export function repasConnus(docs) {
  const vus = new Map();
  for (const s of Object.keys(docs).filter(k => /^\d{4}-/.test(k)).sort().reverse())
    for (let j = 6; j >= 0; j--) for (const m of ['soir', 'midi']) {
      const r = lireCase(docs, s, `${j}_${m}`);
      if (!r?.nom || r.restes) continue;
      const k = cle(r.nom), deja = vus.get(k);
      if (!deja) vus.set(k, { nom: r.nom, ingredients: r.ingredients || '' });
      else if (!deja.ingredients && r.ingredients) deja.ingredients = r.ingredients;
    }
  // Puis vos idées de plats, notées sans être encore prévues.
  for (const [k, p] of Object.entries(docs.plats?.liste || {})) if (p?.nom) {
    const deja = vus.get(k);
    if (!deja) vus.set(k, { nom: p.nom, ingredients: p.ingredients || '' });
    else if (!deja.ingredients) deja.ingredients = p.ingredients || '';
  }
  return [...vus.values()];
}
// « Curry : riz, 2 oignons » : un plat par ligne, ingrédients facultatifs.
export const lireIdees = texte => texte.split('\n').map(l => {
  const i = l.indexOf(':'), nom = (i < 0 ? l : l.slice(0, i)).replace(/^[\s•*–-]+/, '').trim(), ingredients = i < 0 ? '' : l.slice(i + 1).trim();
  return { nom, ...(ingredients && { ingredients }) };
}).filter(p => cle(p.nom));

/* ---------- Propose-moi ---------- */
const jours = (a, b) => Math.round((depuisIso(a) - depuisIso(b)) / 864e5);
const estPlat = r => !!r?.nom && !r.restes && !/^rest(e|o)/.test(cle(r.nom));
export const ECART = 14, ECART_MIN = 7;

// Cases vides encore à venir dans la semaine affichée.
export function casesLibres(docs, semaine, maintenant) {
  const auj = iso(maintenant), h = maintenant.getHours(), libres = [];
  for (let j = 0; j < 7; j++) for (const m of MOMENTS) {
    const c = `${j}_${m}`, date = plusJours(semaine, j);
    if (lireCase(docs, semaine, c) || date < auj || (date === auj && h >= (m === 'midi' ? 14 : 21))) continue;
    libres.push({ case: c, date });
  }
  return libres;
}
// Plats possibles pour une date, du moins récent au plus récent ; jamais deux fois à moins d'une semaine.
export function platsPour(docs, date) {
  const dates = {};
  for (const s of Object.keys(docs).filter(estSemaine)) for (const [c, r] of Object.entries(docs[s].cases || {}))
    if (estPlat(r)) (dates[cle(r.nom)] ||= []).push(plusJours(s, Number(c[0])));
  return repasConnus(docs).filter(estPlat).map(p => {
    const proche = (dates[cle(p.nom)] || []).sort((a, b) => Math.abs(jours(a, date)) - Math.abs(jours(b, date)))[0];
    const ecart = proche ? Math.abs(jours(proche, date)) : Infinity;
    return { ...p, cle: cle(p.nom), proche, ecart, recent: ecart < ECART, hasard: Math.random() };
  }).filter(p => p.ecart >= ECART_MIN).sort((a, b) => (a.ecart === b.ecart ? a.hasard - b.hasard : b.ecart - a.ecart));
}
// Une suggestion par case vide. Gamelle : les restes de la veille d'abord. Un plat récent n'est pas coché d'office.
export function proposer(docs, semaine, maintenant) {
  const pris = new Set(), choix = [];
  for (const x of casesLibres(docs, semaine, maintenant)) {
    const v = veille(semaine, x.case), avant = choix.find(y => v.semaine === semaine && y.case === v.case);
    if (gamelleParDefaut(x.case) && (avant?.plat || estPlat(lireCase(docs, v.semaine, v.case)))) { choix.push({ ...x, restes: true, oui: true }); continue; }
    const plat = platsPour(docs, x.date).find(p => !pris.has(p.cle));
    if (plat) pris.add(plat.cle);
    choix.push({ ...x, plat, oui: !!plat && !plat.recent });
  }
  return choix;
}
