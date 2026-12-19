// Business Aides de l'État : interface.
(function () {
  const TH = { "sante-securite": "Santé-sécurité", "alternance-emploi": "Alternance et emploi", "formation": "Formation", "ecologie-energie": "Écologie et énergie", "numerique": "Numérique", "innovation-rd": "Innovation", "investissement-industrie": "Industrie", "export": "Export", "creation-reprise": "Création et reprise", "handicap-inclusion": "Handicap", "autre": "Autre" };
  const ST = [['a_etudier', 'À étudier'], ['prospection', 'Prospection'], ['en_cours', 'En cours'], ['gagne', 'Gagné'], ['abandonne', 'Abandonné']];
  const STL = Object.fromEntries(ST);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = id => document.getElementById(id), app = $('app');
  const acc = a => a.opportunite?.accessibilite ?? 0;
  const stc = s => s === 'ouverte' ? 'o' : s === 'fermée' ? 'f' : 'v';
    const ul = a => Array.isArray(a) && a.length ? `<ul>${a.map(x => `<li>${esc(typeof x === 'string' ? x : JSON.stringify(x))}</li>`).join('')}</ul>` : '<p>—</p>';
  const fr = d => /^\d{4}-\d{2}-\d{2}$/.test(d || '') ? d.split('-').reverse().join('/') : (d || '');
  const pad = n => String(n).padStart(2, '0');
  const today = () => { const n = new Date(); return `${n.getFullYear()}-${pad(n.getMonth() + 1)}-${pad(n.getDate())}`; };
  const daysTo = d => Math.round((Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) - Date.UTC(...today().split('-').map((x, i) => i === 1 ? x - 1 : +x))) / 864e5);
  const ls = { get(k, d) { try { const v = localStorage.getItem('aides:' + k); return v == null ? d : JSON.parse(v); } catch (_) { return d; } }, set(k, v) { try { localStorage.setItem('aides:' + k, JSON.stringify(v)); } catch (_) {} } };
  const link = s => /^https:\/\//.test(s?.url || '') ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.titre || s.url)}</a>` : esc(s?.titre || '');

  let D = [], S = {}, P = null, PB = null, auth = { state: 'local' }, F = Object.assign({ q: '', th: '', st: '', srt: 'score', fav: false, val: false }, ls.get('filters', {}));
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
    if ($('out')) $('out').onclick = async () => { await Sync.signOut(); if (Sync.mode === 'cloud') { S = {}; A = []; P = null; } location.hash = '#/'; renderMe(); route(); };
  }
  Sync.onStatus = renderMe;

  // ---------- Synthèse business ----------
  const syn = a => a.synthese || {};
  const closed = a => a.statut === 'fermée' || !(syn(a).score_global > 0);
  const gMois = a => { const s = syn(a); return Math.round(((+s.gain_min || 0) + (+s.gain_max || 0)) / 2 * (+s.volume_mois || 0)); };
  const eur = n => (Math.round(n / 100) * 100).toLocaleString('fr-FR').replace(/\u202f|\u00a0/g, ' ') + ' €';
  const habL = h => h >= 8 ? 'Aucune' : h >= 5 ? 'Légère' : 'Lourde';
  const effL = e => ['', 'Faible', 'Moyen', 'Élevé'][e] || '–';
  const MT = { prestataire: 'Prestataire', apporteur: 'Apporteur', montage: 'Montage de dossier', original: 'Idée originale' };
  const ring = (v, big) => { const r = big ? 34 : 22, c = 2 * Math.PI * r, w = big ? 84 : 56; return `<span class="ring${big ? ' big' : ''}" title="Score global ${+v || 0}/100"><svg viewBox="0 0 ${w} ${w}" width="${w}" height="${w}" aria-hidden="true"><circle cx="${w / 2}" cy="${w / 2}" r="${r}" class="bg"/><circle cx="${w / 2}" cy="${w / 2}" r="${r}" class="fg" style="--c:${c.toFixed(1)};--o:${(c * (1 - (+v || 0) / 100)).toFixed(1)}"/></svg><b>${+v || 0}</b></span>`; };
  const bar = (v, max) => `<span class="bar10" aria-label="${v} sur ${max}"><i style="--w:${Math.max(0, Math.min(1, (+v || 0) / max)) * 100}%"></i></span>`;
  const sortScore = (x, y) => closed(x) - closed(y) || (syn(y).score_global || 0) - (syn(x).score_global || 0) || gMois(y) - gMois(x);

  // ---------- Avis de l'équipe ----------
  const TEAM = ['Reda', 'Nasrat', 'Samy'];
  const VD = { valide: ['Validé', 'ok'], interesse: ['Intéressé', 'int'], a_creuser: ['À creuser', 'mid'], non: ['Pas pour nous', 'no'] };
  let A = [];
  const myName = () => (P && P.nom) || '';
  const avisOf = id => A.filter(r => r.aide_id === id && (r.verdict || r.interet || r.commentaire));
  const team = id => { const L = avisOf(id), out = L.map(r => ({ n: r.nom || 'Membre', r })); TEAM.forEach(n => { if (!out.some(x => x.n.toLowerCase() === n.toLowerCase())) out.push({ n, r: null }); }); return out.sort((x, y) => { const ix = TEAM.indexOf(x.n), iy = TEAM.indexOf(y.n); return (ix < 0 ? 99 : ix) - (iy < 0 ? 99 : iy) || x.n.localeCompare(y.n, 'fr'); }); };
  const dots = id => `<span class="dots">${team(id).map(({ n, r }) => `<i class="av ${r ? (VD[r.verdict] || ['', 'mid'])[1] : 'none'}" title="${esc(n)} : ${esc(r ? (VD[r.verdict]?.[0] || 'avis donné') : 'pas encore d\'avis')}">${esc(n[0])}</i>`).join('')}</span>`;
  const validees = () => D.filter(a => avisOf(a.id).some(r => r.verdict === 'valide')).length;

  // ---------- Carte d'opportunité ----------
  function opp(a, i) {
    const s = syn(a), cl = closed(a);
    return `<article class="opp${cl ? ' cl' : ''}" style="--i:${Math.min(i, 12)}" data-id="${esc(a.id)}">
      <div class="ot">${cl ? '<span class="rk">—</span>' : `<span class="rk">#${esc(s.rang)}</span>`}${ring(cl ? 0 : s.score_global)}
        <div class="oh"><p class="tag">${esc(TH[a.thematique] || a.thematique)} · <span class="st ${stc(a.statut)}">${esc(a.statut)}</span>${S[a.id]?.favori ? ' · <span class="star">★ suivie</span>' : ''}</p><h3><a href="#/aide/${esc(a.id)}">${esc(a.nom)}</a></h3><p class="ac">${esc(s.accroche || a.role_reda || '')}</p></div>${dots(a.id)}</div>
      <div class="kp">
        <div class="k hot"><span>Gain estimé</span><b>${cl ? '—' : '≈ ' + eur(gMois(a)) + '<small>/mois</small>'}</b><em>${esc(s.gain_texte || '')}</em></div>
        <div class="k"><span>Temps / client</span><b class="t">${esc(s.temps_texte || '–')}</b><em>1er euro : ${esc(s.delai_texte || '–')}</em></div>
        <div class="k"><span>Automatisable</span><b>${+s.automatisation || 0}<small>/10</small></b>${bar(s.automatisation, 10)}</div>
        <div class="k"><span>Habilitation</span><b>${habL(+s.habilitation || 0)}</b>${bar(s.habilitation, 10)}</div>
      </div>
      <button type="button" class="more" aria-expanded="false">Voir la stratégie <i aria-hidden="true"></i></button>
      <div class="exp"><div>
        <p class="strat">${esc(s.strategie || '')}</p>
        ${s.modeles?.length ? `<div class="mods">${s.modeles.map(m => `<div class="mod"><span class="mt ${esc(m.type)}">${esc(MT[m.type] || m.type)}</span><b>${esc(m.titre)}</b><p>${esc(m.comment)}</p><em>${esc(m.gain || '')}</em></div>`).join('')}</div>` : ''}
        ${s.etapes?.length ? `<h4>Par où commencer</h4><ol class="steps">${s.etapes.map(e => `<li>${esc(e)}</li>`).join('')}</ol>` : ''}
        ${s.automatisation_comment ? `<p class="note"><b>Ce qui s'automatise :</b> ${esc(s.automatisation_comment)}</p>` : ''}
        ${s.attention ? `<p class="warn">${esc(s.attention)}</p>` : ''}
        <a class="btn pri" href="#/aide/${esc(a.id)}">Fiche complète et avis</a>
      </div></div></article>`;
  }
  function bindOpps(root) {
    root.addEventListener('click', e => { const b = e.target.closest('.more'); if (!b) return; const c = b.closest('.opp'), o = !c.classList.contains('open'); c.classList.toggle('open', o); b.setAttribute('aria-expanded', o); b.firstChild.textContent = o ? 'Masquer ' : 'Voir la stratégie '; });
  }

  // ---------- Vues ----------
  function vHome() {
    const L = D.filter(a => !closed(a)).sort(sortScore), top = L.slice(0, 10);
    const sansHab = L.filter(a => (syn(a).habilitation || 0) >= 8).length;
    const best = L.length ? Math.max(...L.map(gMois)) : 0;
    const last = D.map(a => a.verifie_le || '').sort().pop();
    return `<header class="band hero"><div class="wrap"><p class="kick">Business Aides de l'État</p><h1>Les business les plus rentables, automatisables et accessibles grâce aux aides publiques</h1>
    <p class="lede">Classement de ${D.length} aides selon ce qu'elles peuvent te rapporter, le temps qu'elles demandent, ce qui s'automatise et l'habilitation nécessaire. Clique sur « Voir la stratégie » pour le détail. Base vérifiée le ${esc(fr(last))}.</p>
    <div class="kpis">${[[L.length, 'opportunités classées', ''], [eur(best), 'par mois pour la meilleure', 'hot'], [sansHab, 'sans habilitation', ''], [validees(), 'validées par l\'équipe', '']].map(([n, l, c]) => `<div><b class="${c}">${n}</b><span>${l}</span></div>`).join('')}</div></div></header>
    <section class="band" style="padding-top:0"><div class="wrap"><div class="h2row"><h2>Top 10 à lancer</h2><a href="#/aides">Voir tout le classement</a></div>
    <p class="note">Score sur 100 : 35 % gain mensuel estimé, 30 % automatisation, 20 % absence d'habilitation, 15 % accessibilité. Les gains sont des estimations prudentes à vérifier sur le terrain.</p>
    <div class="opps" id="opps">${top.map(opp).join('')}</div></div></section>
    <section class="band dark"><div class="wrap"><h2>Comment on gagne de l'argent avec une aide</h2><div class="flow">
      <div><b>1. L'aide existe</b><p>L'Assurance Maladie rembourse par exemple 70 % d'un équipement ou d'une formation de prévention.</p></div>
      <div><b>2. L'entreprise ne le sait pas</b><p>Elle ignore l'aide ou le dossier à monter, et le prestataire n'a pas le temps de prospecter.</p></div>
      <div><b>3. Tu fais le lien</b><p>Tu montes le dossier au forfait, ou tu apportes le client au prestataire contre un forfait.</p></div>
      <div><b>4. Ligne rouge</b><p>Jamais de devis gonflé pour offrir le reste à charge, jamais de commission en pourcentage de la subvention.</p></div>
    </div></div></section>`;
  }

  function rows() {
    const q = F.q.trim().toLowerCase();
    const r = D.filter(a => (!F.th || a.thematique === F.th) && (!F.st || a.statut === F.st) && (!F.fav || S[a.id]?.favori) && (!F.val || avisOf(a.id).some(x => x.verdict === 'valide')) && (!q || [a.nom, a.financeur, a.montant_resume, a.beneficiaires, a.id, syn(a).accroche].join(' ').toLowerCase().includes(q)));
    const k = { gain: a => gMois(a), auto: a => syn(a).automatisation || 0, hab: a => syn(a).habilitation || 0, acc: a => acc(a) }[F.srt];
    if (F.srt === 'nom') r.sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
    else if (F.srt === 'date') r.sort((a, b) => (/^\d/.test(a.date_limite || '') ? a.date_limite : '9').localeCompare(/^\d/.test(b.date_limite || '') ? b.date_limite : '9'));
    else if (k) r.sort((a, b) => closed(a) - closed(b) || k(b) - k(a) || sortScore(a, b));
    else r.sort(sortScore);
    return r;
  }
  function drawRows() {
    const r = rows();
    $('cnt').textContent = r.length + ' aide' + (r.length > 1 ? 's' : '');
    $('lr').innerHTML = r.length ? r.map(opp).join('') : '<p class="pad empty">Aucune aide ne correspond à ces filtres.</p>';
  }
  function vAides() {
    const opts = Object.entries(TH).filter(([k]) => D.some(a => a.thematique === k)).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
    return `<section class="band"><div class="wrap"><h1>Le classement complet</h1><p class="lede">Toutes les aides, de la plus intéressante à la moins intéressante pour toi. Change le tri pour voir d'abord ce qui rapporte le plus ou ce qui s'automatise le mieux.</p>
    <div class="bar"><label class="f" for="q">Rechercher<input id="q" type="search" placeholder="FIPU, apprentissage, CEE…"></label>
    <label class="f" for="srt">Trier par<select id="srt"><option value="score">Score global</option><option value="gain">Gain mensuel</option><option value="auto">Automatisation</option><option value="hab">Sans habilitation</option><option value="acc">Accessibilité</option><option value="date">Date limite</option><option value="nom">Nom</option></select></label>
    <label class="f" for="th">Thème<select id="th"><option value="">Tous</option>${opts}</select></label>
    <label class="f" for="st">Statut<select id="st"><option value="">Tous</option><option value="ouverte">Ouverte</option><option value="à venir">À venir</option><option value="à confirmer">À confirmer</option><option value="fermée">Fermée</option></select></label>
    <label class="chk"><input id="val" type="checkbox"> Validées par l'équipe</label>
    <label class="chk"><input id="fav" type="checkbox"> Mes aides suivies</label><span class="count" id="cnt"></span></div>
    <div class="opps" id="lr"></div></div></section>`;
  }
  function bindAides() {
    if (!['score', 'gain', 'auto', 'hab', 'acc', 'date', 'nom'].includes(F.srt)) F.srt = 'score';
    ['q', 'th', 'st', 'srt'].forEach(i => { $(i).value = F[i]; $(i).addEventListener('input', () => { F[i] = $(i).value; ls.set('filters', F); drawRows(); }); });
    ['fav', 'val'].forEach(i => { $(i).checked = !!F[i]; $(i).addEventListener('change', () => { F[i] = $(i).checked; ls.set('filters', F); drawRows(); }); });
    bindOpps($('lr'));
    drawRows();
  }

  function vAvis(a) {
    const mine = A.find(r => r.aide_id === a.id && r.user_id === Sync.me) || { verdict: '', interet: 0, commentaire: '' };
    const need = Sync.mode === 'cloud' && !Sync.user;
    return `<aside class="panel" id="avis"><h3>Avis de l'équipe</h3>
      <div class="tm">${team(a.id).map(({ n, r }) => `<div class="tr"><i class="av ${r ? (VD[r.verdict] || ['', 'mid'])[1] : 'none'}">${esc(n[0])}</i><div><b>${esc(n)}</b> ${r && VD[r.verdict] ? `<span class="vd ${VD[r.verdict][1]}">${VD[r.verdict][0]}</span>` : '<span class="sub">pas encore d\'avis</span>'}${r && r.interet ? (k => `<div class="stars" aria-label="Intérêt ${k} sur 5">${'★'.repeat(k)}<span>${'★'.repeat(5 - k)}</span></div>`)(Math.max(0, Math.min(5, r.interet | 0))) : ''}${r && r.commentaire ? `<p class="cm">${esc(r.commentaire)}</p>` : ''}</div></div>`).join('')}</div>
      ${need ? '<p class="note"><a href="#/connexion">Connecte-toi</a> pour donner ton avis.</p>' : `<div class="my"><h4>Mon avis${myName() ? ' (' + esc(myName()) + ')' : ''}</h4>
        ${myName() ? '' : `<label class="f" for="who">Je suis<select id="who"><option value="">Choisir…</option>${TEAM.map(n => `<option>${n}</option>`).join('')}<option value="Autre">Autre</option></select></label>`}
        <div class="seg sm" id="vd">${Object.entries(VD).map(([k, [l, c]]) => `<button type="button" class="${c}" data-v="${k}" aria-pressed="${mine.verdict === k}">${l}</button>`).join('')}</div>
        <div class="rate" id="rate" role="group" aria-label="Intérêt">${[1, 2, 3, 4, 5].map(n => `<button type="button" data-n="${n}" aria-pressed="${n <= mine.interet}" aria-label="Intérêt ${n} sur 5">★</button>`).join('')}<span class="note">intérêt</span></div>
        <textarea id="cmt" placeholder="Un commentaire pour l'équipe (facultatif)" maxlength="1000">${esc(mine.commentaire)}</textarea>
        <button class="pri" id="sav" type="button">Enregistrer mon avis</button><span class="note" id="amsg"></span></div>`}
    </aside>`;
  }
  function bindAvis(a) {
    if (!$('sav')) return;
    const st = { verdict: '', interet: 0 };
    const mine = A.find(r => r.aide_id === a.id && r.user_id === Sync.me); if (mine) Object.assign(st, { verdict: mine.verdict, interet: mine.interet });
    $('vd').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; st.verdict = st.verdict === b.dataset.v ? '' : b.dataset.v; $('vd').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x.dataset.v === st.verdict)); });
    $('rate').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; st.interet = +b.dataset.n === st.interet ? 0 : +b.dataset.n; $('rate').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', +x.dataset.n <= st.interet)); });
    $('sav').onclick = async () => {
      let nom = myName();
      if (!nom) { nom = $('who') ? $('who').value : ''; if (!nom) { $('amsg').textContent = 'Choisis ton prénom.'; return; } P = Object.assign({}, P || Sync.DEF_PREFS, { nom }); await Sync.savePrefs(P); }
      const r = { aide_id: a.id, user_id: Sync.me, nom, verdict: st.verdict, interet: st.interet, commentaire: $('cmt').value.trim() };
      const ok = await Sync.saveAvis(r);
      if (ok) { A = A.filter(x => !(x.aide_id === a.id && x.user_id === Sync.me)).concat(r); $('avis').outerHTML = vAvis(a); bindAvis(a); const n = avisOf(a.id).length; $('fab').textContent = 'Avis de l\'équipe' + (n ? ' (' + n + ')' : ''); toast('Avis enregistré'); }
      else $('amsg').textContent = 'Échec de l\'enregistrement, réessaie.';
    };
  }

  function vFiche(a) {
    const o = a.opportunite || {}, p = a.prestataire_requis || {}, s = S[a.id] || { aide_id: a.id, statut: 'a_etudier', favori: false, note: '' }, y = syn(a), cl = closed(a);
    const dl = /^\d{4}-\d{2}-\d{2}/.test(a.date_limite || '') ? daysTo(a.date_limite.slice(0, 10)) : null;
    const n = avisOf(a.id).length;
    return `<div class="fiche"><div class="fm">
    <header class="band"><a href="#/aides">← Classement</a><p class="tag" style="margin-top:12px">${esc(TH[a.thematique] || a.thematique)} · ${esc(a.financeur)} · <span class="st ${stc(a.statut)}">${esc(a.statut)}</span>${a.date_limite ? (dl != null ? ` · Date limite ${esc(fr(a.date_limite.slice(0, 10)))}${dl >= 0 ? ` (J-${dl})` : ''}` : ` · Échéance : ${esc(a.date_limite)}`) : ''}</p>
    <h1>${esc(a.nom)}</h1><p class="big">${esc(y.accroche || a.montant_resume)}</p>
    <div class="tiles">
      <div class="tile sc0">${ring(cl ? 0 : y.score_global, true)}<span>${cl ? (a.statut === 'fermée' ? 'Aide fermée' : 'Pas de business rentable identifié') : 'Rang ' + esc(y.rang) + ' sur ' + D.length}</span></div>
      <div class="tile hot"><span>Gain estimé</span><b>${cl ? '—' : '≈ ' + eur(gMois(a)) + '<small>/mois</small>'}</b><em>${esc(y.gain_texte || '')}${y.volume_mois ? ' · ' + esc(y.volume_mois) + ' clients/mois' : ''}</em></div>
      <div class="tile"><span>Temps / client</span><b class="t">${esc(y.temps_texte || '–')}</b><em>Effort ${effL(y.effort)}</em></div>
      <div class="tile"><span>Premier euro</span><b class="t">${esc(y.delai_texte || '–')}</b></div>
      <div class="tile"><span>Automatisable</span><b>${+y.automatisation || 0}<small>/10</small></b>${bar(y.automatisation, 10)}</div>
      <div class="tile"><span>Habilitation</span><b>${habL(+y.habilitation || 0)}</b>${bar(y.habilitation, 10)}</div>
    </div>
    <p class="mtop"><b>Montant de l'aide :</b> ${esc(a.montant_resume)}</p>
    </header>
    <section class="band" style="padding-top:0"><h2>La stratégie</h2><p class="strat big2">${esc(y.strategie || o.strategie_type || '')}</p>
      ${y.modeles?.length ? `<div class="mods">${y.modeles.map(m => `<div class="mod"><span class="mt ${esc(m.type)}">${esc(MT[m.type] || m.type)}</span><b>${esc(m.titre)}</b><p>${esc(m.comment)}</p><em>${esc(m.gain || '')}</em></div>`).join('')}</div>` : ''}
      ${y.etapes?.length ? `<h3 style="margin-top:22px">Par où commencer</h3><ol class="steps">${y.etapes.map(e => `<li>${esc(e)}</li>`).join('')}</ol>` : ''}
      ${y.automatisation_comment ? `<p class="note"><b>Ce qui s'automatise :</b> ${esc(y.automatisation_comment)}</p>` : ''}
      ${y.attention ? `<p class="warn">${esc(y.attention)}</p>` : ''}
    </section>
    <section class="band" style="padding-top:0"><h2>Les détails</h2>
      ${a.nouveaute ? `<details class="acc"><summary>Ce qui a changé récemment</summary><div class="dl"><section><p>${esc(a.nouveaute)}</p></section></div></details>` : ''}
      <details class="acc"><summary>Comment fonctionne l'aide</summary><div class="dl">
        <section><h4>Qui peut en bénéficier</h4><p>${esc(a.beneficiaires)}</p><h4>Territoire</h4><p>${esc(a.territoire)}</p></section>
        <section><h4>Ce qui est financé</h4>${ul(a.depenses_eligibles)}${a.paliers?.length ? '<h4>Paliers</h4>' + ul(a.paliers) : ''}</section>
        <section><h4>Conditions à remplir</h4>${ul(a.conditions_cles)}</section>
        <section><h4>Qui doit réaliser la prestation</h4><p>${p.oui ? esc(p.type) : 'Pas de prestataire obligatoire'}</p><h4>Démarche</h4><p>${esc(a.demarche)}</p></section>
      </div></details>
      <details class="acc"><summary>Analyse business détaillée</summary><div class="dl">
        <section><h4>Ton rôle</h4><p>${esc(a.role_reda || '—')}</p><h4>Pourquoi cette note</h4><p>${esc(o.pourquoi)}</p></section>
        <section><h4>Services à vendre</h4>${ul(o.services_a_vendre)}<h4>Modèle de revenu</h4><p>${esc(o.modele_revenu)}</p></section>
        <section><h4>Entreprises à prospecter</h4>${ul(o.cibles_a_prospecter)}<h4>Partenaires à trouver</h4>${ul(o.partenaires_a_trouver)}</section>
        <section><h4>Barrière d'entrée</h4><p>${esc(a.barriere_entree || '—')}</p><h4>Concurrence</h4><p>${esc(a.concurrence || '—')}</p><h4>Risque d'arrêt</h4><p>${esc(a.risque_arret || '—')}</p></section>
      </div></details>
      <details class="acc"><summary>Lignes rouges et sources officielles</summary><div class="dl">
        <section class="warn"><h4>Lignes rouges</h4>${ul(a.risques_lignes_rouges)}</section>
        <section><h4>Sources</h4><ul>${(a.sources || []).map(s => `<li>${link(s)}</li>`).join('')}</ul><p class="note">Confiance : ${esc(a.confiance)} · vérifiée le ${esc(fr(a.verifie_le))}</p>${a.historique?.length ? '<h4>Historique</h4>' + ul(a.historique.map(h => fr(h.date) + ' : ' + h.modif)) : ''}</section>
      </div></details>
    </section></div>
    <div class="fs">${vAvis(a)}
    <div class="panel"><h3>Mon suivi</h3>
      <div class="seg sm" id="seg">${ST.map(([k, l]) => `<button type="button" data-s="${k}" aria-pressed="${s.statut === k && !!S[a.id]}">${l}</button>`).join('')}</div>
      <label class="chk"><input id="favori" type="checkbox" ${s.favori ? 'checked' : ''}> Suivre (rappels de date limite)</label>
      <label class="f" for="note">Mes notes<textarea id="note">${esc(s.note)}</textarea></label>
      <span class="note" id="saved">${Sync.mode === 'cloud' && !Sync.user ? 'Connecte-toi pour synchroniser ton suivi.' : ''}</span>
    </div></div></div>
    <button type="button" class="fab" id="fab">Avis de l'équipe${n ? ' (' + n + ')' : ''}</button>`;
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
    $('fab').onclick = () => $('avis').scrollIntoView({ behavior: 'smooth', block: 'start' });
    if ('IntersectionObserver' in window) new IntersectionObserver(es => es.forEach(e => $('fab') && $('fab').classList.toggle('hide', e.isIntersecting))).observe(document.querySelector('.fs'));
    bindAvis(a);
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
    return `<section class="band"><div class="wrap"><h1>Alertes sur ton téléphone</h1><p class="lede">Chaque matin, la veille met la base à jour. Tu reçois une notification quand une nouvelle aide ou un changement correspond à tes critères, et quand la date limite d'une aide que tu suis approche. Toute l'équipe reçoit aussi chaque nouvelle aide dans le groupe Telegram.</p>
    <div class="track"><h3>Notifications sur cet appareil</h3><p id="pst" class="note">Vérification…</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="pri" id="pon" type="button">Activer les notifications</button><button id="poff" type="button">Désactiver</button><button id="ptest" type="button">Tester</button></div>
      <p class="note">Sur iPhone : ouvre l'appli dans Safari, Partager, « Sur l'écran d'accueil », puis ouvre-la depuis l'écran d'accueil pour activer les notifications.</p></div>
    <div class="track" style="margin-top:16px"><h3>Mon profil</h3>
      <label class="f" for="pnom">Mon prénom (affiché sur mes avis)<input id="pnom" type="text" maxlength="40" value="${esc(p.nom || '')}" placeholder="Reda, Nasrat, Samy…"></label></div>
    <div class="track" style="margin-top:16px"><h3>Ce qui déclenche une alerte</h3>
      <label class="chk"><input id="pn" type="checkbox" ${p.notify ? 'checked' : ''}> Nouvelles aides et changements</label>
      <label class="f" for="pa">Score global minimum (sur 100)<select id="pa">${[30, 40, 50, 60, 70].map(n => `<option ${(p.min_score ?? 40) === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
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
      P = { nom: $('pnom').value.trim(), notify: $('pn').checked, min_score: +$('pa').value, deadlines: $('pd').checked, themes: [...document.querySelectorAll('.pth:checked')].map(x => x.value) };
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
  const SY = new Map(); let lastH = location.hash;
  window.addEventListener('scroll', () => { SY.set(lastH, scrollY); }, { passive: true });
  function route() {
    if (location.hash.startsWith('#/aide/')) SY.delete(location.hash);
    lastH = location.hash;
    const h = location.hash.replace(/^#\/?/, '');
    const [v, id] = h.split('/');
    const key = v === 'aide' ? 'aides' : (v || 'home');
    document.querySelectorAll('#nav a,#tabs a').forEach(a => a.classList.toggle('on', a.dataset.v === key));
    let title = 'Business Aides de l\'État';
    if (auth.state === 'set-password') { app.innerHTML = vSetPw(); bindSetPw(); }
    else if (v === 'aide') { const a = byId(decodeURIComponent(id || '')); app.innerHTML = a ? vFiche(a) : vHome(); if (a) { bindFiche(a); title = a.nom; } else bindOpps($('opps')); }
    else if (v === 'aides') { app.innerHTML = vAides(); bindAides(); title = 'Toutes les aides'; }
    else if (v === 'suivi') { app.innerHTML = vSuivi(); bindLogin(); title = 'Mon suivi'; }
    else if (v === 'nouveautes') { app.innerHTML = vNouv(); title = 'Nouveautés'; }
    else if (v === 'alertes') { app.innerHTML = vAlertes(); bindAlertes(); bindLogin(); title = 'Alertes'; }
    else if (v === 'guide') { app.innerHTML = vGuide(); title = 'Démarrer une activité'; }
    else if (v === 'connexion') { app.innerHTML = vLogin(null, auth.error); bindLogin(); title = 'Connexion'; }
    else { app.innerHTML = vHome(); bindOpps($('opps')); }
    document.title = title;
    app.classList.remove('in'); void app.offsetWidth; app.classList.add('in');
    window.scrollTo(0, SY.get(location.hash) || 0);
  }

  async function loadUser() { S = await Sync.loadSuivi(); P = await Sync.loadPrefs(); A = await Sync.loadAvis(); }

  async function start() {
    window.addEventListener('error', e => { (window.__errors = window.__errors || []).push(String(e.message)); });
    if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
    auth = await Sync.init();
    renderMe();
    try { const r = await fetch('data/aides.json', { cache: 'no-cache' }); D = await r.json(); } catch (e) { app.innerHTML = '<p class="pad">La base n\'a pas pu être chargée. Vérifie ta connexion.</p>'; return; }
    if (auth.state === 'in' || auth.state === 'local' || window.__store) await loadUser();
    window.addEventListener('hashchange', route);
    window.addEventListener('focus', async () => { if (Sync.user) { S = await Sync.loadSuivi(); A = await Sync.loadAvis(); } });
    if (auth.error) location.hash = '#/connexion';
    route();
    window.__ready = true;
  }
  start();
})();
