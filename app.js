import { firebaseConfig, emulateur } from './config.js';
import { ouvrirLocal, ouvrirFirebase, inverse } from './donnees.js';
import * as L from './logique.js';

const $ = id => document.getElementById(id);
// Construit un élément ; le texte est toujours posé comme du texte, jamais comme du HTML.
function h(tag, props = {}, ...enfants) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k in e && !k.includes('-')) e[k] = v;
    else e.setAttribute(k, v);
  }
  e.append(...enfants.flat().filter(x => x != null && x !== false && x !== ''));
  return e;
}
const icone = d => { const t = document.createElement('template'); t.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`; return t.content.firstChild; };
const CROIX = 'M6 6l12 12M18 6L6 18', COCHE = 'M4 12l6 6L20 6', POINTS = 'M12 5v.01M12 12v.01M12 19v.01';
const maj = s => s.charAt(0).toUpperCase() + s.slice(1);

let docs = {}, base = null, vue = 'semaine', deplacement = null;
let semaine = L.semaineParDefaut(new Date()), jourVu = L.iso(new Date());
const memoire = {
  lire(k) { try { return localStorage.getItem(k); } catch { return null; } },
  poser(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* sans stockage */ } },
};

/* ---------- Écriture, message et annulation ---------- */
function ecrire(changements, texte) {
  if (!changements.length) return;
  const retour = inverse(docs, changements);
  if (texte) annoncer(texte, () => ecrire(retour));
  base.ecrire(changements).catch(() => annoncer("Ce changement n'a pas pu être enregistré."));
}
let minuterie;
function annoncer(texte, annuler) {
  clearTimeout(minuterie);
  $('message').replaceChildren(h('span', {}, texte), annuler ? h('button', { onclick() { $('message').hidden = true; annuler(); } }, 'Annuler') : '');
  $('message').hidden = false;
  minuterie = setTimeout(() => { $('message').hidden = true; }, 6000);
}

/* ---------- Semaine ---------- */
const dateCourte = s => L.depuisIso(s).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
function titreSemaine() {
  const ecart = Math.round((L.depuisIso(semaine) - L.depuisIso(L.lundiDe(new Date()))) / 6048e5);
  return ecart === 0 ? 'Cette semaine' : ecart === 1 ? 'Semaine prochaine' : ecart === -1 ? 'Semaine passée' : `Semaine du ${dateCourte(semaine)}`;
}
function voirSemaine(semaine) {
  const auj = L.iso(new Date());
  return L.JOURS.map((nom, j) => {
    const date = L.plusJours(semaine, j);
    return h('section', { className: `jour${date === auj ? ' auj' : ''}${deplacement ? ' cible' : ''}` },
      h('h2', { 'aria-label': `${nom} ${dateCourte(date)}` }, nom.slice(0, 3), h('b', {}, String(L.depuisIso(date).getDate()))),
      L.MOMENTS.map(m => {
        const c = `${j}_${m}`, r = L.lireCase(docs, semaine, c);
        const infos = [m === 'midi' ? 'Midi' : 'Soir', L.estGamelle(c, r) && 'gamelle', r && !r.restes && L.enDouble(docs, semaine, c) && 'pour 4'].filter(Boolean).join(', ');
        const source = deplacement?.semaine === semaine && deplacement.case === c;
        return h('button', { className: `case ${m}${r ? '' : ' libre'}${source ? ' source' : ''}`, 'data-id': c, onclick: () => deplacement ? poserIci(semaine, c) : ouvrirCase(semaine, c) },
          h('small', {}, infos), h('strong', {}, r ? L.nomRepas(docs, semaine, c) : deplacement ? 'Mettre ici' : 'Choisir'));
      }));
  });
}
/* Le ruban des semaines : 2 ans en arrière, 6 mois en avant. Seules les pages proches sont remplies. */
const AVANT = 104, APRES = 26, origine = semaine;
const calme = matchMedia('(prefers-reduced-motion: reduce)');
const rang = s => Math.max(0, Math.min(AVANT + APRES, AVANT + Math.round((L.depuisIso(s) - L.depuisIso(origine)) / 6048e5)));
const semaineAu = i => L.plusJours(origine, 7 * (i - AVANT));
const pages = Array.from({ length: AVANT + APRES + 1 }, () => h('div', { className: 'page', inert: true }));
$('semaines').append(...pages);
let cible = rang(semaine), repos;
function remplir(tout) {
  const i = rang(semaine);
  pages.forEach((p, k) => {
    const proche = Math.abs(k - i) <= 2;
    if (proche && (tout || !p.firstChild)) p.replaceChildren(...voirSemaine(semaineAu(k)));
    else if (!proche && tout && p.firstChild) p.replaceChildren();
  });
}
function poserPage() {
  const i = rang(semaine);
  pages.forEach((p, k) => { p.inert = k !== i; });
  cible = i;
}
function caler() {
  const r = $('semaines'), x = rang(semaine) * r.clientWidth;
  if (Math.abs(r.scrollLeft - x) > 1) r.scrollTo({ left: x, behavior: 'instant' });
}
function allerA(i) {
  cible = Math.max(0, Math.min(pages.length - 1, i));
  const loin = Math.abs(cible - rang(semaine)) > 2;
  $('semaines').scrollTo({ left: cible * $('semaines').clientWidth, behavior: loin || calme.matches ? 'instant' : 'smooth' });
}
$('semaines').addEventListener('scroll', () => {
  const l = $('semaines').clientWidth;
  if (vue !== 'semaine' || !l || largeur !== l) return;
  const s = semaineAu(Math.round($('semaines').scrollLeft / l));
  if (s !== semaine) { semaine = s; remplir(); entete(); }
  clearTimeout(repos);
  repos = setTimeout(poserPage, 140);
}, { passive: true });
// Écran tourné ou redimensionné : on reste sur la même semaine.
let largeur = 0;
new ResizeObserver(() => { const l = $('semaines').clientWidth; if (l && l !== largeur) { largeur = l; caler(); } }).observe($('semaines'));

function poserIci(semaine, c) {
  const d = deplacement; deplacement = null;
  const a = L.lireCase(docs, d.semaine, d.case), b = L.lireCase(docs, semaine, c);
  if (!a || (d.semaine === semaine && d.case === c)) return afficher();
  // Des restes déplacés ne dépendent plus de la veille : ils gardent juste leur nom.
  const fige = (r, s, k) => r && (r.restes ? { nom: L.nomRepas(docs, s, k).replace('Restes : ', 'Restes de ') } : (({ gamelle, ...x }) => x)(r));
  ecrire([
    { doc: semaine, chemin: ['cases', c], valeur: fige(a, d.semaine, d.case) },
    { doc: d.semaine, chemin: ['cases', d.case], valeur: fige(b, semaine, c) },
  ], b ? 'Les deux repas sont échangés.' : `Déplacé à ${L.nomCase(c)}.`);
  afficher();
}

/* ---------- Feuille du bas ---------- */
function ouvrirFeuille(titre, ...contenu) {
  $('feuille').replaceChildren(
    h('div', { className: 'haut' }, h('h2', { id: 'feuille-titre', tabIndex: -1, autofocus: true }, titre),
      h('button', { className: 'fermer', type: 'button', 'aria-label': 'Fermer', onclick: () => $('feuille').close() }, icone(CROIX))),
    ...contenu.filter(Boolean));
  $('message').hidden = true;
  $('feuille').showModal();
  $('feuille').scrollTop = 0;
}
$('feuille').addEventListener('click', e => { if (e.target === $('feuille')) $('feuille').close(); });

function ouvrirCase(s, c) {
  const r = L.lireCase(docs, s, c), connus = L.repasConnus(docs);
  const v = L.veille(s, c), hier = L.lireCase(docs, v.semaine, v.case);
  const peutRestes = c.endsWith('midi') && !r?.restes && hier?.nom;
  const nom = h('input', { id: 'repas-nom', value: r?.restes ? '' : r?.nom || '', placeholder: 'Pizza, chili, resto…', autocomplete: 'off', enterKeyHint: 'next' });
  const ing = h('textarea', { id: 'repas-ingredients', rows: 2, value: r?.ingredients || '', placeholder: '200 g de riz, 2 courgettes' });
  const gam = h('input', { id: 'repas-gamelle', type: 'checkbox', role: 'switch', checked: L.estGamelle(c, r) });
  const choix = h('div', { className: 'puces choix' });
  let touche = !!r?.ingredients;
  ing.addEventListener('input', () => { touche = true; });
  // « Suivant » sur le clavier mène aux ingrédients au lieu d'enregistrer un plat sans rien.
  nom.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); ing.focus(); } });

  const enregistrer = (valeur, texte) => {
    if (gam.checked !== L.gamelleParDefaut(c)) valeur.gamelle = gam.checked;
    $('feuille').close();
    ecrire([{ doc: s, chemin: ['cases', c], valeur }], texte);
  };
  const montrer = () => {
    const k = L.cle(nom.value), exact = connus.find(x => L.cle(x.nom) === k);
    if (!touche) ing.value = exact?.ingredients || '';
    const liste = [...connus, ...['Pizza', 'Restes', 'Resto'].filter(n => !connus.some(x => L.cle(x.nom) === L.cle(n))).map(n => ({ nom: n }))];
    choix.replaceChildren(...(r && k === L.cle(r.nom || '') ? [] : liste.filter(x => L.cle(x.nom).includes(k) && L.cle(x.nom) !== k).slice(0, 12))
      .map(x => h('button', { type: 'button', className: 'puce', onclick() {
        // Des ingrédients déjà tapés à la main passent avant ceux du plat choisi.
        const i = (touche && ing.value.trim()) || x.ingredients;
        enregistrer({ nom: x.nom, ...(i && { ingredients: i }) });
      } }, x.nom)));
    choix.hidden = !choix.children.length;
  };
  nom.addEventListener('input', montrer);
  montrer();

  ouvrirFeuille(L.nomCase(c), h('form', {
    onsubmit(e) {
      e.preventDefault();
      const n = nom.value.trim(), i = ing.value.trim();
      if (!n) {
        if (r?.restes) return enregistrer({ restes: true });
        nom.focus(); return;
      }
      enregistrer({ nom: n, ...(i && { ingredients: i }) });
    },
  },
    r?.restes && h('p', { style: 'margin:0' }, `${L.nomRepas(docs, s, c)}. Écris un autre repas pour changer.`),
    peutRestes && h('button', { type: 'button', className: 'second', onclick: () => enregistrer({ restes: true }, `Restes notés. ${maj(L.nomCase(v.case))} passe pour 4.`) }, `Restes de la veille : ${L.nomRepas(docs, v.semaine, v.case)}`),
    h('label', {}, 'Repas', nom), choix,
    h('label', {}, 'Ingrédients pour 2', ing, h('small', {}, 'Facultatif. Sépare par des virgules, ils iront dans les courses.')),
    h('label', { className: 'inter' }, h('span', {}, 'Gamelle à emporter'), gam),
    h('button', { className: 'principal' }, 'Enregistrer'),
    r && h('div', { className: 'duo' },
      h('button', { type: 'button', className: 'second', onclick() { $('feuille').close(); deplacement = { semaine: s, case: c }; afficher(); } }, 'Déplacer'),
      h('button', { type: 'button', className: 'second danger', onclick() { $('feuille').close(); ecrire([{ doc: s, chemin: ['cases', c], valeur: undefined }], 'Case vidée.'); } }, 'Vider'))));
}

/* ---------- Courses ---------- */
function voirCourses() {
  const { lignes, base: deBase } = L.construireCourses(docs, semaine), blocs = [];
  const s = semaine, sans = L.repasSansIngredients(docs, s, L.iso(new Date()));
  if (sans.length) blocs.push(h('div', { className: 'base sans' }, h('b', {}, 'Il manque les ingrédients de :'),
    h('div', { className: 'puces' }, sans.map(x => h('button', { className: 'puce', onclick: () => ouvrirCase(s, x.case) }, `${x.nom} (${L.nomCase(x.case)})`)))));
  for (const rayon of L.RAYONS) {
    const du = lignes.filter(l => l.rayon === rayon);
    if (du.length) blocs.push(h('section', { className: 'bloc', 'data-rayon': L.cle(rayon).replace(/ /g, '-') }, h('h2', { className: 'rayon' }, rayon), h('ul', { className: 'lignes' }, du.map(ligneCourse))));
  }
  if (!lignes.length) blocs.push(h('div', { className: 'vide' }, h('h2', {}, 'Rien à acheter'), 'Note des ingrédients dans vos repas, ou ajoute un article en bas.'));
  if (deBase.length) blocs.push(h('div', { className: 'base' }, 'Produits de base, non ajoutés. Touche ce qui manque :',
    h('div', { className: 'puces' }, deBase.map(n => h('button', { className: 'puce', onclick: () => ajouterArticle(n) }, n)))));
  // La liste ne couvre qu'une semaine : on signale celle d'après, et on peut revenir.
  const suivante = L.plusJours(semaine, 7), defaut = L.semaineParDefaut(new Date());
  const n = L.construireCourses(docs, suivante).lignes.filter(l => l.besoin).length;
  const vers = (texte, but) => h('button', { className: 'second', onclick() { semaine = but; afficher(); scrollTo(0, 0); } }, texte);
  const passages = [semaine !== defaut && vers(`Revenir aux courses du ${dateCourte(defaut)}`, defaut),
    n && suivante !== defaut && vers(`Semaine du ${dateCourte(suivante)} : ${n} article${n > 1 ? 's' : ''}`, suivante)].filter(Boolean);
  const faits = lignes.filter(l => l.coche && !l.coche.vide || l.article?.coche);
  if (faits.length) blocs.push(h('button', { className: 'second', id: 'vider', onclick: () => ecrire(L.actionViderCoches(semaine, faits), 'Articles cochés vidés.') }, `Vider les articles cochés (${faits.length})`));
  blocs.push(...passages);
  return blocs;
}
function ligneCourse(l) {
  const notes = l.coche && !l.coche.vide && !l.besoin ? ["N'est plus dans un repas"] : l.detail;
  return h('li', { className: l.fait ? 'fait' : '' },
    h('button', { className: 'cocher', role: 'checkbox', 'aria-checked': String(l.fait), 'data-id': l.cle, onclick: () => ecrire(L.actionCocher(semaine, l)) },
      h('span', { className: 'rond' }, icone(COCHE)),
      h('span', { className: 'texte' }, h('b', {}, maj(l.nom)), l.alerte && h('small', { className: 'alerte' }, l.alerte), notes.map(n => h('small', {}, n.replace(/(\d) /g, '$1\u00a0')))),
      l.quantite && h('span', { className: 'qte' }, l.quantite)),
    h('button', { className: 'plus', 'aria-label': `Modifier ${l.nom}`, onclick: () => ouvrirArticle(l) }, icone(POINTS)));
}
function ouvrirArticle(l) {
  const rayon = h('select', { id: 'article-rayon' }, L.RAYONS.map(r => h('option', { value: r, selected: r === l.rayon }, r)));
  ouvrirFeuille(maj(l.nom), h('form', {
    onsubmit(e) {
      e.preventDefault(); $('feuille').close();
      if (rayon.value !== l.rayon) ecrire([{ doc: 'reglages', chemin: ['rayons', l.cle], valeur: rayon.value }], `Rangé dans ${rayon.value}.`);
    },
  },
    h('label', {}, 'Rayon', rayon, h('small', {}, "L'appli retient ce choix pour les prochaines fois.")),
    h('button', { className: 'principal' }, 'Enregistrer'),
    l.article && h('button', { type: 'button', className: 'second danger', onclick() { $('feuille').close(); ecrire([{ doc: 'articles', chemin: ['liste', l.cle], valeur: undefined }], 'Ajout supprimé.'); } }, "Supprimer l'ajout")));
}
function ajouterArticle(texte) {
  const changements = [], liste = L.lireListe(texte);
  for (const { nom, q } of liste) changements.push({ doc: 'articles', chemin: ['liste', L.cle(nom)], valeur: { nom, q, coche: false } });
  const deja = liste.length === 1 && docs.articles?.liste?.[L.cle(liste[0].nom)];
  if (deja && !deja.coche && !Object.keys(liste[0].q).length) return annoncer(`${maj(deja.nom)} est déjà dans la liste.`);
  ecrire(changements, liste.length > 1 ? `${liste.length} articles ajoutés.` : liste.length ? `${maj(liste[0].nom)} ajouté.` : '');
}
$('ajout').addEventListener('submit', e => {
  e.preventDefault();
  if ($('ajout-nom').value.trim()) ajouterArticle($('ajout-nom').value);
  $('ajout-nom').value = '';
});

/* ---------- Affichage ---------- */
function afficher() {
  const id = document.activeElement?.dataset?.id;
  const courses = vue === 'courses';
  $('semaines').hidden = courses; $('vue').hidden = !courses;
  if (courses) $('vue').replaceChildren(...voirCourses());
  else {
    remplir(true);
    if (largeur !== $('semaines').clientWidth || !enMouvement()) { largeur = $('semaines').clientWidth; caler(); poserPage(); }
  }
  entete();
  if (id) document.querySelector(`${courses ? '#vue' : '.page:not([inert])'} [data-id="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
}
// Doigt ou animation en cours : une donnée qui arrive ne doit pas faire sauter le ruban.
let bouge = false;
$('semaines').addEventListener('scroll', () => { bouge = true; clearTimeout(finBouge); finBouge = setTimeout(() => { bouge = false; }, 140); }, { passive: true });
let finBouge;
for (const [t, v] of [['touchstart', true], ['touchend', false], ['touchcancel', false]]) $('semaines').addEventListener(t, () => { doigt = v; }, { passive: true });
let doigt = false;
const enMouvement = () => bouge || doigt;
function entete() {
  const courses = vue === 'courses', defaut = L.semaineParDefaut(new Date());
  $('titre').textContent = courses ? 'Courses' : titreSemaine();
  const plage = `Du ${dateCourte(semaine)} au ${dateCourte(L.plusJours(semaine, 6))}`;
  $('sous-titre').textContent = plage;
  if (courses) {
    const { lignes } = L.construireCourses(docs, semaine), n = lignes.filter(l => !l.fait).length;
    if (lignes.length) $('sous-titre').textContent += n ? `, reste ${n} article${n > 1 ? 's' : ''}` : ', tout est coché';
  }
  $('nav-semaine').hidden = courses; $('ajout').hidden = !courses;
  const repas = deplacement && L.nomRepas(docs, deplacement.semaine, deplacement.case);
  $('retour').textContent = deplacement ? `Annuler le déplacement` : semaine === defaut ? 'Glisse pour changer' : 'Revenir à la bonne semaine';
  $('retour').disabled = !deplacement && semaine === defaut;
  if (deplacement && !courses) $('sous-titre').textContent = `Où mettre « ${repas} » ?`;
  for (const b of document.querySelectorAll('nav button')) b.dataset.vue === vue ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
}
for (const b of document.querySelectorAll('nav button')) b.addEventListener('click', () => { vue = b.dataset.vue; deplacement = null; afficher(); scrollTo(0, 0); });
const aller = n => allerA(cible + n);
$('avant').addEventListener('click', () => aller(-1));
$('apres').addEventListener('click', () => aller(1));
$('retour').addEventListener('click', () => { if (deplacement) { deplacement = null; afficher(); } else allerA(rang(L.semaineParDefaut(new Date()))); });
// Appli rouverte un autre jour : on revient à la semaine à préparer.
document.addEventListener('visibilitychange', () => {
  if (document.hidden || L.iso(new Date()) === jourVu) return;
  jourVu = L.iso(new Date());
  if (!$('feuille').open) { semaine = L.semaineParDefaut(new Date()); deplacement = null; }
  afficher();
});
// Le clavier de l'iPhone recouvre le bas de l'écran : on remonte la feuille et le champ d'ajout.
const vv = window.visualViewport;
function clavier() {
  const bas = Math.max(0, innerHeight - vv.height - vv.offsetTop), ouvert = innerHeight - vv.height > 120 && vv.scale === 1;
  document.documentElement.style.setProperty('--bas', ouvert ? `${bas}px` : '0px');
  document.documentElement.style.setProperty('--haut', ouvert ? `${vv.height - 12}px` : '88dvh');
  $('dock').style.bottom = ouvert ? `${bas}px` : '';
  document.body.classList.toggle('clavier', ouvert);
}
vv?.addEventListener('resize', clavier); vv?.addEventListener('scroll', clavier);

/* ---------- Clair ou sombre, choisi sur chaque téléphone ---------- */
const LUNE = 'M20 14.5A8.5 8.5 0 0 1 9.500 4 8.500 8.500 0 1 0 20 14.500z', SOLEIL = 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.400 1.400M17.600 17.600L19 19M19 5l-1.400 1.400M6.400 17.600L5 19';
function montrerMode() {
  const sombre = document.documentElement.dataset.mode === 'sombre';
  $('mode').replaceChildren(icone(sombre ? SOLEIL : LUNE));
  $('mode').setAttribute('aria-label', sombre ? 'Passer en clair' : 'Passer en sombre');
  document.querySelector('meta[name=theme-color]').content = sombre ? '#4c2a5e' : '#ffd3e6';
}
$('mode').addEventListener('click', () => {
  const sombre = document.documentElement.dataset.mode !== 'sombre';
  if (sombre) document.documentElement.dataset.mode = 'sombre'; else delete document.documentElement.dataset.mode;
  memoire.poser('nos-repas-mode', sombre ? 'sombre' : null);
  montrerMode();
});
montrerMode();

/* ---------- Démarrage ---------- */
let attente;
function etat(texte) { $('etat').textContent = texte; $('etat').hidden = !texte; }
function recevoir(nouveaux, meta) {
  docs = nouveaux;
  clearTimeout(attente);
  if (!firebaseConfig) etat("Version d'essai : tes données restent sur cet appareil.");
  else if (meta.cache) attente = setTimeout(() => etat('Pas de réseau. Tu peux continuer, tout partira à son retour.'), 3000);
  else etat('');
  afficher();
}
function demanderCode(erreur = '') {
  $('appli').hidden = true; $('acces').hidden = false; $('code-erreur').textContent = erreur;
}
async function demarrer(code) {
  $('acces').hidden = true; $('appli').hidden = false;
  if (!firebaseConfig) { base = ouvrirLocal(recevoir); return; }
  afficher();
  try {
    base = await ouvrirFirebase(firebaseConfig, emulateur, code, recevoir, e => {
      if (e.code !== 'permission-denied') return etat('Connexion perdue. Ferme puis rouvre l’appli.');
      memoire.poser('nos-repas-code', null); clearTimeout(attente); base = null;
      demanderCode('Ce code ne marche pas. Vérifie-le et recolle-le.');
    });
  } catch { etat("L'appli n'a pas pu s'ouvrir. Vérifie le réseau, puis rouvre-la."); }
}
$('form-code').addEventListener('submit', e => {
  e.preventDefault();
  const code = $('code').value.trim();
  if (!/^[\w-]+$/.test(code)) { $('code-erreur').textContent = 'Colle le code complet, sans espace.'; return; }
  memoire.poser('nos-repas-code', code);
  // On recharge pour repartir d'une connexion neuve après un code refusé.
  location.reload();
});
const code = memoire.lire('nos-repas-code');
if (firebaseConfig && !code) demanderCode(); else demarrer(code);
if (firebaseConfig) {
  // Nouvelle version prête : on recharge, sauf si quelqu'un est en train de saisir.
  if (navigator.serviceWorker?.controller) navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!$('feuille').open && !$('ajout-nom').value && !deplacement) location.reload();
  });
  navigator.serviceWorker?.register('sw.js').catch(() => {});
  navigator.storage?.persist?.().catch(() => {});
}
