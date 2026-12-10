// Configurazione una tantum, avviata a mano da GitHub Actions:
// pubblica le regole di sicurezza, nomina il Direttore e (se richiesto) carica o cancella i dati di prova.
import { readFile } from 'node:fs/promises';
import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getSecurityRules } from 'firebase-admin/security-rules';

initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
const db = getFirestore();
const uid = (process.env.DIRETTORE_UID || '').trim();
const dati = process.env.DATI_PROVA || 'niente';

const rules = await readFile(new URL('../firestore.rules', import.meta.url), 'utf8');
await getSecurityRules().releaseFirestoreRulesetFromSource(rules);
console.log('Regole di sicurezza pubblicate.');

if (uid) {
  await db.doc(`admins/${uid}`).set({ ruolo: 'Direttore', dal: new Date().toISOString() });
  console.log(`Direttore impostato: ${uid}`);
}

const prova = JSON.parse(await readFile(new URL('./dati-prova.json', import.meta.url), 'utf8'));
if (dati === 'carica') {
  const b = db.batch();
  for (const [col, docs] of Object.entries(prova)) for (const [id, d] of Object.entries(docs)) b.set(db.doc(`${col}/${id}`), Array.isArray(d.set) ? { ...d, set: d.set.map(([a, b]) => ({ a, b })) } : d);
  await b.commit();
  console.log('Dati di prova caricati.');
}
if (dati === 'cancella') {
  const b = db.batch();
  for (const [col, docs] of Object.entries(prova)) for (const id of Object.keys(docs)) b.delete(db.doc(`${col}/${id}`));
  await b.commit();
  console.log('Dati di prova cancellati.');
}
