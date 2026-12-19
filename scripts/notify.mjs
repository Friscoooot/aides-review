// Envoie les notifications push (lancé par GitHub Actions).
// MODE=diff      : compare data/aides.json avec le commit précédent (nouvelles aides, changements).
// MODE=deadlines : rappels J-7 et J-1 pour les aides suivies (favori).
// Secrets requis : SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, APP_URL.
// DRY_RUN=1 : affiche ce qui serait envoyé, sans rien envoyer.
import fs from 'node:fs';
import { execSync } from 'node:child_process';
import webpush from 'web-push';

const env = process.env, MODE = env.MODE || 'diff', DRY = env.DRY_RUN === '1';
const APP = (env.APP_URL || '').replace(/\/?$/, '/');
const KEYS = ['montant_resume', 'statut', 'date_limite', 'taux', 'plafond'];

export function diff(prev, cur) {
  const p = new Map(prev.map(a => [a.id, a])), out = [];
  for (const a of cur) {
    const o = p.get(a.id);
    if (!o) { out.push({ a, kind: 'new' }); continue; }
    const ch = KEYS.filter(k => JSON.stringify(o[k]) !== JSON.stringify(a[k]));
    if (ch.length) out.push({ a, kind: 'change', fields: ch, from: o });
  }
  return out;
}
export function matches(ev, prefs) {
  if (!prefs.notify) return false;
  const a = ev.a, acc = a.opportunite?.accessibilite ?? 0, opp = a.opportunite?.score ?? 0;
  if (prefs.themes?.length && !prefs.themes.includes(a.thematique)) return false;
  return acc >= (prefs.min_acc ?? 5) || opp >= (prefs.min_opp ?? 8) || ev.followed;
}
export function message(evs) {
  const e = evs[0], a = e.a;
  const head = e.kind === 'new' ? 'Nouvelle aide' : e.kind === 'deadline' ? `Date limite dans ${e.days} jour${e.days > 1 ? 's' : ''}` : 'Aide modifiée';
  const extra = evs.length > 1 ? ` (+${evs.length - 1} autre${evs.length > 2 ? 's' : ''})` : '';
  return {
    title: `${head} : ${a.nom}`.slice(0, 110),
    body: `${a.montant_resume || ''}`.slice(0, 160) + extra,
    url: evs.length > 1 ? APP + '#/nouveautes' : APP + '#/aide/' + a.id,
    tag: 'aides-' + (evs.length > 1 ? 'lot' : a.id)
  };
}
const daysTo = d => Math.round((Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) - Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate())) / 864e5);

async function rest(path, opt = {}) {
  const r = await fetch(env.SUPABASE_URL.replace(/\/$/, '') + '/rest/v1/' + path, Object.assign({ headers: Object.assign({ apikey: env.SUPABASE_SERVICE_ROLE_KEY, 'Content-Type': 'application/json' }, /^eyJ/.test(env.SUPABASE_SERVICE_ROLE_KEY) ? { Authorization: 'Bearer ' + env.SUPABASE_SERVICE_ROLE_KEY } : {}) }, opt));
  if (!r.ok) throw new Error(path + ' -> HTTP ' + r.status);
  return r.status === 204 ? null : r.json();
}

async function main() {
  const cur = JSON.parse(fs.readFileSync('data/aides.json', 'utf8'));
  let events = [];
  if (MODE === 'diff') {
    let prev = [];
    try { prev = JSON.parse(execSync('git show HEAD~1:data/aides.json', { encoding: 'utf8', maxBuffer: 1 << 26 })); } catch (_) { console.log('Pas de version précédente : aucune notification.'); return; }
    events = diff(prev, cur);
  }
  console.log(`Mode ${MODE} : ${events.length} événement(s) dans la base.`);
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) { console.log('Supabase non configuré : arrêt.'); return; }
  const [subs, prefs, suivi] = await Promise.all([rest('push_subs?select=*'), rest('prefs?select=*'), rest('suivi?select=user_id,aide_id,favori&favori=eq.true')]);
  const P = new Map(prefs.map(p => [p.user_id, p]));
  const F = new Map(); suivi.forEach(s => { if (!F.has(s.user_id)) F.set(s.user_id, new Set()); F.get(s.user_id).add(s.aide_id); });
  if (!DRY) webpush.setVapidDetails('mailto:noreply@example.com', env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY);
  let sent = 0, gone = 0;
  for (const s of subs) {
    const pr = Object.assign({ notify: true, themes: [], min_acc: 5, min_opp: 8, deadlines: true }, P.get(s.user_id) || {});
    const fav = F.get(s.user_id) || new Set();
    let mine;
    if (MODE === 'deadlines') {
      if (!pr.deadlines) continue;
      mine = cur.filter(a => fav.has(a.id) && a.statut !== 'fermée' && /^\d{4}-\d{2}-\d{2}/.test(a.date_limite || ''))
        .map(a => ({ a, kind: 'deadline', days: daysTo(a.date_limite.slice(0, 10)) })).filter(e => e.days === 7 || e.days === 1);
    } else {
      mine = events.map(e => Object.assign({ followed: fav.has(e.a.id) }, e)).filter(e => matches(e, pr));
    }
    if (!mine.length) continue;
    mine.sort((x, y) => (y.a.opportunite?.accessibilite ?? 0) - (x.a.opportunite?.accessibilite ?? 0));
    const msg = message(mine);
    if (DRY) { console.log('[essai]', s.user_id, JSON.stringify(msg)); sent++; continue; }
    try { await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(msg), { TTL: 86400 }); sent++; }
    catch (e) {
      if (e.statusCode === 404 || e.statusCode === 410) { await rest('push_subs?endpoint=eq.' + encodeURIComponent(s.endpoint), { method: 'DELETE' }); gone++; }
      else console.log('Échec d\'envoi :', e.statusCode || e.message);
    }
  }
  console.log(`${sent} notification(s) envoyée(s), ${gone} abonnement(s) expiré(s) supprimé(s).`);
}
if (import.meta.url === `file://${process.argv[1]}`) main().catch(e => { console.error(e.message); process.exit(1); });
