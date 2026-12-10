// Collegamento a Firebase: database, accesso e notifiche.
// La configurazione sta in firebase-config.js.
const V = '13.4.0';
const C = self.FIREBASE_CONFIG;
const ready = fb => { window.FB = fb; dispatchEvent(new Event('fb-ready')); };

if (!C || !C.apiKey || String(C.apiKey).startsWith('INSERISCI')) {
  ready(null); // nessuna configurazione: l'app mostra i dati di esempio
} else {
  try {
    const [{ initializeApp }, fs, au, ms] = await Promise.all([
      import(`https://www.gstatic.com/firebasejs/${V}/firebase-app.js`),
      import(`https://www.gstatic.com/firebasejs/${V}/firebase-firestore.js`),
      import(`https://www.gstatic.com/firebasejs/${V}/firebase-auth.js`),
      import(`https://www.gstatic.com/firebasejs/${V}/firebase-messaging.js`),
    ]);
    const app = initializeApp(C);
    const store = fs.getFirestore(app);
    const auth = au.getAuth(app);
    auth.languageCode = 'it';

    // Piccolo adattatore con la stessa forma usata dall'app.
    // Firestore non accetta liste di liste: i set [6,4] si salvano come {a:6,b:4}.
    const enc = d => Array.isArray(d?.set) ? { ...d, set: d.set.map(x => Array.isArray(x) ? { a: x[0], b: x[1] } : x) } : d;
    const dec = d => Array.isArray(d?.set) ? { ...d, set: d.set.map(x => x && !Array.isArray(x) && 'a' in x ? [x.a, x.b] : x) } : d;
    const wrapDoc = s => ({ exists: s.exists(), data: () => dec(s.data()) });
    const docApi = ref => ({
      set: d => fs.setDoc(ref, enc(d)),
      merge: d => fs.setDoc(ref, enc(d), { merge: true }),
      delete: () => fs.deleteDoc(ref),
      get: () => fs.getDoc(ref).then(wrapDoc),
      onSnapshot: (cb, err) => fs.onSnapshot(ref, s => cb(wrapDoc(s)), err),
    });
    const db = {
      doc: path => docApi(fs.doc(store, path)),
      collection: path => ({
        doc: id => docApi(fs.doc(store, path, id)),
        onSnapshot: (cb, err) => fs.onSnapshot(fs.collection(store, path),
          q => cb({ docs: q.docs.map(d => ({ id: d.id, data: () => dec(d.data()) })) }), err),
      }),
    };

    // Completa l'accesso con link via email
    if (au.isSignInWithEmailLink(auth, location.href)) {
      let email = null;
      try { email = localStorage.getItem('ctp-email'); } catch (e) {}
      if (!email) email = prompt('Conferma la tua email per entrare');
      if (email) {
        try {
          await au.signInWithEmailLink(auth, email, location.href);
          localStorage.removeItem('ctp-email');
        } catch (e) { console.warn(e); }
      }
      history.replaceState(null, '', location.pathname + '#profilo');
    }

    const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    let messaging = null;
    const msgOk = await ms.isSupported().catch(() => false);
    if (msgOk) messaging = ms.getMessaging(app);

    ready({
      db,
      onAuth: cb => au.onAuthStateChanged(auth, cb),
      isOrg: uid => fs.getDoc(fs.doc(store, 'organizzatori', uid)).then(s => s.exists()).catch(() => false),
      isAdmin: uid => fs.getDoc(fs.doc(store, 'admins', uid)).then(s => s.exists()).catch(() => false),
      loginGoogle: () => au.signInWithPopup(auth, new au.GoogleAuthProvider()),
      sendLink: async email => {
        await au.sendSignInLinkToEmail(auth, email, { url: location.origin + location.pathname, handleCodeInApp: true });
        try { localStorage.setItem('ctp-email', email); } catch (e) {}
      },
      loginPwd: (e, p) => au.signInWithEmailAndPassword(auth, e, p),
      register: (e, p) => au.createUserWithEmailAndPassword(auth, e, p),
      resetPwd: e => au.sendPasswordResetEmail(auth, e, { url: location.origin + location.pathname + '#profilo' }),
      logout: () => au.signOut(auth),
      pushState: () => {
        if (!('Notification' in self) || !messaging) return isIOS && !standalone() ? 'ios' : 'no';
        if (Notification.permission === 'denied') return 'denied';
        try { if (Notification.permission === 'granted' && localStorage.getItem('ctp-push')) return 'on'; } catch (e) {}
        return 'off';
      },
      enablePush: async () => {
        if (!messaging) return isIOS && !standalone() ? 'ios' : 'no';
        const perm = await Notification.requestPermission();
        if (perm !== 'granted') return perm === 'denied' ? 'denied' : 'off';
        const reg = await navigator.serviceWorker.register('sw.js');
        await navigator.serviceWorker.ready;
        const token = await ms.getToken(messaging, { vapidKey: self.VAPID_KEY, serviceWorkerRegistration: reg });
        const uid = auth.currentUser?.uid;
        if (!token || !uid) return 'off';
        await fs.setDoc(fs.doc(store, 'utenti', uid), { tokens: fs.arrayUnion(token) }, { merge: true });
        try { localStorage.setItem('ctp-push', '1'); } catch (e) {}
        return 'on';
      },
      onMessage: cb => { if (messaging) ms.onMessage(messaging, p => cb(p.data || p.notification || {})); },
    });
  } catch (e) {
    console.error('Firebase non disponibile', e);
    ready('error');
  }
}
