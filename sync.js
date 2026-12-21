// Comptes (Supabase, sur invitation), suivi personnel, préférences et abonnements push.
// Sans configuration Supabase, l'application passe en « mode local » : le suivi reste
// dans ce navigateur (localStorage) et les notifications push sont indisponibles.
// Pour les tests, window.__store peut remplacer le stockage distant (voir tests/).
(function () {
  const C = window.APP_CONFIG || {};
  const LS = 'aides:';
  const ls = {
    get(k, d) { try { const v = localStorage.getItem(LS + k); return v == null ? d : JSON.parse(v); } catch (_) { return d; } },
    set(k, v) { try { localStorage.setItem(LS + k, JSON.stringify(v)); } catch (_) {} }
  };
  const DEF_PREFS = { notify: true, themes: [], min_acc: 5, min_opp: 8, min_score: 40, deadlines: true, nom: '' };
  let sb = null, user = null, mode = 'local';
  const timers = {};

  function b64ToU8(s) {
    const p = '='.repeat((4 - s.length % 4) % 4), b = atob((s + p).replace(/-/g, '+').replace(/_/g, '/'));
    return Uint8Array.from(b, c => c.charCodeAt(0));
  }

  // Stockage local (mode local ou faux magasin de test).
  const local = {
    async suivi() { return ls.get('suivi', {}); },
    async saveSuivi(r) { const all = ls.get('suivi', {}); all[r.aide_id] = r; ls.set('suivi', all); },
    async delSuivi(id) { const all = ls.get('suivi', {}); delete all[id]; ls.set('suivi', all); },
    async prefs() { return Object.assign({}, DEF_PREFS, ls.get('prefs', {})); },
    async savePrefs(p) { ls.set('prefs', p); },
    async saveSub() {}, async delSub() {},
    async avis() { return ls.get('avis', []); },
    // Clé locale : (aide, compte, prénom), comme dans la base : deux personnes sur le même appareil ont chacune leur avis.
    async saveAvis(r) { const all = ls.get('avis', []).filter(x => !(x.aide_id === r.aide_id && x.user_id === 'moi' && (x.nom || '') === (r.nom || ''))); all.push(Object.assign({}, r, { user_id: 'moi' })); ls.set('avis', all); }
  };
  // Stockage distant Supabase (RLS : chacun ne voit que ses lignes).
  const remote = {
    async suivi() {
      const { data, error } = await sb.from('suivi').select('aide_id,statut,favori,note,updated_at');
      if (error) throw error;
      const m = {}; (data || []).forEach(r => m[r.aide_id] = r); return m;
    },
    async saveSuivi(r) {
      const { error } = await sb.from('suivi').upsert({ user_id: user.id, aide_id: r.aide_id, statut: r.statut, favori: !!r.favori, note: r.note || '', updated_at: new Date().toISOString() });
      if (error) throw error;
    },
    async delSuivi(id) { const { error } = await sb.from('suivi').delete().eq('aide_id', id); if (error) throw error; },
    async prefs() {
      const { data, error } = await sb.from('prefs').select('notify,themes,min_acc,min_opp,min_score,deadlines,nom').maybeSingle();
      if (error) throw error; return Object.assign({}, DEF_PREFS, data || {});
    },
    async savePrefs(p) {
      const { error } = await sb.from('prefs').upsert(Object.assign({ user_id: user.id, updated_at: new Date().toISOString() }, p));
      if (error) throw error;
    },
    async saveSub(s) {
      const j = s.toJSON();
      const { error } = await sb.from('push_subs').upsert({ endpoint: j.endpoint, user_id: user.id, p256dh: j.keys.p256dh, auth: j.keys.auth, device: navigator.userAgent.slice(0, 120) });
      if (error) throw error;
    },
    async delSub(endpoint) { await sb.from('push_subs').delete().eq('endpoint', endpoint); },
    // Avis partagés : tous les membres connectés voient les avis de tous, chacun ne modifie que le sien.
    async avis() {
      const { data, error } = await sb.from('avis').select('aide_id,user_id,nom,verdict,interet,commentaire,updated_at');
      if (error) throw error; return data || [];
    },
    async saveAvis(r) {
      const { error } = await sb.from('avis').upsert({ aide_id: r.aide_id, user_id: user.id, nom: r.nom || '', verdict: r.verdict || '', interet: r.interet || 0, commentaire: r.commentaire || '', updated_at: new Date().toISOString() }, { onConflict: 'aide_id,user_id,nom' });
      if (error) throw error;
    }
  };
  const store = () => window.__store || (mode === 'cloud' && user ? remote : local);

  const Sync = {
    DEF_PREFS,
    get mode() { return mode; },
    get user() { return user; },
    get cloudReady() { return !!(C.SUPABASE_URL && C.SUPABASE_KEY && window.supabase); },
    status: 'ok',
    onStatus: () => {},
    setStatus(s) { this.status = s; this.onStatus(s); },

    // Démarrage : lit la session, ou les jetons d'invitation / de récupération dans l'URL.
    async init() {
      if (!this.cloudReady) { mode = 'local'; return { state: 'local' }; }
      mode = 'cloud';
      sb = window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } });
      const h = new URLSearchParams(location.hash.replace(/^#/, ''));
      if (h.get('error')) {
        history.replaceState(null, '', location.pathname);
        return { state: 'login', error: h.get('error_code') === 'otp_expired' ? 'Le lien a expiré. Demande un nouveau lien.' : 'Le lien n\'est pas valide.' };
      }
      if (h.get('access_token') && h.get('refresh_token')) {
        const type = h.get('type');
        const { data, error } = await sb.auth.setSession({ access_token: h.get('access_token'), refresh_token: h.get('refresh_token') });
        history.replaceState(null, '', location.pathname);
        if (error) return { state: 'login', error: 'Le lien n\'est pas valide.' };
        user = data.user;
        if (type === 'invite' || type === 'recovery') return { state: 'set-password' };
        return { state: 'in' };
      }
      const { data } = await sb.auth.getSession();
      user = data.session ? data.session.user : null;
      sb.auth.onAuthStateChange((_e, s) => { user = s ? s.user : null; });
      return { state: user ? 'in' : 'login' };
    },
    async signIn(email, pw) {
      const { data, error } = await sb.auth.signInWithPassword({ email: email.trim(), password: pw });
      if (error) throw new Error(error.message.includes('Invalid') ? 'Email ou mot de passe incorrect.' : error.message);
      user = data.user;
    },
    async signOut() { if (sb) await sb.auth.signOut(); user = null; },
    async resetPassword(email) {
      const { error } = await sb.auth.resetPasswordForEmail(email.trim(), { redirectTo: location.origin + location.pathname });
      if (error) throw error;
    },
    async setPassword(pw) {
      if (pw.length < 10) throw new Error('10 caractères minimum.');
      const { error } = await sb.auth.updateUser({ password: pw });
      if (error) throw error;
    },

    // Suivi et préférences.
    async loadSuivi() { try { this.setStatus('sync'); const r = await store().suivi(); this.setStatus('ok'); return r; } catch (e) { this.setStatus('off'); return ls.get('suivi', {}); } },
    saveSuivi(row) {
      clearTimeout(timers[row.aide_id]);
      this.setStatus('sync');
      return new Promise(res => {
        timers[row.aide_id] = setTimeout(async () => {
          try { await store().saveSuivi(row); this.setStatus('ok'); res(true); } catch (e) { this.setStatus('off'); res(false); }
        }, 350);
      });
    },
    async delSuivi(id) { try { await store().delSuivi(id); this.setStatus('ok'); } catch (e) { this.setStatus('off'); } },
    async loadPrefs() { try { return await store().prefs(); } catch (e) { return Object.assign({}, DEF_PREFS); } },
    async savePrefs(p) { try { await store().savePrefs(p); this.setStatus('ok'); return true; } catch (e) { this.setStatus('off'); return false; } },

    // Avis de l'équipe.
    get me() { return mode === 'cloud' && user ? user.id : 'moi'; },
    async loadAvis() { try { const st = store(); return st.avis ? await st.avis() : []; } catch (e) { this.setStatus('off'); return []; } },
    async saveAvis(r) { try { this.setStatus('sync'); await store().saveAvis(r); this.setStatus('ok'); return true; } catch (e) { this.setStatus('off'); return false; } },

    // Notifications push.
    pushSupported() { return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window; },
    async pushState() {
      if (!this.pushSupported()) return 'unsupported';
      if (Notification.permission === 'denied') return 'denied';
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = reg && await reg.pushManager.getSubscription();
      return sub ? 'on' : 'off';
    },
    async enablePush() {
      if (!this.pushSupported()) throw new Error('Ce navigateur ne gère pas les notifications. Sur iPhone, ajoute d\'abord l\'appli à l\'écran d\'accueil.');
      if (mode !== 'cloud' || !user) throw new Error('Connecte-toi pour activer les notifications.');
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') throw new Error('Notifications refusées dans les réglages du téléphone.');
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToU8(C.VAPID_PUBLIC_KEY) });
      await store().saveSub(sub);
      return true;
    },
    async disablePush() {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = reg && await reg.pushManager.getSubscription();
      if (sub) { await store().delSub(sub.endpoint); await sub.unsubscribe(); }
    },
    async testLocalNotif() {
      const reg = await navigator.serviceWorker.ready;
      return reg.showNotification('Test : Business Aides de l\'État', { body: 'Les alertes arriveront comme ceci.', icon: 'icons/icon-192.png' });
    }
  };
  window.Sync = Sync;
})();
