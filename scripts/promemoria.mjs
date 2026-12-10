// Promemoria giornalieri del campionato. Lo avvia GitHub Actions ogni mattina.
// Serve la variabile FIREBASE_SERVICE_ACCOUNT (il JSON della chiave privata) e SITE_URL.
import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';

const prova = process.argv.includes('--prova'); // stampa senza inviare
initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
const db = getFirestore();
const SITE = (process.env.SITE_URL || '').replace(/\/?$/, '/');

const oggiISO = (plus = 0) => {
  const d = new Date(Date.now() + plus * 864e5);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(d); // AAAA-MM-GG
};
const giorni = (a, b) => Math.round((Date.parse(a) - Date.parse(b)) / 864e5);
const fd = s => new Date(s + 'T12:00:00Z').toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Rome' });

const [cfgS, gS, pS, uS] = await Promise.all([
  db.doc('config/main').get(), db.collection('giocatori').get(),
  db.collection('partite').get(), db.collection('utenti').get(),
]);
const cfg = cfgS.exists ? cfgS.data() : {};
const durata = +cfg.giorni || 14;
const nome = Object.fromEntries(gS.docs.map(d => [d.id, d.data().nome]));
const tokensDi = {}; // giocatore -> [{uid, token}]
for (const u of uS.docs) {
  const d = u.data();
  if (!d.approvato || !d.giocatore) continue;
  for (const t of d.tokens || []) (tokensDi[d.giocatore] ||= []).push({ uid: u.id, token: t });
}

const oggi = oggiISO(), domani = oggiISO(1);
const avvisi = []; // {giocatore, title, body, tag}
const add = (g, title, body, tag) => avvisi.push({ giocatore: g, title, body, tag });

for (const doc of pS.docs) {
  const m = { id: doc.id, ...doc.data() };
  const st = m.stato || 'da giocare';
  const vs = g => nome[g === m.a ? m.b : m.a] || 'il tuo avversario';
  const dove = (m.ora ? ` alle ${m.ora}` : '') + (m.campo ? `, ${m.campo}` : '');
  const palle = g => (g === m.a ? ' Le palline le porti tu.' : ` Le palline le porta ${nome[m.a] || 'il tuo avversario'}.`);

  if (st === 'da giocare' && m.data === oggi)
    for (const g of [m.a, m.b]) add(g, 'Oggi giochi!', `Contro ${vs(g)}${dove}.${palle(g)}`, `oggi-${m.id}`);
  if (st === 'da giocare' && m.data === domani)
    for (const g of [m.a, m.b]) add(g, 'Domani giochi', `Contro ${vs(g)}${dove}.${palle(g)}`, `domani-${m.id}`);

  if (st === 'da giocare' && !m.data && m.entro) {
    const giorno = durata - giorni(m.entro, oggi); // giorno del periodo di gioco
    if (giorno === 7 || giorno === 10)
      for (const g of [m.a, m.b]) add(g, 'Partita senza data', `La partita contro ${vs(g)} non ha ancora una data. Accordatevi nell'app entro il ${fd(m.entro)}: dall'11° giorno la fissa il Direttore.`, `data-${m.id}`);
  }

  if (st === 'da confermare' && m.inseritoDa) {
    const g = m.inseritoDa === m.a ? m.b : m.a;
    add(g, 'Conferma il risultato', `${nome[m.inseritoDa] || 'Il tuo avversario'} ha inserito il risultato della vostra partita: confermalo o contestalo nell'app.`, `conf-${m.id}`);
  }

  if (st === 'interrotta' && m.interrottaAt) {
    const passati = Math.floor((Date.now() - m.interrottaAt) / 864e5);
    if (passati === 5)
      for (const g of [m.a, m.b]) add(g, 'Partita da riprendere', `Mancano 2 giorni per riprendere la partita contro ${vs(g)}, poi resta il punteggio parziale.`, `int-${m.id}`);
  }
}

console.log(`${oggi}: ${avvisi.length} promemoria`);
const daTogliere = [];
let inviati = 0;
for (const a of avvisi) {
  const dest = tokensDi[a.giocatore] || [];
  console.log(`- ${nome[a.giocatore] || a.giocatore}: ${a.title} (${dest.length} dispositivi)`);
  if (prova || !dest.length) continue;
  const res = await getMessaging().sendEachForMulticast({
    tokens: dest.map(d => d.token),
    data: { title: a.title, body: a.body, tag: a.tag, link: SITE + '#mie' },
    webpush: { headers: { Urgency: 'high', TTL: '43200' } },
  });
  res.responses.forEach((r, i) => {
    if (r.success) inviati++;
    else if (/registration-token-not-registered|invalid-argument|invalid-registration-token/.test(r.error?.code || '')) daTogliere.push(dest[i]);
  });
}
for (const d of daTogliere) await db.doc(`utenti/${d.uid}`).update({ tokens: FieldValue.arrayRemove(d.token) });
console.log(`Inviati: ${inviati}. Token non più validi rimossi: ${daTogliere.length}.`);
