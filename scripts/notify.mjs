// Envoie les notifications push (lancé par GitHub Actions).
// MODE=diff      : compare data/aides.json avec le commit précédent (nouvelles aides, changements).
// MODE=deadlines : rappels J-7 et J-1 pour les aides suivies (favori).
// Secrets push : SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, APP_URL.
// Secrets groupe Telegram (facultatifs) : TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID (si absent, le bot prend le dernier groupe où on lui a écrit).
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
  const a = ev.a, sc = a.synthese?.score_global;
  if (prefs.themes?.length && !prefs.themes.includes(a.thematique)) return false;
  if (ev.followed) return true;
  if (sc != null) return sc >= (prefs.min_score ?? 40);
  return (a.opportunite?.accessibilite ?? 0) >= (prefs.min_acc ?? 5) || (a.opportunite?.score ?? 0) >= (prefs.min_opp ?? 8);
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
// ---------- Groupe Telegram (toute l'équipe) ----------
const h = s => String(s ?? '').replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const eur = n => Math.round(n).toLocaleString('fr-FR').replace(/\u202f|\u00a0/g, ' ') + ' €';
const cut = (t, n) => { t = String(t || ''); if (t.length <= n) return t; const c = t.slice(0, n), i = c.lastIndexOf('. '); return (i > n * 0.5 ? c.slice(0, i + 1) : c.replace(/\s+\S*$/, '') + '…'); };
export function telegramText(evs, app = APP) {
  const lines = evs.slice(0, 4).map(e => {
    const a = e.a, s = a.synthese || {}, g = Math.round(((+s.gain_min || 0) + (+s.gain_max || 0)) / 2 * (+s.volume_mois || 0));
    const head = e.kind === 'new' ? '🆕 Nouvelle aide' : e.kind === 'deadline' ? `⏰ Date limite dans ${e.days} j` : '✏️ Aide modifiée';
    // Reda (25/12) : formation ou accompagnement payé à 100 % = annonce très visible
    const top = s.etoile_or && e.kind === 'new' ? `⭐️⭐️⭐️ <b>ANNONCE IMPORTANTE</b> ⭐️⭐️⭐️\n<b>Nouvelle formation ou accompagnement payé par ${h(a.financeur || 'une aide publique')}</b>\n${a.cout_entreprise?.categorie === 'aucun' ? '✅ Payé à 100 % : rien à payer pour l\'entreprise' : '⚠️ Payé en partie : ' + h(a.cout_entreprise?.detail || 'reste à payer pour l\'entreprise')}\n${h(s.etoile_or)}${s.etoile_qui ? '\n👤 ' + h(s.etoile_qui) : ''}\n\n` : '';
    return top + `<b>${head} : ${h(a.nom)}</b>\n` +
      (s.gain_texte ? `💰 <b>${h(s.gain_texte)}</b>${g ? ` (≈ ${eur(g)}/mois estimés)` : ''}\n` : '') +
      (s.nature ? `${s.nature === 'produit' ? '📦 Matériel / produit' : '🧠 Service / formation / en ligne'}${s.lien ? ' · 🔗 Business de lien' : ''}${s.invest_texte ? ' · Mise de départ : ' + h(String(s.invest_texte).split(' (')[0]) : ''}\n` : '') +
      (s.difficulte ? `🎯 Difficulté pour un débutant : ${['', 'très facile', 'facile', 'moyenne', 'difficile', 'très difficile'][s.difficulte]}\n` : '') +
      (s.score_global ? `Score ${s.score_global}/100 · automatisable ${s.automatisation}/10\n` : '') +
      (s.en_clair ? `📖 En clair : ${h(cut(s.en_clair, 260))}\n` : '') +
      (s.strategie ? `💡 ${h(cut(s.strategie, 220))}\n` : (s.en_clair ? '' : `${h(a.montant_resume || '')}\n`)) +
      
      (s.glossaire?.length ? `🔤 ${s.glossaire.slice(0, 3).map(x => `<b>${h(x.mot)}</b> = ${h(x.sens)}`).join(' · ')}\n` : '') +
      `<a href="${h(app + '#/aide/' + a.id)}">Voir la fiche et donner son avis</a>`;
  });
  if (evs.length > 4) lines.push(`… et ${evs.length - 4} autre(s) : <a href="${h(app + '#/nouveautes')}">toutes les nouveautés</a>`);
  return lines.join('\n\n');
}
// Reda (25/12) : Telegram seulement pour les business où l'entreprise cliente ne paie rien (coût inconnu = pas de message).
export const gratuit = evs => evs.filter(e => e.a.cout_entreprise?.categorie === 'aucun' || e.a.synthese?.exception_formation); // + exceptions formation (Reda 25/12)
async function telegram(evs) {
  evs = gratuit(evs);
  const T = env.TELEGRAM_BOT_TOKEN; if (!T || !evs.length) return;
  const api = m => 'https://api.telegram.org/bot' + T + '/' + m;
  let chat = env.TELEGRAM_CHAT_ID;
  if (!chat) {
    const u = await fetch(api('getUpdates')).then(r => r.json()).catch(() => ({}));
    const c = (u.result || []).map(x => (x.message || x.my_chat_member || x.channel_post || {}).chat).filter(c => c && c.type !== 'private').pop();
    if (!c) { console.log('Telegram : aucun groupe trouvé. Ajoute le bot au groupe puis écris un message dans le groupe.'); return; }
    chat = c.id;
  }
  if (DRY) { console.log('[essai Telegram]\n' + telegramText(evs)); return; }
  const r = await fetch(api('sendMessage'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: chat, text: telegramText(evs), parse_mode: 'HTML', disable_web_page_preview: true }) });
  console.log('Telegram :', r.ok ? 'message envoyé au groupe' : 'échec HTTP ' + r.status);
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
  if (MODE === 'test') {
    const top = cur.filter(a => (a.synthese?.score_global || 0) > 0 && (a.cout_entreprise?.categorie === 'aucun' || a.synthese?.exception_formation)).sort((x, y) => y.synthese.score_global - x.synthese.score_global).slice(0, 3).map(a => ({ a, kind: 'new' }));
    await telegram(top);
    return;
  }
  if (MODE === 'diff') {
    const team = events.filter(e => e.kind === 'new' || e.fields.some(f => f !== 'montant_resume')).filter(e => e.a.statut !== 'fermée' || e.kind === 'change');
    team.sort((x, y) => (y.a.synthese?.score_global || 0) - (x.a.synthese?.score_global || 0));
    await telegram(team).catch(e => console.log('Telegram : erreur', e.message));
  } else {
    const soon = cur.filter(a => a.statut !== 'fermée' && (a.synthese?.score_global || 0) >= 40 && /^\d{4}-\d{2}-\d{2}/.test(a.date_limite || '')).map(a => ({ a, kind: 'deadline', days: daysTo(a.date_limite.slice(0, 10)) })).filter(e => e.days === 14 || e.days === 3);
    await telegram(soon).catch(e => console.log('Telegram : erreur', e.message));
  }
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) { console.log('Supabase non configuré : arrêt.'); return; }
  const [subs, prefs, suivi] = await Promise.all([rest('push_subs?select=*'), rest('prefs?select=*'), rest('suivi?select=user_id,aide_id,favori&favori=eq.true')]);
  const P = new Map(prefs.map(p => [p.user_id, p]));
  const F = new Map(); suivi.forEach(s => { if (!F.has(s.user_id)) F.set(s.user_id, new Set()); F.get(s.user_id).add(s.aide_id); });
  if (!DRY) webpush.setVapidDetails('mailto:noreply@example.com', env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY);
  let sent = 0, gone = 0;
  for (const s of subs) {
    const pr = Object.assign({ notify: true, themes: [], min_acc: 5, min_opp: 8, min_score: 40, deadlines: true }, P.get(s.user_id) || {});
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
    mine.sort((x, y) => (y.a.synthese?.score_global ?? 0) - (x.a.synthese?.score_global ?? 0));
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
