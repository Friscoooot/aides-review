// Veille aides publiques : interface.
(function () {
  const TH = { "sante-securite": "Santé-sécurité", "alternance-emploi": "Alternance et emploi", "formation": "Formation", "ecologie-energie": "Écologie et énergie", "numerique": "Numérique", "innovation-rd": "Innovation", "investissement-industrie": "Industrie", "export": "Export", "creation-reprise": "Création et reprise", "handicap-inclusion": "Handicap", "autre": "Autre" };
  const ST = [['a_etudier', 'À étudier'], ['prospection', 'Prospection'], ['en_cours', 'En cours'], ['gagne', 'Gagné'], ['abandonne', 'Abandonné']];
  const STL = Object.fromEntries(ST);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = id => document.getElementById(id), app = $('app');
  const acc = a => a.opportunite?.accessibilite ?? 0, opp = a => a.opportunite?.score ?? 0;
  const stc = s => s === 'ouverte' ? 'o' : s === 'fermée' ? 'f' : 'v';
  const sc = (v, c) => `<span class="sc"><i class="${c || ''}" style="width:${(+v || 0) * 5}px"></i>${esc(v ?? '–')}</span>`;
  const ul = a => Array.isArray(a) && a.length ? `<ul>${a.map(x => `<li>${esc(typeof x === 'string' ? x : JSON.stringify(x))}</li>`).join('')}</ul>` : '<p>—</p>';
  const fr = d => /^\d{4}-\d{2}-\d{2}$/.test(d || '') ? d.split('-').reverse().join('/') : (d || '');
  const pad = n => String(n).padStart(2, '0');
  const today = () => { const n = new Date(); return `${n.getFullYear()}-${pad(n.getMonth() + 1)}-${pad(n.getDate())}`; };
  const daysTo = d => Math.round((Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) - Date.UTC(...today().split('-').map((x, i) => i === 1 ? x - 1 : +x))) / 864e5);
  const ls = { get(k, d) { try { const v = localStorage.getItem('aides:' + k); return v == null ? d : JSON.parse(v); } catch (_) { return d; } }, set(k, v) { try { localStorage.setItem('aides:' + k, JSON.stringify(v)); } catch (_) {} } };
  const link = s => /^https:\/\//.test(s?.url || '') ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.titre || s.url)}</a>` : esc(s?.titre || '');

  let D = [], S = {}, P = null, PB = null, auth = { state: 'local' }, F = Object.assign({ q: '', th: '', st: '', srt: 'acc', fav: false }, ls.get('filters', {}));
  const toast = m => { const t = $('toast'); t.textContent = m; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2600); };
  const live = () => D.filter(a => a.statut !== 'fermée');
  const byId = id => D.find(a => a.id === id);

  // ---------- En-tête utilisateur ----------
  function renderMe() {
    const s = Sync.status, lab = s === 'sync' ? 'Synchronisation…' : s === 'off' ? 'Hors ligne' : (Sync.mode === 'cloud' && Sync.user ? 'Synchronisé' : 'Mode local');
    const who = Sync.user ? esc(Sync.user.email) : (Sync.mode === 'cloud' ? '<a href="#/connexion">Se connecter</a>' : 'Sur cet appareil');
    const th = document.documentElement.dataset.theme === 'dark' ? 'Thème clair' : 'Thème sombre';
    $('me').innerHTML = `<span class="sync ${s}"><i></i>${lab}</span><span>${who}</span><span style="display:flex;gap:8px;flex-wrap:wrap"><button id="thm" type="button">${th}</button>${Sync.user ? '<button id="out" type="button">Déconnexion</button>' : ''}</span>`;
    $('thm').onclick = () => { const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = t; ls.set('theme', t); renderMe(); };
    if ($('out')) $('out').onclick = async () => { await Sync.signOut(); S = Sync.mode === 'cloud' ? {} : S; location.hash = '#/'; renderMe(); route(); };
  }
  Sync.onStatus = renderMe;

  // ---------- Cartes et lignes ----------
  const card = a => `<a class="card" href="#/aide/${esc(a.id)}"><span class="tag">${esc(TH[a.thematique] || a.thematique)} · <span class="st ${stc(a.statut)}">${esc(a.statut)}</span>${S[a.id]?.favori ? ' · <span class="star">★ suivie</span>' : ''}</span><h3>${esc(a.nom)}</h3><div>${esc(a.montant_resume)}</div><div>Accessible ${sc(acc(a))} &nbsp; Potentiel ${sc(opp(a), 'b')}</div><div class="r">${esc(a.role_reda || 'Voir la fiche')}</div></a>`;

  // ---------- Vues ----------
  function vHome() {
    const L = live(), top = [...L].sort((a, b) => acc(b) - acc(a) || opp(b) - opp(a)).slice(0, 6);
    const ok = L.filter(a => acc(a) >= 5).length;
    const soon = L.filter(a => /^\d{4}-\d{2}-\d{2}/.test(a.date_limite || '') && a.date_limite.slice(0, 10) >= today()).sort((a, b) => a.date_limite.localeCompare(b.date_limite)).slice(0, 6);
    const last = D.map(a => a.verifie_le || '').sort().pop();
    const mine = Object.values(S).filter(r => r.favori || r.statut !== 'a_etudier').length;
    return `<header class="band"><div class="wrap"><h1>${ok} aides publiques sur lesquelles bâtir une activité dès maintenant</h1>
    <p class="lede">L'État et l'Assurance Maladie financent jusqu'à 70 % de prestations que les entreprises doivent acheter à quelqu'un : formations, diagnostics, équipements. Ici, chaque aide est expliquée, notée, et reliée à une façon légale d'en faire une activité. Base mise à jour le ${esc(fr(last))}.</p>
    <div class="kpis">${[[D.length, 'aides suivies', ''], [D.filter(a => a.statut === 'ouverte').length, 'ouvertes aujourd\'hui', ''], [ok, 'accessibles sans habilitation', 'hot'], [mine, 'dans mon suivi', '']].map(([n, l, c]) => `<div><b class="${c}">${n}</b><span>${l}</span></div>`).join('')}</div></div></header>
    <section class="band" style="padding-top:0"><div class="wrap"><h2>Les meilleures opportunités pour démarrer</h2><div class="cards">${top.map(card).join('')}</div><p style="margin-top:14px"><a href="#/aides">Voir les ${D.length} aides</a></p></div></section>
    <section class="band dark"><div class="wrap"><h2>Comment on gagne de l'argent avec une aide</h2><div class="flow">
      <div><b>1. L'aide existe</b><p>L'Assurance Maladie rembourse par exemple 70 % d'une formation de prévention faite par un organisme habilité.</p></div>
      <div><b>2. L'entreprise ne le sait pas</b><p>Elle ignore l'aide ou le dossier à monter, et le prestataire habilité n'a pas le temps de prospecter.</p></div>
      <div><b>3. Tu fais le lien</b><p>Tu montes le dossier au forfait, ou tu apportes le client au prestataire contre une commission prise sur sa marge.</p></div>
      <div><b>4. Ligne rouge</b><p>Jamais de devis gonflé pour offrir le reste à charge, jamais de commission en pourcentage de la subvention.</p></div>
    </div><p style="margin-top:16px"><a href="#/guide">Lire le guide pour démarrer</a></p></div></section>
    ${soon.length ? `<section class="band"><div class="wrap"><h2>Dates limites à venir</h2><div class="dead">${soon.map(a => `<a href="#/aide/${esc(a.id)}"><b>${esc(fr(a.date_limite.slice(0, 10)))}</b><span>${esc(a.nom)}</span></a>`).join('')}</div></div></section>` : ''}`;
  }

  function rows() {
    const q = F.q.trim().toLowerCase();
    const r = D.filter(a => (!F.th || a.thematique === F.th) && (!F.st || a.statut === F.st) && (!F.fav || S[a.id]?.favori) && (!q || [a.nom, a.financeur, a.montant_resume, a.beneficiaires, a.id].join(' ').toLowerCase().includes(q)));
    r.sort(F.srt === 'nom' ? (a, b) => a.nom.localeCompare(b.nom, 'fr') : F.srt === 'opp' ? (a, b) => opp(b) - opp(a) || acc(b) - acc(a) : F.srt === 'date' ? (a, b) => (/^\d/.test(a.date_limite || '') ? a.date_limite : '9').localeCompare(/^\d/.test(b.date_limite || '') ? b.date_limite : '9') : (a, b) => (a.statut === 'fermée') - (b.statut === 'fermée') || acc(b) - acc(a) || opp(b) - opp(a));
    return r;
  }
  function drawRows() {
    const r = rows();
    $('cnt').textContent = r.length + ' aide' + (r.length > 1 ? 's' : '');
    $('lr').innerHTML = r.length ? r.map(a => `<a class="row" href="#/aide/${esc(a.id)}"><div><div class="nm">${S[a.id]?.favori ? '<span class="star">★</span> ' : ''}${esc(a.nom)}</div><div class="sub">${esc((a.montant_resume || '').slice(0, 150))}${(a.montant_resume || '').length > 150 ? '…' : ''}</div></div><div><span class="st ${stc(a.statut)}">${esc(a.statut)}</span><div class="sub">${esc(TH[a.thematique] || a.thematique)}</div></div><div><span class="sub">Accessible</span><br>${sc(acc(a))}</div><div><span class="sub">Potentiel</span><br>${sc(opp(a), 'b')}</div></a>`).join('') : '<p class="pad empty">Aucune aide ne correspond à ces filtres.</p>';
  }
  function vAides() {
    const opts = Object.entries(TH).filter(([k]) => D.some(a => a.thematique === k)).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
    return `<section class="band"><div class="wrap"><h1>Toutes les aides</h1><p class="lede">« Accessible » note la possibilité de gagner de l'argent avec l'aide en partant de zéro, sans habilitation. « Potentiel » note la taille de l'opportunité pour un prestataire déjà installé.</p>
    <div class="bar"><label class="f" for="q">Rechercher<input id="q" type="search" placeholder="FIPU, apprentissage, CEE…"></label>
    <label class="f" for="th">Thème<select id="th"><option value="">Tous</option>${opts}</select></label>
    <label class="f" for="st">Statut<select id="st"><option value="">Tous</option><option value="ouverte">Ouverte</option><option value="à venir">À venir</option><option value="à confirmer">À confirmer</option><option value="fermée">Fermée</option></select></label>
    <label class="f" for="srt">Trier par<select id="srt"><option value="acc">Accessible pour démarrer</option><option value="opp">Potentiel business</option><option value="date">Date limite</option><option value="nom">Nom</option></select></label>
    <label class="chk"><input id="fav" type="checkbox"> Seulement mes aides suivies</label><span class="count" id="cnt"></span></div>
    <div class="list"><div class="hd"><span>Aide</span><span>Statut</span><span>Accessible</span><span>Potentiel</span></div><div id="lr"></div></div></div></section>`;
  }
  function bindAides() {
    ['q', 'th', 'st', 'srt'].forEach(i => { $(i).value = F[i]; $(i).addEventListener('input', () => { F[i] = $(i).value; ls.set('filters', F); drawRows(); }); });
    $('fav').checked = F.fav; $('fav').addEventListener('change', () => { F.fav = $('fav').checked; ls.set('filters', F); drawRows(); });
    drawRows();
  }

  function vFiche(a) {
    const o = a.opportunite || {}, p = a.prestataire_requis || {}, s = S[a.id] || { aide_id: a.id, statut: 'a_etudier', favori: false, note: '' };
    const dl = /^\d{4}-\d{2}-\d{2}/.test(a.date_limite || '') ? daysTo(a.date_limite.slice(0, 10)) : null;
    return `<header class="band"><div class="wrap"><a href="#/aides">← Toutes les aides</a><p class="tag" style="margin-top:12px">${esc(TH[a.thematique] || a.thematique)} · ${esc(a.financeur)}</p><h1>${esc(a.nom)}</h1>
    <p><span class="st ${stc(a.statut)}">${esc(a.statut)}</span> · Date limite : ${esc(fr(a.date_limite) || 'non précisée')}${dl != null && dl >= 0 ? ` (dans ${dl} jour${dl > 1 ? 's' : ''})` : ''} · Accessible ${sc(acc(a))} · Potentiel ${sc(opp(a), 'b')}</p>
    <p class="big">${esc(a.montant_resume)}</p>
    ${a.nouveaute ? `<p class="warn"><b>Ce qui a changé :</b> ${esc(a.nouveaute)}</p>` : ''}
    <div class="track"><h3>Mon suivi</h3>
      <div class="seg" id="seg">${ST.map(([k, l]) => `<button type="button" data-s="${k}" aria-pressed="${s.statut === k && (S[a.id] ? true : false)}">${l}</button>`).join('')}</div>
      <label class="chk"><input id="favori" type="checkbox" ${s.favori ? 'checked' : ''}> Suivre cette aide (alertes de date limite et de changement)</label>
      <label class="f" for="note">Mes notes (prospects, partenaires, prochaines étapes)<textarea id="note">${esc(s.note)}</textarea></label>
      <span class="note" id="saved">${Sync.mode === 'cloud' && !Sync.user ? 'Connecte-toi pour synchroniser ton suivi sur tous tes appareils.' : ''}</span>
    </div></div></header>
    <section class="band" style="padding-top:0"><div class="wrap"><h2>Comment fonctionne l'aide</h2><div class="dl">
      <section><h4>Qui peut en bénéficier</h4><p>${esc(a.beneficiaires)}</p><h4>Territoire</h4><p>${esc(a.territoire)}</p></section>
      <section><h4>Ce qui est financé</h4>${ul(a.depenses_eligibles)}${a.paliers?.length ? '<h4>Paliers</h4>' + ul(a.paliers) : ''}</section>
      <section><h4>Conditions à remplir</h4>${ul(a.conditions_cles)}</section>
      <section><h4>Qui doit réaliser la prestation</h4><p>${p.oui ? esc(p.type) : 'Pas de prestataire obligatoire'}</p><h4>Démarche</h4><p>${esc(a.demarche)}</p></section>
    </div></div></section>
    <section class="band dark"><div class="wrap"><h2>Comment en faire une activité</h2><p class="big" style="color:#fff">${esc(a.role_reda || '')}</p><div class="dl">
      <section><h4>Stratégie type</h4><p>${esc(o.strategie_type)}</p><h4>Pourquoi cette note</h4><p>${esc(o.pourquoi)}</p></section>
      <section><h4>Services à vendre</h4>${ul(o.services_a_vendre)}<h4>Modèle de revenu</h4><p>${esc(o.modele_revenu)}</p></section>
      <section><h4>Entreprises à prospecter</h4>${ul(o.cibles_a_prospecter)}<h4>Partenaires à trouver</h4>${ul(o.partenaires_a_trouver)}</section>
      <section><h4>Barrière d'entrée</h4><p>${esc(a.barriere_entree || '—')}</p><h4>Délai avant le premier euro</h4><p>${esc(a.delai_premier_euro || '—')}</p><h4>Concurrence</h4><p>${esc(a.concurrence || '—')}</p><h4>Risque d'arrêt</h4><p>${esc(a.risque_arret || '—')}</p></section>
    </div></div></section>
    <section class="band"><div class="wrap"><div class="dl">
      <section class="warn"><h2>Lignes rouges</h2>${ul(a.risques_lignes_rouges)}</section>
      <section><h2>Sources officielles</h2><ul>${(a.sources || []).map(s => `<li>${link(s)}</li>`).join('')}</ul><p class="note">Confiance : ${esc(a.confiance)} · vérifiée le ${esc(fr(a.verifie_le))}</p>${a.historique?.length ? '<h4>Historique</h4>' + ul(a.historique.map(h => fr(h.date) + ' : ' + h.modif)) : ''}</section>
    </div></div></section>`;
  }
  function bindFiche(a) {
    const cur = () => S[a.id] || { aide_id: a.id, statut: 'a_etudier', favori: false, note: '' };
    const save = async patch => {
      const r = Object.assign({}, cur(), patch, { aide_id: a.id }); S[a.id] = r;
      const ok = await Sync.saveSuivi(r);
      $('saved') && ($('saved').textContent = ok ? 'Enregistré' : 'Enregistré sur cet appareil, synchronisation en attente');
    };
    $('seg').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; $('seg').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); save({ statut: b.dataset.s }); });
    $('favori').addEventListener('change', () => save({ favori: $('favori').checked }));
    $('note').addEventListener('input', () => save({ note: $('note').value }));
  }

  function vSuivi() {
    const items = Object.values(S).filter(r => byId(r.aide_id) && (r.favori || r.statut !== 'a_etudier' || r.note));
    if (Sync.mode === 'cloud' && !Sync.user) return vLogin('Connecte-toi pour voir ton suivi.');
    return `<section class="band"><div class="wrap"><h1>Mon suivi</h1><p class="lede">Les aides sur lesquelles tu travailles, par étape. Change l'étape depuis la fiche de chaque aide.</p>
    ${items.length ? '' : '<p class="empty">Rien pour l\'instant. Ouvre une aide et clique sur « Suivre cette aide » ou choisis une étape.</p>'}
    <div class="board">${ST.map(([k, l]) => { const its = items.filter(r => r.statut === k); return `<div class="col"><h3>${l}<span class="sub">${its.length}</span></h3>${its.map(r => { const a = byId(r.aide_id); return `<a class="mini" href="#/aide/${esc(a.id)}">${r.favori ? '<span class="star">★</span> ' : ''}<b>${esc(a.nom)}</b><div class="sub">${esc(fr(a.date_limite) || '')}${r.note ? ' · ' + esc(r.note.slice(0, 80)) : ''}</div></a>`; }).join('') || '<span class="empty">Aucune</span>'}</div>`; }).join('')}</div></div></section>`;
  }

  function vNouv() {
    const ev = [];
    D.forEach(a => (a.historique || []).forEach(h => ev.push({ d: h.date, a, m: h.modif })));
    ev.sort((x, y) => (y.d || '').localeCompare(x.d || ''));
    return `<section class="band"><div class="wrap"><h1>Nouveautés</h1><p class="lede">Chaque création ou modification d'aide repérée par la veille, la plus récente en haut.</p>
    <div class="dead">${ev.slice(0, 150).map(e => `<a href="#/aide/${esc(e.a.id)}"><b>${esc(fr(e.d))}</b><span><b style="color:inherit;min-width:0">${esc(e.a.nom)}</b><br><span class="sub">${esc(e.m)}</span></span></a>`).join('') || '<p class="pad empty">Aucune nouveauté.</p>'}</div></div></section>`;
  }

  function vAlertes() {
    if (Sync.mode === 'cloud' && !Sync.user) return vLogin('Connecte-toi pour régler tes alertes.');
    const p = P || Sync.DEF_PREFS;
    return `<section class="band"><div class="wrap"><h1>Alertes sur ton téléphone</h1><p class="lede">Chaque matin, la veille met la base à jour. Tu reçois une notification quand une nouvelle aide ou un changement correspond à tes critères, et quand la date limite d'une aide que tu suis approche.</p>
    <div class="track"><h3>Notifications sur cet appareil</h3><p id="pst" class="note">Vérification…</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="pri" id="pon" type="button">Activer les notifications</button><button id="poff" type="button">Désactiver</button><button id="ptest" type="button">Tester</button></div>
      <p class="note">Sur iPhone : ouvre l'appli dans Safari, Partager, « Sur l'écran d'accueil », puis ouvre-la depuis l'écran d'accueil pour activer les notifications.</p></div>
    <div class="track" style="margin-top:16px"><h3>Ce qui déclenche une alerte</h3>
      <label class="chk"><input id="pn" type="checkbox" ${p.notify ? 'checked' : ''}> Nouvelles aides et changements</label>
      <label class="f" for="pa">Score « accessible » minimum<select id="pa">${[3, 4, 5, 6, 7].map(n => `<option ${p.min_acc === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <label class="f" for="po">ou score « potentiel » minimum<select id="po">${[6, 7, 8, 9, 10].map(n => `<option ${p.min_opp === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <div><span class="note">Thèmes (aucun coché = tous)</span><div class="themes">${Object.entries(TH).map(([k, v]) => `<label class="chk"><input type="checkbox" class="pth" value="${k}" ${p.themes.includes(k) ? 'checked' : ''}> ${v}</label>`).join('')}</div></div>
      <label class="chk"><input id="pd" type="checkbox" ${p.deadlines ? 'checked' : ''}> Rappels 7 jours et 1 jour avant la date limite des aides que je suis</label>
      <div><button class="pri" id="psave" type="button">Enregistrer</button> <span id="pmsg" class="note"></span></div></div></div></section>`;
  }
  async function bindAlertes() {
    if (!$('pst')) return;
    const upd = async () => { const s = await Sync.pushState(); $('pst').textContent = { on: 'Activées sur cet appareil.', off: 'Désactivées sur cet appareil.', denied: 'Bloquées dans les réglages du navigateur ou du téléphone.', unsupported: 'Ce navigateur ne gère pas les notifications push.' }[s]; $('pon').disabled = s === 'on' || s === 'unsupported'; $('poff').disabled = s !== 'on'; };
    upd();
    $('pon').onclick = async () => { try { await Sync.enablePush(); toast('Notifications activées'); } catch (e) { toast(e.message); } upd(); };
    $('poff').onclick = async () => { await Sync.disablePush(); toast('Notifications désactivées'); upd(); };
    $('ptest').onclick = async () => { try { if (Notification.permission !== 'granted') await Notification.requestPermission(); await Sync.testLocalNotif(); } catch (e) { toast('Test impossible : ' + e.message); } };
    $('psave').onclick = async () => {
      P = { notify: $('pn').checked, min_acc: +$('pa').value, min_opp: +$('po').value, deadlines: $('pd').checked, themes: [...document.querySelectorAll('.pth:checked')].map(x => x.value) };
      const ok = await Sync.savePrefs(P); $('pmsg').textContent = ok ? 'Enregistré' : 'Échec de l\'enregistrement, réessaie.';
    };
  }

  function vGuide() {
    if (PB === null) { fetch('data/playbooks.md').then(r => r.ok ? r.text() : '').then(t => { PB = t; if (location.hash === '#/guide') route(); }).catch(() => { PB = ''; route(); }); return '<p class="pad">Chargement du guide…</p>'; }
    const html = PB && window.marked ? marked.parse(PB.replace(/<[^>]*>/g, '')) : '<p>Le guide n\'a pas pu être chargé.</p>';
    return `<section class="band"><div class="wrap"><div class="md">${html}</div></div></section>`;
  }

  function vLogin(msg, err) {
    if (Sync.mode !== 'cloud') return `<section class="band"><div class="wrap"><h1>Comptes pas encore activés</h1><p class="lede">L'application fonctionne pour l'instant sur cet appareil uniquement. Les comptes arrivent dès que la base Supabase est branchée.</p></div></section>`;
    return `<section class="band"><div class="wrap"><h1>Connexion</h1><p class="lede">${esc(msg || 'Accès sur invitation uniquement.')}</p>
    <form class="login" id="lf"><label class="f" for="em">Email<input id="em" type="email" autocomplete="username" required></label>
    <label class="f" for="pw">Mot de passe<input id="pw" type="password" autocomplete="current-password" required></label>
    <p class="err" id="lerr">${esc(err || '')}</p><button class="pri" type="submit">Se connecter</button><button type="button" id="forgot">Mot de passe oublié ?</button></form></div></section>`;
  }
  function bindLogin() {
    if (!$('lf')) return;
    $('lf').addEventListener('submit', async e => { e.preventDefault(); $('lerr').textContent = ''; try { await Sync.signIn($('em').value, $('pw').value); await loadUser(); renderMe(); location.hash = '#/'; route(); } catch (x) { $('lerr').textContent = x.message; } });
    $('forgot').onclick = async () => { const em = $('em').value; if (!em) { $('lerr').textContent = 'Indique ton email.'; return; } try { await Sync.resetPassword(em); toast('Email de réinitialisation envoyé'); } catch (x) { $('lerr').textContent = x.message; } };
  }
  function vSetPw() {
    return `<section class="band"><div class="wrap"><h1>Choisis ton mot de passe</h1><form class="login" id="sf"><label class="f" for="np">Nouveau mot de passe (10 caractères minimum)<input id="np" type="password" autocomplete="new-password" minlength="10" required></label><p class="err" id="serr"></p><button class="pri" type="submit">Enregistrer</button></form></div></section>`;
  }
  function bindSetPw() {
    if (!$('sf')) return;
    $('sf').addEventListener('submit', async e => { e.preventDefault(); try { await Sync.setPassword($('np').value); auth.state = 'in'; await loadUser(); toast('Mot de passe enregistré'); location.hash = '#/'; route(); } catch (x) { $('serr').textContent = x.message; } });
  }

  // ---------- Routeur ----------
  function route() {
    const h = location.hash.replace(/^#\/?/, '');
    const [v, id] = h.split('/');
    const key = v === 'aide' ? 'aides' : (v || 'home');
    document.querySelectorAll('#nav a,#tabs a').forEach(a => a.classList.toggle('on', a.dataset.v === key));
    let title = 'Veille aides publiques';
    if (auth.state === 'set-password') { app.innerHTML = vSetPw(); bindSetPw(); }
    else if (v === 'aide') { const a = byId(decodeURIComponent(id || '')); app.innerHTML = a ? vFiche(a) : vHome(); if (a) { bindFiche(a); title = a.nom; } }
    else if (v === 'aides') { app.innerHTML = vAides(); bindAides(); title = 'Toutes les aides'; }
    else if (v === 'suivi') { app.innerHTML = vSuivi(); bindLogin(); title = 'Mon suivi'; }
    else if (v === 'nouveautes') { app.innerHTML = vNouv(); title = 'Nouveautés'; }
    else if (v === 'alertes') { app.innerHTML = vAlertes(); bindAlertes(); bindLogin(); title = 'Alertes'; }
    else if (v === 'guide') { app.innerHTML = vGuide(); title = 'Démarrer une activité'; }
    else if (v === 'connexion') { app.innerHTML = vLogin(null, auth.error); bindLogin(); title = 'Connexion'; }
    else { app.innerHTML = vHome(); }
    document.title = title;
    window.scrollTo(0, 0);
  }

  async function loadUser() { S = await Sync.loadSuivi(); P = await Sync.loadPrefs(); }

  async function start() {
    window.addEventListener('error', e => { (window.__errors = window.__errors || []).push(String(e.message)); });
    if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
    auth = await Sync.init();
    renderMe();
    try { const r = await fetch('data/aides.json', { cache: 'no-cache' }); D = await r.json(); } catch (e) { app.innerHTML = '<p class="pad">La base n\'a pas pu être chargée. Vérifie ta connexion.</p>'; return; }
    if (auth.state === 'in' || auth.state === 'local' || window.__store) await loadUser();
    window.addEventListener('hashchange', route);
    window.addEventListener('focus', async () => { if (Sync.user) { S = await Sync.loadSuivi(); } });
    if (auth.error) location.hash = '#/connexion';
    route();
    window.__ready = true;
  }
  start();
})();
