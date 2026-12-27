// Accès aux données. Deux versions avec les mêmes fonctions : Firebase (à deux) ou locale (essai).
// Un document = un objet ; on n'écrit que le champ modifié, donc deux personnes ne s'écrasent pas.

const lire = (o, chemin) => chemin.reduce((x, k) => x?.[k], o);
const poser = (docs, { doc, chemin, valeur }) => {
  let o = docs[doc] ||= {};
  for (const k of chemin.slice(0, -1)) o = o[k] ||= {};
  if (valeur === undefined) delete o[chemin.at(-1)]; else o[chemin.at(-1)] = valeur;
};
export const inverse = (docs, changements) => changements.map(c => ({ ...c, valeur: lire(docs[c.doc], c.chemin) }));

export function ouvrirLocal(recevoir) {
  const CLE = 'nos-repas-essai';
  let docs = {};
  const charger = () => { try { docs = JSON.parse(localStorage.getItem(CLE)) || {}; } catch { /* stockage indisponible */ } };
  charger();
  addEventListener('storage', () => { charger(); recevoir(docs, {}); });
  queueMicrotask(() => recevoir(docs, {}));
  return {
    async ecrire(changements) {
      docs = structuredClone(docs);
      changements.forEach(c => poser(docs, c));
      try { localStorage.setItem(CLE, JSON.stringify(docs)); } catch { /* reste en mémoire */ }
      recevoir(docs, {});
    },
  };
}

export async function ouvrirFirebase(config, emulateur, code, recevoir, erreur) {
  const f = await import('./vendor/firebase.js');
  const db = f.initializeFirestore(f.initializeApp(config), {
    localCache: f.persistentLocalCache({ tabManager: f.persistentMultipleTabManager() }),
  });
  if (emulateur) f.connectFirestoreEmulator(db, emulateur.hote, emulateur.port);
  const col = f.collection(db, 'foyers', code, 'docs');
  f.onSnapshot(col, { includeMetadataChanges: true }, snap => {
    recevoir(Object.fromEntries(snap.docs.map(d => [d.id, d.data()])),
      { cache: snap.metadata.fromCache, enAttente: snap.metadata.hasPendingWrites });
  }, erreur);
  return {
    // La promesse n'aboutit qu'une fois le serveur joint : ne pas l'attendre pour l'affichage.
    ecrire(changements) {
      const lot = f.writeBatch(db);
      for (const { doc, chemin, valeur } of changements) {
        const objet = {};
        poser({ x: objet }, { doc: 'x', chemin, valeur: valeur === undefined ? f.deleteField() : valeur });
        lot.set(f.doc(col, doc), objet, { mergeFields: [new f.FieldPath(...chemin)] });
      }
      return lot.commit();
    },
  };
}
