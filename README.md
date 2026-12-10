# Campionato CT Palagiano – app web

Sito pubblico (GitHub Pages) + database, accesso e notifiche (Firebase, piano gratuito Spark) + promemoria automatici (GitHub Actions).

## Struttura
- `site/` il sito: `index.html` (l'app), `fb.js` (collegamento a Firebase), `firebase-config.js` (configurazione pubblica), `sw.js` (notifiche), icone e manifest.
- `firestore.rules` regole di sicurezza del database.
- `scripts/promemoria.mjs` promemoria giornalieri; `scripts/configura.mjs` pubblica le regole, nomina il Direttore, carica o cancella i dati di prova.
- `.github/workflows/` sito (a ogni modifica), promemoria (ogni mattina), configura (a mano).

## Messa in funzione (una volta sola)
1. Firebase: progetto creato, Authentication con Google ed Email (link), Firestore in europe-west, app Web registrata, chiave VAPID generata. Configurazione in `site/firebase-config.js`.
2. Firebase > Impostazioni progetto > Account di servizio > Genera nuova chiave privata. Il file JSON va in GitHub > Settings > Secrets and variables > Actions > New repository secret, nome `FIREBASE_SERVICE_ACCOUNT`, valore = tutto il contenuto del file. Non condividerlo con nessuno.
3. GitHub > Settings > Pages > Source: GitHub Actions. Il repository deve essere pubblico (il codice non contiene segreti).
4. Firebase > Authentication > Impostazioni > Domini autorizzati: aggiungi `NOMEUTENTE.github.io`.
5. Apri il sito, accedi, copia il codice utente dal Profilo. GitHub > Actions > Configura > Run workflow: incolla il codice in "Codice utente del Direttore" e scegli "carica" per i dati di prova. Ricarica il sito: compare Gestione.

## Come funzionano gli accessi
- Chiunque vede classifiche, calendario e "In programma" senza accedere.
- Un giocatore accede (Google o link via email), sceglie il suo nome nel Profilo e il Direttore approva la richiesta in Gestione. Da lì può proporre date, scrivere all'avversario, inserire e confermare risultati.
- Solo il Direttore (elenco `admins` in Firestore) modifica impostazioni, giocatori, calendario, sponsor e registro pagamenti.

## Notifiche
Ogni mattina alle 8 (9 con l'ora legale): partita oggi o domani (con chi porta le palline), partita senza data al 7° e 10° giorno, risultato da confermare, partita interrotta da riprendere.
Su Android basta premere "Attiva notifiche" nel Profilo. Su iPhone (iOS 16.4 o successivo) prima si aggiunge il sito alla schermata Home da Safari, poi si apre dall'icona e si attivano le notifiche.
