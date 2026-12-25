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
  // Coût pour l'entreprise aidée : « aucun » (rien à débourser) ou « partiel » (elle paie une part, avance ou rembourse).
  const CE = { aucun: ['Rien à payer pour l\'entreprise', 'free'], partiel: ['L\'entreprise paie une part', 'ce'] };
  const isCE = k => typeof k === 'string' && Object.hasOwn(CE, k);
  const ce = a => isCE(a.cout_entreprise?.categorie) ? a.cout_entreprise.categorie : '';
  const ceB = a => ce(a) ? `<span class="bdg ${CE[ce(a)][1]}">${CE[ce(a)][0]}</span>` : '';
  const link = s => /^https:\/\//.test(s?.url || '') ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.titre || s.url)}</a>` : esc(s?.titre || '');

  let D = [], S = {}, P = null, PB = null, auth = { state: 'local' }, F = Object.assign({ q: '', th: '', st: '', srt: 'score', nat: '', dif: '', ct: 'aucun', cat: '', mod: '', na: false, fav: false, val: false, hc: false }, ls.get('filters', {}));
  // Avis de l'équipe (25/12) : on retire par défaut les business où l'entreprise doit payer une part ; réversible dans Filtres avancés.
  if (!ls.get('ct2', false)) { F.ct = 'aucun'; ls.set('ct2', true); ls.set('filters', F); }
  const toast = m => { const t = $('toast'); t.textContent = m; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2600); };
  // Reda (25/12) : les business de formation payée par une aide sont des exceptions, affichés même si l'entreprise paie une part
  const ok0 = a => ce(a) === 'aucun' || !!syn(a).exception_formation;
  const live = () => D.filter(a => a.statut !== 'fermée' && (F.ct !== 'aucun' || ok0(a)));
  const byId = id => D.find(a => a.id === id);

  // ---------- En-tête utilisateur ----------
  function renderMe() {
    const s = Sync.status, lab = s === 'sync' ? 'Synchronisation…' : s === 'off' ? 'Hors ligne' : (Sync.mode === 'cloud' && Sync.user ? 'Synchronisé' : 'Tes choix sont enregistrés sur cet appareil');
    const who = Sync.user ? esc(Sync.user.email) : '';
    const th = document.documentElement.dataset.theme === 'dark' ? 'Thème clair' : 'Thème sombre';
    $('me').innerHTML = `<span class="sync ${s}"><i aria-hidden="true"></i>${lab}</span><span>${who}</span><span style="display:flex;gap:8px;flex-wrap:wrap"><button id="thm" type="button">${th}</button>${Sync.user ? '<button class="out" type="button">Se déconnecter</button>' : ''}</span>`;
    $('thm').onclick = toggleTheme;
  }
  async function signOut() { await Sync.signOut(); if (Sync.mode === 'cloud') { S = {}; A = []; P = null; } renderMe(); route(); }
  // Sélecteur « Je suis ▾ » : seulement dans l'en-tête de Business et dans le panneau Avis d'une fiche.
  const quiSel = () => { const q = QUI(); return `<label class="qui" for="quisel"><span>Je suis</span><select id="quisel" aria-label="Je suis (sur cet appareil)">${q ? '' : '<option value="" selected>Choisir…</option>'}${TEAM.map(n => `<option${n === q ? ' selected' : ''}>${n}</option>`).join('')}</select></label>`; };
  function toggleTheme() { const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = t; ls.set('theme', t); renderMe(); const b = $('thm2'); if (b) b.textContent = t === 'dark' ? 'Passer en thème clair' : 'Passer en thème sombre'; }
  Sync.onStatus = renderMe;

  // ---------- Synthèse business ----------
  const syn = a => a.synthese || {};
  const closed = a => a.statut === 'fermée' || !(syn(a).score_global > 0);
  const gMois = a => { const s = syn(a); return Math.round(((+s.gain_min || 0) + (+s.gain_max || 0)) / 2 * (+s.volume_mois || 0)); };
  const eur = n => (Math.round(n / 100) * 100).toLocaleString('fr-FR').replace(/\u202f/g, '\u00a0') + '\u00a0€';
  const habL = h => h >= 8 ? 'Aucune' : h >= 5 ? 'Légère' : 'Lourde';
  const effL = e => ['', 'Faible', 'Moyen', 'Élevé'][e] || '–';
  const MT = { prestataire: 'Prestataire', apporteur: 'Apporteur', montage: 'Montage de dossier', original: 'Idée originale' };
  const ring = (v, big) => { const r = big ? 34 : 22, c = 2 * Math.PI * r, w = big ? 84 : 56; return `<span class="ring${big ? ' big' : ''}" role="img" aria-label="Score ${+v || 0} sur 100" title="Score global ${+v || 0}/100"><svg viewBox="0 0 ${w} ${w}" width="${w}" height="${w}" aria-hidden="true"><circle cx="${w / 2}" cy="${w / 2}" r="${r}" class="bg"/><circle cx="${w / 2}" cy="${w / 2}" r="${r}" class="fg" style="--c:${c.toFixed(1)};--o:${(c * (1 - (+v || 0) / 100)).toFixed(1)}"/></svg><b aria-hidden="true">${+v || 0}<small>score</small></b></span>`; };
  const bar = (v, max) => `<span class="bar10" aria-label="${v} sur ${max}"><i style="--w:${Math.max(0, Math.min(1, (+v || 0) / max)) * 100}%"></i></span>`;
  const eur0 = n => Math.round(n).toLocaleString('fr-FR').replace(/\u202f/g, '\u00a0') + '\u00a0€';
  const gUnit = a => { const s = syn(a), t = s.gain_texte || '', m = t.match(/€\s*(par\s+[^(,;]+)/i), mn = +s.gain_min || 0, mx = +s.gain_max || 0;
    return { r: mx ? (mn && mn !== mx ? eur0(mn).replace(/\s*€$/, '') + '\u00a0à ' + eur0(mx) : eur0(mx)) : '—', u: m ? m[1].trim() : 'par contrat', c: mx ? (mn && mn !== mx ? eur0(mn).replace(/\s*€$/, '') + '–' + eur0(mx) : eur0(mx)) : '—' }; };
  // « par PME apportée » -> « PME apportées » (pour « si 8 PME apportées par mois »)
  const plur = (u, n) => { const w = String(u).replace(/^par\s+/i, '').split(' '); if (n <= 1) return w.join(' '); let stop = false;
    return w.map(x => { if (stop || /^(de|du|des|d'.*|en|à|grâce)$/i.test(x)) { stop = true; return x; } return /^[A-Z0-9-]+$/.test(x) || /[sxz]$/i.test(x) ? x : x + 's'; }).join(' '); };
  const volTxt = a => { const v = +syn(a).volume_mois || 0; return v ? `si ${v}\u00a0${plur(gUnit(a).u, v)} par mois` : ''; };
  // ---------- Carte d'identité : catégorie, réussite, marché (champs optionnels de synthese) ----------
  const CAT = Object.assign(Object.create(null), { service: 'Service', materiel: 'Matériel', revente: 'Revente', formation: 'Formation', en_ligne: 'En ligne', mise_en_relation: 'Mise en relation' });
  // Catégorie fournie par les données, sinon déduite des anciens champs (nature, lien).
  const MOD = { service: a => syn(a).nature === 'service', materiel: a => syn(a).nature === 'produit', revente: a => !!(syn(a).invest_revente_texte || syn(a).categorie === 'revente'), relation: a => !!(syn(a).lien || syn(a).categorie === 'mise_en_relation') };
  const catK = a => { const s = syn(a); if (CAT[s.categorie]) return s.categorie; return s.lien ? 'mise_en_relation' : s.nature === 'produit' ? 'materiel' : s.nature === 'service' ? 'service' : ''; };
  const catTag = (a, cls) => { const k = catK(a); return k ? `<span class="cat c-${k}${cls ? ' ' + cls : ''}">${CAT[k]}</span>` : ''; };
  // Ce que le client achète (nature) + badge Revente : met en avant le vrai type de business, surtout pour les « mise en relation ».
  const buyTxt = a => { const n = syn(a).nature; return n === 'produit' ? 'le client achète du matériel' : n === 'service' ? 'le client achète un service' : ''; };
  // Titre du type = ce que le client achète (nature) ; la catégorie (dont « Mise en relation ») passe en badge + sous-texte.
  const NAT = Object.assign(Object.create(null), { service: ['Service', 'service'], produit: ['Matériel', 'materiel'] });
  const VIA = 'via mise en relation (tu touches une commission ou un prix fixe)';
  const typeHead = (a, cls) => { const n = NAT[syn(a).nature]; return n ? `<span class="cat tt c-${n[1]}${cls ? ' ' + cls : ''}" title="${esc(buyTxt(a).replace(/^l/, 'L'))}">${n[0]}</span>` : catTag(a, cls); };
  const typeBdg = a => { const k = catK(a), n = NAT[syn(a).nature], rv = syn(a).invest_revente_texte && k !== 'revente';
    return `${n && k && CAT[k] !== n[0] ? `<span class="bdg catb c-${k}" title="Catégorie">${CAT[k]}</span>` : ''}${rv ? '<span class="bdg rev" title="Tu peux aussi revendre toi-même le matériel">Revente</span>' : ''}`; };
  const typeVia = a => catK(a) === 'mise_en_relation' && NAT[syn(a).nature] ? `<small class="via">${VIA}</small>` : '';
  const catLine = (a, cls) => { const h = typeHead(a, cls), b = typeBdg(a);
    return h || b ? `<span class="catl">${h}${b}${typeVia(a)}</span>` : ''; };
  const reu = a => { const r = syn(a).reussite; if (!r || r.taux == null || !Number.isFinite(+r.taux)) return null; const t = Math.max(0, Math.min(100, Math.round(+r.taux)));
    return { t, n: ['faible', 'moyen', 'bon'].includes(r.niveau) ? r.niveau : t >= 60 ? 'bon' : t >= 40 ? 'moyen' : 'faible', b: Number.isFinite(+r.base) && r.base !== null && r.base !== '' ? Math.round(+r.base) : 50, f: Array.isArray(r.facteurs) ? r.facteurs.filter(x => x && typeof x === 'object') : [] }; };
  const RN = Object.assign(Object.create(null), { faible: 'Faible', moyen: 'Moyen', bon: 'Bon' });
  const gauge = r => `<span class="gauge g-${r.n}" role="img" aria-label="Taux de réussite estimé ${r.t} %"><i style="--w:${r.t}%"></i></span>`;
  const reuTag = (a, cls) => { const r = reu(a); return r ? `<span class="reu g-${r.n}${cls ? ' ' + cls : ''}" title="Taux de réussite estimé"><b>${r.t}\u00a0%</b> réussite</span>` : ''; };
  const mk = a => { const m = syn(a).marche; return m && typeof m === 'object' ? m : null; };
  const PH = Object.assign(Object.create(null), { nouvelle: ['Nouvelle', 'moins de 3 mois'], jeune: ['Jeune', '3 à 12 mois (créneau idéal)'], mature: ['Mature', 'plus d\'un an'], fin: ['En fin', 'fin annoncée ou budget épuisé'] });
  const n15 = v => { const n = +v | 0; return n >= 1 && n <= 5 ? n : 0; };
  const CC = ['', 'Presque personne', 'Peu', 'Moyenne', 'Forte', 'Très saturé'], DM = ['', 'Très faible', 'Faible', 'Moyenne', 'Forte', 'Très forte'];
  const RC = Object.assign(Object.create(null), { developpe: ['Développé', 'ok'], stable: ['Stable', 'mid'], mort: ['Mort dans l\'œuf', 'no'], inconnu: ['Inconnu', 'unk'] });
  const ym = d => /^\d{4}-\d{2}/.test(d || '') ? d.slice(5, 7) + '/' + d.slice(0, 4) : '';
  const hrefOk = u => /^https?:\/\/[^\s"'<>]+$/i.test(String(u || ''));
  const IC = { type: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.5"/>', mise: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5a4 4 0 1 0 0 7M7 11h6M7 13.5h6"/>', temps: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', comp: '<path d="M14.5 6.5a4 4 0 0 0-5.3 5.3L4 17v3h3l5.2-5.2a4 4 0 0 0 5.3-5.3l-2.5 2.5-2.5-.5-.5-2.5z"/>', hab: '<path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z"/><path d="M9 12l2 2 4-4"/>', reu: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>', phase: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>', conc: '<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14.2c2.9.4 5 2.9 5 5.8"/>' };
  const ico = k => `<svg class="ico" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${IC[k]}</svg>`;
  const sortScore = (x, y) => closed(x) - closed(y) || (syn(y).etoile_toi ? 1 : 0) - (syn(x).etoile_toi ? 1 : 0) || (syn(y).score_global || 0) - (syn(x).score_global || 0) || gMois(y) - gMois(x);

  // ---------- Avis de l'équipe ----------
  const TEAM = ['Reda', 'Nasrat', 'Samy'];
  const VD = { valide: ['Validé', 'ok'], interesse: ['Intéressé', 'int'], a_creuser: ['À creuser', 'mid'], non: ['Pas intéressé', 'no'], clos: ['Clos (déjà essayé)', 'no'] };
  let A = [];
  // Identité choisie PAR APPAREIL (le compte peut être partagé par les trois) : localStorage 'qui'.
  const QUI = () => { try { const q = localStorage.getItem('qui'); return TEAM.includes(q) ? q : ''; } catch (_) { return ''; } };
  const myName = () => QUI() || (P && P.nom) || '';
  const isMine = r => r.user_id === Sync.me && (r.nom || '') === myName();
  function setQui(n) { if (!TEAM.includes(n)) return; try { localStorage.setItem('qui', n); } catch (_) {} }
  const whoBtns = (cls) => `<div class="whob${cls ? ' ' + cls : ''}" role="group" aria-label="Qui es-tu ?">${TEAM.map(n => `<button type="button" class="btn" data-who="${n}" aria-pressed="${QUI() === n}"><i class="av ${QUI() === n ? 'ok' : 'none'}" aria-hidden="true">${n[0]}</i>${n}</button>`).join('')}</div>`;
  // Fenêtre « Qui es-tu ? » : renvoie le prénom choisi (ou '' si annulé). Rien n'est enregistré sans identité.
  function needWho(why) {
    if (QUI()) return Promise.resolve(QUI());
    return new Promise(res => {
      const back = document.activeElement, d = document.createElement('div');
      d.className = 'whodlg'; d.innerHTML = `<div class="whobox" role="dialog" aria-modal="true" aria-labelledby="whoh"><p class="tag">Étape 1</p><h2 id="whoh">Qui es-tu ?</h2><p class="note">${esc(why || 'Ton prénom s\'affiche sur tes choix pour l\'équipe.')} Cet appareil s'en souviendra.</p>${whoBtns('big')}<button type="button" class="btn ghost" data-x>Plus tard</button></div>`;
      const close = n => { d.remove(); document.removeEventListener('keydown', esc1, true); if (n) { setQui(n); toast('Bonjour ' + n + ' !'); } back && back.focus && back.focus(); res(n || ''); };
      const esc1 = e => { if (e.key === 'Escape') { e.stopPropagation(); close(''); } };
      d.addEventListener('click', e => { const b = e.target.closest('[data-who]'); if (b) return close(b.dataset.who); if (e.target === d || e.target.closest('[data-x]')) close(''); });
      document.addEventListener('keydown', esc1, true);
      document.body.appendChild(d); d.querySelector('[data-who]').focus();
    });
  }
  const avisOf = id => A.filter(r => r.aide_id === id && (r.verdict || r.interet || r.commentaire));
  const team = id => { const L = avisOf(id), out = L.map(r => ({ n: r.nom || 'Membre', r })); TEAM.forEach(n => { if (!out.some(x => x.n.toLowerCase() === n.toLowerCase())) out.push({ n, r: null }); }); return out.sort((x, y) => { const ix = TEAM.indexOf(x.n), iy = TEAM.indexOf(y.n); return (ix < 0 ? 99 : ix) - (iy < 0 ? 99 : iy) || x.n.localeCompare(y.n, 'fr'); }); };
  const avL = r => r ? (VD[r.verdict]?.[0] || 'avis donné') : 'pas encore d\'avis';
  const dots = id => { const T = team(id); return `<span class="dots" role="img" aria-label="${esc('Avis de l\'équipe : ' + T.map(({ n, r }) => n + ' ' + avL(r).toLowerCase()).join(', '))}">${T.map(({ n, r }) => `<i class="av ${r ? (VD[r.verdict] || ['', 'mid'])[1] : 'none'}" aria-hidden="true" title="${esc(n)} : ${esc(avL(r))}">${esc(n[0])}</i>`).join('')}</span>`; };
  const closR = id => { const L = A.filter(r => r.aide_id === id && r.verdict).sort((x, y) => String(y.updated_at || '').localeCompare(String(x.updated_at || ''))); const r = L[0]; return r && (r.verdict === 'clos' || (r.verdict === 'non' && /^\[CLOS\]/.test(r.commentaire || ''))) ? Object.assign({}, r, { commentaire: String(r.commentaire || '').replace(/^\[CLOS\]\s*/, '') }) : null; };
  const off = a => closed(a) || (!!F.hc && !!closR(a.id));
  async function setClos(id, yes, com) {
    if (!(await needWho('Choisis ton prénom avant de clore ou de rouvrir un projet.'))) return false;
    const prev = A.find(r => r.aide_id === id && isMine(r)) || {};
    const r = { aide_id: id, user_id: Sync.me, nom: myName(), verdict: yes ? 'clos' : 'a_creuser', interet: prev.interet || 0, commentaire: yes ? (com || prev.commentaire || '') : (prev.commentaire || ''), updated_at: new Date().toISOString() };
    A = A.filter(x => !(x.aide_id === id && isMine(x))).concat(r);
    if (!(await Sync.saveAvis(r)) && yes && Sync.mode === 'cloud') { Object.assign(r, { verdict: 'non', commentaire: ('[CLOS] ' + r.commentaire).slice(0, 1000) }); await Sync.saveAvis(r); }
    toast(yes ? 'Projet clos. Tu peux le rouvrir depuis Mon suivi.' : 'Projet rouvert.');
    return true;
  }
  const validees = () => D.filter(a => avisOf(a.id).some(r => r.verdict === 'valide')).length;

  // ---------- Plan d'action étape par étape ----------
  const short = (t, n) => { t = String(t || ''); return t.length > n ? t.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : t; };
  function plan(a) {
    const s = syn(a), k = a.kit;
    if (s.pas_a_pas?.length) return s.pas_a_pas.map(x => {
      const st = { t: x.t, d: x.d, sub: (x.sub || []).slice() }, T = (x.t || '').toLowerCase();
      if (/liste/.test(T) && s.liste) st.liste = s.liste;
      if (k) {
        if (/partenaire/.test(T) && k.partenaire?.message) { st.copy = k.partenaire.message; st.cl = 'Copier le message au partenaire'; }
        else if (/contact|appel|écri/.test(T) && k.email) { st.copy = `Objet : ${k.email.objet}\n\n${k.email.corps}\n\n--- Relance 5 jours après ---\n${k.relance || ''}`; st.cl = 'Copier l\'e-mail et la relance'; if (k.appel?.length) { st.copy2 = k.appel.join('\n'); st.cl2 = 'Copier le script d\'appel'; } }
      }
      return st;
    });
    if (k) return [
      { t: 'Choisis ton rôle', d: s.strategie },
      { t: 'Signe un partenaire', d: k.partenaire?.qui, copy: k.partenaire?.message, cl: 'Copier le message au partenaire' },
      { t: 'Fais ta liste de prospects', d: `Codes NAF : ${(k.cibles?.naf || []).slice(0, 4).map(x => x.split(' ')[0]).join(', ')}${(k.cibles?.naf || []).length > 4 ? '…' : ''} · ${k.cibles?.taille || ''}`, sub: (k.cibles?.ou_trouver || []).slice(0, 3) },
      { t: 'Prépare tes e-mails', d: 'Objet : ' + (k.email?.objet || ''), copy: k.email ? `Objet : ${k.email.objet}\n\n${k.email.corps}\n\n--- Relance J+5 ---\n${k.relance || ''}` : '', cl: 'Copier l\'e-mail et la relance' },
      { t: 'Automatise l\'envoi', d: 'Outils gratuits ou peu chers, 30 à 50 e-mails par jour.', sub: (k.automatisation || []).map(x => short(x, 120)) },
      { t: 'Appelle les intéressés', d: 'Script en 5 répliques.', copy: (k.appel || []).join('\n'), cl: 'Copier le script d\'appel' },
      { t: 'Encaisse', d: k.prix_conseille }
    ];
    const st = (s.etapes || []).map((e, i) => ({ t: 'Étape ' + (i + 1), d: e }));
    if (s.strategie) st.unshift({ t: 'Choisis ton rôle', d: s.strategie });
    if (s.gain_texte && !closed(a)) st.push({ t: 'Encaisse', d: s.gain_texte });
    return st;
  }
  function gmaps(q) { return 'https://www.google.com/maps/search/' + encodeURIComponent(String(q).replace(/[«»]/g, '').replace(/\s*\+?\s*(dans\s+)?ta ville\s*/ig, ' ').trim()); }
  function vListe(l) {
    return `<div class="liste">${l.google_maps?.length ? `<p class="lt">Sur Google Maps (clique, puis ajoute ta ville si besoin) :</p><div class="gm">${l.google_maps.map(q => `<a class="chip" href="${esc(gmaps(q))}" target="_blank" rel="noopener">${esc(String(q).replace(/[«»]/g, '').trim())}</a>`).join('')}</div>` : ''}${l.annuaires?.length ? `<p class="lt">Annuaires gratuits :</p><ul>${l.annuaires.map(z => `<li>${esc(z)}</li>`).join('')}</ul>` : ''}${l.astuce ? `<p class="tip">Astuce : ${esc(l.astuce)}</p>` : ''}</div>`;
  }
  function prompt(a) {
    const s = syn(a), src = (a.sources || []).find(x => /^https:\/\//.test(x.url || ''));
    const P = pplan(a), m = mk(a), r = reu(a), H = arr(s.habilitations).filter(h => typeof h === 'object');
    const steps = P.length ? P.map((p, i) => `${i + 1}. ${p.etape} : ${short(p.comment, 180)}${p.outil ? ' (outil : ' + p.outil + ')' : ''}${p.duree ? ' (durée : ' + p.duree + ')' : ''}${p.auto ? ' [automatisable]' : ''}`).join('\n') : plan(a).map((p, i) => `${i + 1}. ${p.t} : ${short(p.d, 160)}`).join('\n');
    const idt = [catK(a) ? 'Type de business : ' + CAT[catK(a)] + (buyTxt(a) ? ', ' + buyTxt(a) : '') + (s.invest_revente_texte && catK(a) !== 'revente' ? ', revente possible' : '') + (s.categorie_texte ? ' (' + s.categorie_texte + ')' : '') : '',
      s.invest_obligatoire_texte || s.invest_texte ? 'Mise de départ : ' + (s.invest_obligatoire_texte || s.invest_texte) + (s.invest_optionnel_texte ? ' ' + s.invest_optionnel_texte : '') : '',
      s.lancement_texte ? 'Temps pour démarrer : ' + s.lancement_texte : '',
      arr(s.competences).length ? 'Compétences : ' + arr(s.competences).filter(c => typeof c === 'object').map(c => c.nom + ' (' + (CL[c.niveau] || c.niveau || '') + ')').join(', ') : '',
      s.habilitations_texte || H.length ? 'Agréments / certificats : ' + (s.habilitations_texte || '') + (H.length ? ' ' + H.map(h => h.nom + (h.obligatoire ? ', obligatoire' : ', conseillé') + (h.pour_qui ? ' ' + (QUIH[h.pour_qui] || h.pour_qui) : '')).join(' ; ') : '') : ''].filter(Boolean).join('\n');
    const mkt = m ? ['Analyse de marché :', PH[m.phase] ? '- Âge de l\'aide : ' + PH[m.phase][0] + (m.aide_depuis ? ', depuis ' + m.aide_depuis : '') + (m.fin ? ', fin : ' + m.fin : '') + '. ' + (m.phase_texte || '') : '',
      n15(m.demande) ? '- Demande : ' + n15(m.demande) + '/5. ' + (m.demande_texte || '') + (arr(m.mots_cles).length ? ' Mots-clés (volume estimé) : ' + arr(m.mots_cles).filter(k => typeof k === 'object').map(k => k.mot + ' (' + (k.volume || '?') + ')').join(', ') : '') : '',
      n15(m.concurrence) ? '- Concurrence : ' + n15(m.concurrence) + '/5. ' + (m.concurrence_texte || '') + (arr(m.concurrents).length ? ' Concurrents : ' + arr(m.concurrents).join(', ') : '') : '',
      m.resultats_concurrents ? '- Résultats des concurrents : ' + (RC[m.resultats_concurrents] || RC.inconnu)[0] + '. ' + (m.resultats_texte || '') : '',
      m.verdict ? '- Verdict : ' + m.verdict : '', arr(m.a_creuser).length ? '- À creuser : ' + arr(m.a_creuser).join(' ; ') : ''].filter(Boolean).join('\n') : '';
    const rr = r ? `Taux de réussite estimé : ${r.t} % (${RN[r.n].toLowerCase()})${r.f.length ? '. Facteurs : ' + r.f.map(f => (f.effet === '+' ? '+ ' : f.effet === '=' ? '= ' : '- ') + f.nom).join(' ; ') : ''}. C'est une estimation, aide-moi à l'améliorer.` : '';
    return `Tu es mon copilote pour lancer un business grâce à une aide publique française. Travaille étape par étape : pour chaque étape, explique en 3 lignes maximum, prépare les livrables concrets (liste de prospects, textes, tableaux, automatisations), puis attends mon « OK » avant de passer à la suivante. Je débute dans ce domaine : explique chaque sigle ou terme technique en mots simples et concrets, et dis-moi toujours exactement quoi faire.

Aide : ${a.nom} (${a.financeur}).
Montant : ${short(a.montant_resume, 220)}
${src ? 'Source officielle : ' + src.url + '\n' : ''}En clair : ${s.en_clair || ''}
${s.glossaire?.length ? 'Mots à connaître : ' + s.glossaire.map(g => g.mot + ' = ' + g.sens).join(' ; ') + '\n' : ''}Mon rôle : ${s.strategie || ''}
${s.prix_propose ? 'Prix à proposer : ' + s.prix_propose + '\n' : ''}${s.gain_client ? 'Ce que je gagne : ' + s.gain_client + '\n' : ''}${s.liste ? 'Où trouver les entreprises : Google Maps (' + (s.liste.google_maps || []).join(', ') + ') ; ' + (s.liste.annuaires || []).join(' ; ') + '\n' : ''}
${idt ? idt + '\n' : ''}Objectif : premier client en ${s.delai_texte || 'quelques semaines'}, environ ${s.gain_texte || ''}.
${mkt ? '\n' + mkt + '\n' : ''}${rr ? '\n' + rr + '\n' : ''}
${P.length ? 'Plan d\'action précis' : 'Plan'} :
${steps}

Lignes rouges : ${s.attention || ''} Jamais de commission en pourcentage de la subvention, jamais de devis gonflé ni de reste à charge offert, prospection uniquement B2B et conforme au RGPD.

Commence par vérifier sur la source officielle que l'aide est toujours ouverte, puis lance l'étape 1.`;
  }
  const claudeUrl = a => 'https://claude.ai/new?q=' + encodeURIComponent(prompt(a));
  const stepsDone = id => ls.get('steps:' + id, []);

  // ---------- Carte d'opportunité ----------
  const tps = s => { const t = String(s.temps_court || s.temps_texte || '–').replace(/\s*\([^)]*\)\s*/g, ' ').trim(), m = t.match(/^(.*?)\s+(par\s+.+)$/i);
    const b = m ? m[1] : t; return { b: b.charAt(0).toUpperCase() + b.slice(1), u: 'de travail ' + (m ? m[2] : 'par client') }; };
  const dfN = s => Math.max(0, Math.min(5, +s.difficulte | 0));
  const DF = ['', 'Très facile', 'Facile', 'Moyenne', 'Difficile', 'Très difficile'];
  const pips = d => `<small class="pips" aria-hidden="true">${[1, 2, 3, 4, 5].map(k => `<i class="${k <= d ? 'on' : ''}"></i>`).join('')}</small>`;
  const stats = (a, big) => { const s = syn(a), cl = closed(a), d = dfN(s); return `<div class="stats${big ? ' big' : ''}">
      <div class="st1 money"><b>${cl ? '—' : esc(gUnit(a).r)}</b><span>${esc(gUnit(a).u)}${cl || !gMois(a) ? '' : ' · ≈ ' + eur(gMois(a)) + '/mois ' + esc(volTxt(a))}</span></div>
      <div class="st1"><b>${esc(tps(s).b)}</b><span>${esc(tps(s).u)}</span></div>
      <div class="st1 dfc d${d}"${s.difficulte_texte ? ` title="${esc(s.difficulte_texte)}"` : ''}><b>${d ? DF[d] : '—'}</b><span>difficulté pour un débutant</span>${pips(d)}</div>
      <div class="st1 au"><b>${+s.automatisation || 0}<small>/10</small></b><span>automatisable</span></div>
    </div>`; };
  const badges = a => { const s = syn(a); return `${ceB(a)}${s.nature ? (s.nature === 'produit' ? (s.lien ? '<span class="bdg prod">Matériel vendu par un partenaire</span>' : '<span class="bdg prod">Matériel / produit</span>') : '<span class="bdg serv">Service / formation / en ligne</span>') : ''}${s.lien ? '<span class="bdg lien">Business de lien</span>' : ''}${s.invest_texte ? `<span class="bdg inv">Mise de départ : ${esc(String(s.invest_texte).split(' (')[0])}</span>` : ''}${(s.habilitation || 0) >= 8 ? '<span class="bdg ok">Sans habilitation</span>' : (s.habilitation || 0) >= 5 ? '<span class="bdg">Habilitation légère</span>' : '<span class="bdg warn2">Partenaire habilité requis</span>'}${a.kit ? '<span class="bdg kit">Messages prêts à copier</span>' : ''}${closR(a.id) ? '<span class="bdg warn2">Clos : déjà essayé</span>' : ''}`; };
  const badges3 = a => { const s = syn(a), pl = s.nature === 'produit' && s.lien; return [`<span class="bdg au">Automatisable ${+s.automatisation || 0}/10</span>`, catK(a) ? '' : s.nature ? (s.nature === 'produit' ? (pl ? '<span class="bdg prod">Matériel via partenaire</span>' : '<span class="bdg prod">Matériel</span>') : '<span class="bdg serv">Service</span>') : '', s.lien && !pl && !catK(a) ? '<span class="bdg lien">Business de lien</span>' : '', s.invest_texte ? `<span class="bdg inv">Mise : ${esc(String(s.invest_texte).split(' (')[0].split(' : ')[0])}</span>` : ''].filter(Boolean).slice(0, 3).concat(ceB(a) || []).join(''); };
  function opp(a, i) {
    const s = syn(a), cl = closed(a), p = plan(a);
    return `<article class="opp${cl ? ' cl' : ''}${closR(a.id) ? ' clos' : ''}" style="--i:${Math.min(i, 12)}" data-id="${esc(a.id)}">
      <div class="ot"><span class="rk">${cl ? '–' : esc(s.rang)}</span>
        <div class="oh">${catK(a) || reu(a) ? `<p class="ocat">${catLine(a, 'big')}${reuTag(a, 'big')}</p>` : ''}<h3><a href="#/aide/${esc(a.id)}">${syn(a).etoile_or ? `<span class="or" title="Étoile d'or : formation ou accompagnement payé à 100 % par l'aide. ${esc(syn(a).etoile_or)}">★</span> ` : ''}${esc(a.nom)}</a></h3><p class="ac">${esc(s.accroche || '')}</p></div>${ring(cl ? 0 : s.score_global)}</div>
      ${stats(a)}
      <div class="obot"><div class="bdgs">${badges(a)}</div>${dots(a.id)}</div>
      <button type="button" class="more" aria-expanded="false">Voir le plan en ${p.length} étapes <i aria-hidden="true"></i></button>
      <div class="exp" inert><div>
        <ol class="mini-steps">${p.map(x => `<li><span><b>${esc(x.t)}</b> ${esc(short(x.d, 110))}</span></li>`).join('')}</ol>
        <div class="row-btn"><a class="btn pri" href="#/aide/${esc(a.id)}">Ouvrir le plan détaillé</a>${cl ? '' : `<a class="btn" href="${esc(claudeUrl(a))}" target="_blank" rel="noopener">Lancer avec Claude</a>`}<button type="button" class="btn clos-b" data-clos="${closR(a.id) ? 0 : 1}">${closR(a.id) ? 'Rouvrir le projet' : 'Déjà essayé, clore'}</button></div>
      </div></div></article>`;
  }
  function bindOpps(root) {
    root.addEventListener('click', async e => { const cb = e.target.closest('.clos-b'); if (cb) { const id = cb.closest('.opp').dataset.id; await setClos(id, cb.dataset.clos === '1'); const y = scrollY; route(); scrollTo(0, y); } });
    root.addEventListener('click', e => { const b = e.target.closest('.more'); if (!b) return; const c = b.closest('.opp'), o = !c.classList.contains('open'); c.classList.toggle('open', o); b.setAttribute('aria-expanded', o); c.querySelector('.exp').inert = !o; b.firstChild.textContent = o ? 'Masquer le plan ' : `Voir le plan en ${c.querySelectorAll('.mini-steps li').length} étapes `; });
  }

  // ---------- Vues ----------
  function vHome() {
    const act = D.filter(a => !closed(a) && !closR(a.id)), fer = D.filter(closed).length, clo = D.filter(a => !closed(a) && closR(a.id)).length;
    const best = act.slice().sort((x, y) => (+syn(y).gain_max || 0) - (+syn(x).gain_max || 0))[0];
    const hbar = (l, n, max, lab) => `<li><span><span class="hl">${esc(l)}</span><span class="ht"><i style="--w:${max ? Math.round(n / max * 100) : 0}%"></i></span><b>${lab || n}</b></span></li>`;
    const TY = [['produit', 'Matériel / produit', a => syn(a).nature === 'produit'], ['service', 'Service / formation', a => syn(a).nature === 'service'], ['lien', 'Business de lien', a => !!syn(a).lien]];
    const ty = TY.map(([k, l, f]) => [k, l, act.filter(f).length]), dfc = [1, 2, 3, 4, 5].map(i => act.filter(a => dfN(syn(a)) === i).length);
    const mx = Math.max(1, ...ty.map(x => x[2])), mxd = Math.max(1, ...dfc);
    const isN = (r, n) => (r.nom || '').toLowerCase() === n.toLowerCase();
    const av = n => A.filter(r => byId(r.aide_id) && isN(r, n) && (r.verdict || r.interet || r.commentaire));
    const tri = n => act.filter(a => A.some(r => r.aide_id === a.id && isN(r, n) && r.verdict)).length;
    const SV = Object.values(S).filter(r => byId(r.aide_id) && !closR(r.aide_id)), sc = k => SV.filter(r => r.statut === k).length;
    const ev = events().slice(0, 3), nv = validees();
    const tile = (k, n, l, cls) => `<div class="tile${cls ? ' ' + cls : ''}" data-k="${k}"><b>${n}</b><span>${l}</span></div>`;
    return `<header class="band hero dhead"><div class="wrap"><div class="dtop"><div><p class="eyebrow">Accueil</p><h1>Tableau de bord</h1>
    <p class="lede">Les idées de petits business où l'État paie une partie de la facture de tes clients : voici, en chiffres, où on en est (mis à jour chaque matin).</p></div>
    <a class="btn pri big" href="#/business" id="gobiz">Voir les aides de l'État</a></div></div></header>
    <section class="band dashw"><div class="wrap">
    <div class="dash" id="dash" aria-label="Tableau de bord">
      <div class="tiles">${tile('act', act.length, 'idées actives')}${tile('fer', fer, 'fermées (aide terminée)', 'dim')}${tile('clo', clo, 'closes par l\'équipe', 'dim')}
        ${tile('gain', best ? eur0(+syn(best).gain_max || 0) : '—', 'meilleur gain par contrat' + (best ? ` <em>${esc(short(best.nom, 48))}</em>` : ''), 'money')}${tile('fac', act.filter(a => dfN(syn(a)) && dfN(syn(a)) <= 2).length, 'faciles pour débuter')}${tile('hab', act.filter(a => (syn(a).habilitation || 0) >= 8).length, 'sans diplôme ni agrément')}</div>
      <div class="dcard todo" data-k="todo"><p class="k">Avancement du tri</p><ul class="hbars tri">${TEAM.map(n => { const t = tri(n); return hbar(n, t, act.length, `${t}<small> / ${act.length}</small>`); }).join('')}</ul><p class="note">Idées actives déjà triées (♥ ou ✕) par chacun.</p></div>
      <div class="dcard" data-k="suivi"><p class="k">Nos projets dans Mon suivi</p><div class="minis">${[['prospection', 'Prospection'], ['en_cours', 'En cours'], ['gagne', 'Gagné']].map(([k, l]) => `<div class="${k}"><b>${sc(k)}</b><span>${l}</span></div>`).join('')}</div><p class="note">Le suivi est commun à l'équipe. <a href="#/suivi">Ouvrir Mon suivi →</a></p></div>
      <div class="dcard" data-k="type"><p class="k">Idées actives par type</p><ul class="hbars">${ty.map(([k, l, n]) => hbar(l, n, mx)).join('')}</ul><p class="note">Une idée peut être à la fois un service et un business de lien.</p></div>
      ${(() => { const cc = Object.keys(CAT).map(k => [CAT[k], act.filter(a => catK(a) === k).length]).filter(x => x[1]), m2 = Math.max(1, ...cc.map(x => x[1])); return cc.length ? `<div class="dcard" data-k="cat"><p class="k">Idées actives par catégorie</p><ul class="hbars cat">${cc.map(([l, n]) => hbar(l, n, m2)).join('')}</ul><p class="note">Ce que tu vends concrètement : un service, du matériel, une mise en relation…</p></div>` : ''; })()}
      <div class="dcard" data-k="dif"><p class="k">Idées actives par difficulté</p><ul class="hbars df">${dfc.map((n, i) => hbar(DF[i + 1], n, mxd)).join('')}</ul></div>
      <div class="dcard team" data-k="team"><p class="k">Avis de l'équipe</p>
        <table><thead><tr><th scope="col"><span class="sr">Membre</span></th><th scope="col">Avis donnés</th><th scope="col">Intéressé</th><th scope="col">Validé</th></tr></thead>
        <tbody>${TEAM.map(n => { const L = av(n); return `<tr><th scope="row"><i class="av ${L.length ? 'int' : 'none'}" aria-hidden="true">${n[0]}</i>${n}</th><td>${L.length}</td><td>${L.filter(r => r.verdict === 'interesse').length}</td><td>${L.filter(r => r.verdict === 'valide').length}</td></tr>`; }).join('')}</tbody></table>
        <p class="vt1"><b>${nv}</b> idée${nv > 1 ? 's' : ''} validée${nv > 1 ? 's' : ''} par au moins un membre</p></div>
      <div class="dcard nouv" data-k="nouv"><p class="k">Dernières nouveautés</p>${ev.length ? `<ul>${ev.map(e => `<li><span class="sub">${esc(fr(e.d))}</span><b>${esc(short(e.a.nom, 70))}</b><span class="sub">${esc(simple(e.hs))}</span></li>`).join('')}</ul>` : '<p class="note">Aucune nouveauté.</p>'}<a href="#/nouveautes">Toutes les nouveautés →</a></div>
    </div>
    <p class="note" style="margin-top:14px">Le score sur 100 résume l'intérêt d'une idée (<a href="#/guide">explication</a>). Gains estimés, à vérifier sur le terrain.</p></div></section>`;
  }

  // ---------- Business : une seule page, deux affichages (cartes à glisser ou liste) ----------
  let SW = { hist: [], prevNext: null, ret: '', redo: new Set() };
  const VIEW = () => ls.get('bview', 'cards') === 'list' ? 'list' : 'cards';
  const THC = { 'sante-securite': '#b03a2e', 'alternance-emploi': '#2b5ea8', 'formation': '#6a45ad', 'ecologie-energie': '#1d7650', 'numerique': '#0f6a85', 'innovation-rd': '#86379b', 'investissement-industrie': '#4a5568', 'export': '#9a4f0e', 'creation-reprise': '#a24d2a', 'handicap-inclusion': '#245f8c', 'autre': '#59636f' };
  const decided = id => A.some(r => r.aide_id === id && isMine(r) && r.verdict);
  const pool = () => rows().filter(a => !closed(a) && !closR(a.id));
  const myNo = id => A.some(r => r.aide_id === id && isMine(r) && r.verdict === 'non');
  // « Revoir les idées écartées » remet ces idées dans le paquet ; ton avis reste tant que tu ne choisis pas à nouveau.
  const queue = () => pool().filter(a => !decided(a.id) || SW.redo.has(a.id));
  const tpsC = b => String(b).replace(/^une demi-journée à /i, '½ à ').replace(/^une demi-journée/i, '½ journée');
  function swCard(a, cls) {
    const s = syn(a), g = gUnit(a), t = tps(s), d = dfN(s), m = gMois(a), p = plan(a);
    // Titre court quand le nom officiel est long (le nom complet reste en infobulle et sur la fiche).
    let tn = a.nom; if (tn.length > 45) { tn = tn.replace(/\s*\([^)]*\)/g, '').trim(); const t0 = tn.split(/\s[:–-]\s/)[0]; if (tn.length > 45 && t0.length >= 12) tn = t0; if (tn.split('«').length > tn.split('»').length) tn += ' »'; }
    return `<article class="sw ${cls}" data-id="${esc(a.id)}" style="--th:${THC[a.thematique] || THC.autre}"${cls.includes('next') ? ' aria-hidden="true" inert' : ''}>
      <div class="swtop"><p><span class="swrk">N° ${esc(s.rang)}</span><span class="swth">${esc(TH[a.thematique] || a.thematique)}</span></p>${ring(s.score_global)}</div>
      <div class="swbody"><div class="swcol1"><div class="swmain">
        ${catK(a) || reu(a) ? `<div class="swid">${catLine(a, 'big')}${reuTag(a, 'big')}</div>` : ''}
        <h2 class="swt"${a.nom !== tn ? ` title="${esc(a.nom)}"` : ''}>${syn(a).etoile_or ? `<span class="or" title="Étoile d'or : formation ou accompagnement payé à 100 % par l'aide. ${esc(syn(a).etoile_or)}">★</span> ` : ''}${esc(tn)}</h2>
        <p class="swac">${esc(s.accroche || '')}</p>
        <div class="swst">
          <div class="c money"><span class="k">Gain</span><b>${esc(g.r)}</b><small>${esc(g.u)}${m ? `<br>≈\u00a0${eur(m)}/mois` : ''}</small></div>
          <div class="c"><span class="k">Temps</span><b>${esc(tpsC(t.b))}</b><small>${esc(t.u.replace(/^de travail /, ''))}</small></div>
          <div class="c dfc d${d}"><span class="k">Difficulté</span><b>${d ? DF[d] : '–'}</b>${pips(d)}</div>
        </div>
        <div class="bdgs">${badges3(a)}</div></div>
          ${p.length ? `<section class="swplan"><p class="k">Le plan en ${p.length} étapes</p><ol class="mini-steps">${p.map(x => `<li><span><b>${esc(x.t)}</b>${x.d ? ' ' + esc(short(x.d, 160)) : ''}</span></li>`).join('')}</ol></section>` : ''}
        </div><div class="swcol2">
          ${s.en_clair ? `<section class="swclair"><p class="k">En clair</p><p>${esc(short(s.en_clair, 480))}</p></section>` : ''}
          ${ce(a) || s.invest_texte || s.prix_propose ? `<section class="swmoney">${ce(a) ? `<div><span class="k">Ce que paie l'entreprise</span><p>${ceB(a)} ${esc(a.cout_entreprise.detail || '')}</p></div>` : ''}${s.prix_propose ? `<div><span class="k">Prix à proposer</span><p>${esc(s.prix_propose)}</p></div>` : ''}${s.invest_texte ? `<div><span class="k">Ta mise de départ</span><p>${esc(s.invest_texte)}</p></div>` : ''}</section>` : ''}
          ${s.attention ? `<p class="swwarn">${esc(s.attention)}</p>` : ''}
        </div>
      </div><p class="swhint" aria-hidden="true">Glisse ← ou → · touche pour ouvrir · fais défiler ↓</p>
      <a class="swgo" href="#/aide/${esc(a.id)}" draggable="false">Voir le plan complet <span aria-hidden="true">→</span></a>
      <span class="stamp yes" aria-hidden="true">Intéressé</span><span class="stamp no" aria-hidden="true">Pas intéressé</span></article>`;
  }
  function filtFields(v) {
    const opts = Object.entries(TH).filter(([k]) => D.some(a => a.thematique === k)).map(([k, l]) => `<option value="${k}">${l}</option>`).join('');
    const qs = `<label class="f" for="q">Rechercher<input id="q" type="search" placeholder="FIPU, apprentissage, CEE…"></label>`;
    const srt = `<label class="f" for="srt">${v === 'cards' ? 'Ordre des cartes' : 'Trier par'}<select id="srt"><option value="score">Score global</option><option value="gain">Gain mensuel</option><option value="auto">Automatisation</option><option value="facile">Le plus facile</option><option value="hab">Sans habilitation</option><option value="acc">Accessibilité</option><option value="reu">Meilleur taux de réussite</option><option value="date">Date limite</option><option value="nom">Nom</option></select></label>`;
    const ct = `<label class="f" for="ct">Coût pour l'entreprise<select id="ct"><option value="aucun">Rien à payer pour l'entreprise, sauf formations (par défaut)</option><option value="">Toutes, même si l'entreprise paie une part</option><option value="partiel">Seulement celles où l'entreprise paie une part</option></select></label>`;
    const ess = `<div class="fess"><label class="f" for="mod"><span class="fessl">Type de business</span><select id="mod"><option value="">Type</option><option value="revente" title="Tu achètes et tu revends">Revente</option><option value="relation" title="Tu touches une commission ou un prix fixe">Mise en relation</option><option value="service">Service</option><option value="materiel">Matériel</option></select></label><label class="chk" for="na"><input id="na" type="checkbox"> Sans<span class="flong"> aucun</span> avis<span class="flong"> (ni de toi, ni de l'équipe)</span></label></div>`;
    return { ess, qs, srt, ct, f: `<label class="f" for="th">Thème<select id="th"><option value="">Tous</option>${opts}</select></label>
    <label class="f" for="st">Statut<select id="st"><option value="">Tous</option><option value="ouverte">Ouverte</option><option value="à venir">À venir</option><option value="à confirmer">À confirmer</option><option value="fermée">Fermée</option></select></label>
    <label class="f" for="dif">Difficulté<select id="dif"><option value="">Toutes</option><option value="2">Facile ou très facile</option><option value="3">Jusqu'à moyenne</option><option value="4">Jusqu'à difficile</option></select></label>
    <label class="f" for="cat">Catégorie<select id="cat"><option value="">Toutes</option>${Object.entries(CAT).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></label>
    <label class="chk"><input id="val" type="checkbox"> Validées par l'équipe</label>
    <label class="chk"><input id="hc" type="checkbox"> Masquer les projets clos</label>
    <label class="chk"><input id="fav" type="checkbox"> Mes aides suivies</label>` };
  }
  function vBusiness() {
    const v = VIEW(), ff = filtFields(v);
    const head = `<div class="bhead"><h1>Aides de l'État</h1>${QUI() ? quiSel() : ''}<div class="vt" role="group" aria-label="Affichage des idées"><button type="button" data-view="cards" aria-pressed="${v === 'cards'}"><i class="ic-cards" aria-hidden="true"></i>Cartes</button><button type="button" data-view="list" aria-pressed="${v === 'list'}"><i class="ic-list" aria-hidden="true"></i>Liste</button></div></div>`;
    if (!(Sync.mode === 'cloud' && !Sync.user) && !QUI()) return `<section class="band bz"><div class="wrap">${head}<div class="whocard"><p class="tag">Étape 1</p><h2>Qui es-tu ?</h2><p class="lede">Tes choix (♥ ou ✕) deviennent ton avis pour l'équipe. Choisis ton prénom : cet appareil s'en souviendra. Tu pourras le changer avec « Je suis », en haut de cette page.</p>${whoBtns('big')}</div></div></section>`;
    if (v === 'list') return `<section class="band bz"><div class="wrap">${head}<p class="lede">Toutes les idées, de la plus intéressante à la moins intéressante. Change le tri selon ce qui compte pour toi.</p>
    <div class="bar">${ff.ess}<span class="count" id="cnt" aria-live="polite"></span>
    <details class="filt" id="filt"><summary>Filtres avancés <span id="nf"></span></summary><div class="fbody">${ff.qs}${ff.srt}${ff.ct}${ff.f}</div></details></div>
    <div class="opps" id="lr"></div></div></section>`;
    if (Sync.mode === 'cloud' && !Sync.user) return `<section class="band bz"><div class="wrap">${head}</div></section>` + vLogin('Connecte-toi pour trier les idées.');
    return `<section class="band bz cards"><div class="wrap">${head}
      <p class="swl">Glisse à droite (♥) si l'idée t'intéresse : elle va dans Mon suivi. Glisse à gauche (✕) sinon. Ton choix apparaît aussi dans l'avis de l'équipe. <span id="nleft" class="nleft"></span></p>
      <div class="swbar">${ff.ess}<details class="filt" id="filt"><summary>Filtres<span class="fadv"> avancés</span> <span id="nf"></span></summary><div class="fbody"><div class="qui-m">${quiSel().replace(/quisel/g, 'quisel2')}</div>${ff.qs}${ff.srt}${ff.ct}${ff.f}</div></details><span class="count" id="cnt" aria-live="polite"></span></div>
      <div class="prog" aria-hidden="true"><i id="progb"></i></div>
      <div class="deckz" id="deckz"></div></div></section>`;
  }
  function drawDeck() {
    const z = $('deckz'); if (!z) return;
    const all = pool(), Q = queue(), seen = all.length - Q.length;
    $('cnt').textContent = Q.length ? `${seen + 1} / ${all.length}` : `${all.length} / ${all.length}`;
    $('progb').style.width = (all.length ? seen / all.length * 100 : 0) + '%';
    $('nleft').textContent = Q.length ? `${Q.length} idée${Q.length > 1 ? 's' : ''} restante${Q.length > 1 ? 's' : ''}.` : '';
    const swl = document.querySelector('.swl'); if (swl) swl.hidden = !Q.length;
    const nf = ['q', 'srt', 'th', 'st', 'dif', 'ct', 'cat', 'val', 'hc', 'fav'].filter(k => k === 'q' ? F.q.trim() : k === 'srt' ? F.srt !== 'score' : k === 'ct' ? F.ct !== 'aucun' : F[k]).length;
    $('nf').textContent = nf ? `(${nf} actif${nf > 1 ? 's' : ''})` : '';
    const top = Q[0], nx = Q[1], nNo = Q.length ? 0 : all.filter(a => myNo(a.id)).length;
    const topCls = 'top' + (SW.ret ? ' ret-' + SW.ret : top && top.id === SW.prevNext ? ' promo' : '');
    z.innerHTML = `<div class="deck" id="deck">${Q.length ? (nx ? swCard(nx, 'next' + (nx.id !== SW.prevNext ? ' enter' : '')) : '') + swCard(top, topCls)
      : !all.length ? `<div class="done"><h2>Aucune idée avec ces filtres</h2><p>Aucune idée ne correspond à ces filtres.</p><div class="row-btn"><button type="button" class="btn pri" id="swclear">Retirer les filtres</button><button type="button" class="btn" data-view="list">Voir la liste</button></div></div>`
      : `<div class="done"><h2>Tu as tout vu</h2><p>${all.length ? `Tu as vu les ${all.length} idées. Celles que tu as aimées sont dans <a href="#/suivi">Mon suivi</a>.${nNo ? ` Tu en as écarté ${nNo}.` : ''}` : 'Aucune idée ne correspond à ces filtres.'}</p><div class="row-btn">${nNo ? `<button type="button" class="btn pri" id="swreset">Revoir les idées écartées</button>` : ''}<button type="button" class="btn" data-view="list">Voir la liste</button></div></div>`}</div>
      <div class="sw-btns">
        <div><button type="button" class="round no" id="swno" aria-label="Pas intéressé" ${Q.length ? '' : 'disabled'}>✕</button><span aria-hidden="true">Pas intéressé</span></div>
        <div><button type="button" class="round undo" id="swun" aria-label="Annuler le dernier choix" ${SW.hist.length ? '' : 'disabled'}>↺</button><span aria-hidden="true">Annuler</span></div>
        <div><button type="button" class="round yes" id="swyes" aria-label="Ça m'intéresse" ${Q.length ? '' : 'disabled'}>♥</button><span aria-hidden="true">Ça m'intéresse</span></div>
      </div><p class="note center kbd">À la souris : attrape la carte et glisse-la à gauche ou à droite. Au clavier : flèches gauche et droite. Clique sur la carte pour ouvrir son plan, ou fais-la défiler pour lire les détails.</p>`;
    SW.prevNext = nx ? nx.id : null; SW.ret = '';
    fitCards(); bindDeck();
    const kb = document.querySelector('.bz.cards .kbd'); if (kb && !Q.length) kb.hidden = true;
    const cf = $('swclear'); if (cf) cf.onclick = () => { Object.assign(F, { q: '', th: '', st: '', nat: '', dif: '', ct: 'aucun', cat: '', mod: '', na: false, fav: false, val: false, hc: false }); ls.set('filters', F); ['q', 'th', 'st', 'nat', 'dif', 'cat', 'mod'].forEach(i => $(i) && ($(i).value = '')); $('ct') && ($('ct').value = 'aucun'); ['fav', 'val', 'hc', 'na'].forEach(i => $(i) && ($(i).checked = false)); drawDeck(); toast('Filtres retirés.'); ($('swno') || app).focus(); };
    const rs = $('swreset'); if (rs) rs.onclick = () => { all.forEach(a => myNo(a.id) && SW.redo.add(a.id)); SW.hist = []; drawDeck(); toast('Les idées écartées sont de retour. Ton avis ne change que si tu choisis à nouveau.'); ($('swno') || app).focus(); };
  }
  // Montre seulement les étapes du plan qui tiennent dans la carte (rien ne déborde).
  // Bas d'un élément dans sa carte, sans tenir compte des animations (transform) en cours.
  function fitCards() {
    const kbd = document.querySelector('.bz.cards .kbd'); if (kbd && document.querySelector('.sw.top')) kbd.hidden = false;
    // La carte défile : on ne coupe plus son contenu. On retire seulement les badges qui débordent à droite (on garde « Automatisable »).
    document.querySelectorAll('.sw').forEach(c => { const bg = c.querySelector('.swmain .bdgs'); if (!bg) return; const bs = [...bg.children]; bs.forEach(x => x.hidden = false); const r = bg.getBoundingClientRect().right; for (let i = bs.length - 1; i > 0 && bs[i].getBoundingClientRect().right > r + 1; i--) bs[i].hidden = true;
      const bd = c.querySelector('.swbody'), h = c.querySelector('.swhint'); if (bd && h) { const up = () => h.classList.toggle('off', bd.scrollTop > 20); requestAnimationFrame(() => setTimeout(up, 60)); bd.onscroll = () => { bd.dataset.st = Date.now(); up(); }; } });
  }
  addEventListener('resize', () => { clearTimeout(fitCards.t); fitCards.t = setTimeout(() => fitCards(), 150); });
  // Après chaque glissement : petite boîte pour écrire son avis (facultatif, ne bloque pas les cartes suivantes).
  const RVP = new WeakMap();
  function askReview(r, yes) {
    const old = $('rvbox'); if (old) old.querySelector('form').requestSubmit();
    const a = byId(r.aide_id); if (!a) return;
    const box = document.createElement('div'); box.id = 'rvbox'; box.className = 'rvbox ' + (yes ? 'yes' : 'no'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Ton avis sur ce business');
    box.innerHTML = `<form><p class="rvt"><b>${yes ? '♥ Intéressé' : '✕ Pas intéressé'}</b> · ${esc(a.nom.length > 60 ? a.nom.slice(0, 58) + '…' : a.nom)}</p>
      <label class="f" for="rvtxt">Ton avis pour l'équipe<textarea id="rvtxt" maxlength="1000" rows="3" placeholder="${yes ? 'Pourquoi ça t\'intéresse ? Ex. je connais des boulangers, facile à démarcher' : 'Pourquoi pas ? Ex. trop de concurrence, besoin d\'un agrément'}"></textarea></label>
      <p class="rvi"><em>Ton avis est vital : il aide les autres membres à choisir, et l'IA s'en sert pour adapter ses conseils et ses plans d'action.</em></p>
      <div class="row-btn"><button type="submit" class="btn pri sm">Enregistrer l'avis</button><button type="button" class="btn sm" data-skip>Passer</button></div></form>`;
    document.body.appendChild(box);
    const ta = box.querySelector('textarea'); ta.value = r.commentaire || '';
    const close = () => { const inBox = box.contains(document.activeElement); box.remove(); const y = $('swyes'); if (y && inBox) y.focus(); };
    const save = async () => { const t = ta.value.trim().slice(0, 1000); close();
      if (t === (r.commentaire || '')) return;
      r.commentaire = t; const cur = A.find(x => x.aide_id === r.aide_id && isMine(x)); if (cur) cur.commentaire = t;
      await RVP.get(r); const ok = await Sync.saveAvis(cur || r);
      toast(ok === false ? 'Avis non envoyé : vérifie ta connexion puis réessaie depuis la fiche.' : 'Avis enregistré pour l\'équipe.'); };
    box.querySelector('form').addEventListener('submit', e => { e.preventDefault(); save(); });
    // « Passer » ou Échap : rien n'est perdu, un texte déjà tapé est enregistré.
    const skip = () => ta.value.trim() ? save() : close();
    box.querySelector('[data-skip]').addEventListener('click', skip);
    box.addEventListener('keydown', e => { if (e.key === 'Escape') skip(); });
  }
  function bindDeck() {
    const deck = $('deck'); if (!deck) return;
    const top = deck.querySelector('.sw.top');
    const decide = yes => {
      const c = deck.querySelector('.sw.top'); if (!c || c.dataset.busy) return; if (!QUI()) { needWho().then(n => n && route()); return; } c.dataset.busy = 1;
      const id = c.dataset.id; c.classList.remove('drag'); c.style.transform = ''; c.classList.add(yes ? 'out-r' : 'out-l'); deck.style.setProperty('--p', 1);
      const prev = A.find(r => r.aide_id === id && isMine(r)) || null;
      SW.hist.push({ id, prev, fav: S[id] ? Object.assign({}, S[id]) : null, dir: yes ? 'r' : 'l', redo: SW.redo.delete(id) });
      const r = { aide_id: id, user_id: Sync.me, nom: myName(), verdict: yes ? 'interesse' : 'non', interet: prev?.interet || 0, commentaire: prev?.commentaire || '' };
      A = A.filter(x => !(x.aide_id === id && isMine(x))).concat(r);
      RVP.set(r, Sync.saveAvis(r)); if (!/^\[CLOS\]/.test(r.commentaire || '')) askReview(r, yes);
      if (yes) { S[id] = Object.assign({ aide_id: id, statut: 'a_etudier', note: '' }, S[id] || {}, { favori: true }); Sync.saveSuivi(S[id]); toast('Ajoutée à Mon suivi'); }
      else toast('Idée écartée. ↺ pour annuler.');
      const kb = document.activeElement && document.activeElement.id;
      setTimeout(() => { drawDeck(); const b = kb && $(kb); if (b && !b.disabled) b.focus(); else if (kb) ($('swun') || app).focus(); }, 300);
    };
    $('swyes').onclick = () => decide(true); $('swno').onclick = () => decide(false);
    $('swun').onclick = () => {
      const h = SW.hist.pop(); if (!h) return; $('rvbox')?.remove();
      A = A.filter(x => !(x.aide_id === h.id && isMine(x))); const r = h.prev || { aide_id: h.id, user_id: Sync.me, nom: myName(), verdict: '', interet: 0, commentaire: '' };
      if (h.prev) A.push(h.prev); Sync.saveAvis(r);
      if (h.fav) { S[h.id] = h.fav; Sync.saveSuivi(h.fav); } else if (S[h.id]) { S[h.id].favori = false; Sync.saveSuivi(S[h.id]); }
      if (h.redo) SW.redo.add(h.id); SW.ret = h.dir; drawDeck();
      $('swun').disabled ? $('swno')?.focus() : $('swun').focus();
    };
    document.onkeydown = e => {
      if (!$('deck')) { document.onkeydown = null; return; }
      if (e.target.closest && e.target.closest('input,select,textarea')) return;
      if (e.key === 'ArrowRight') decide(true); if (e.key === 'ArrowLeft') decide(false);
    };
    if (!top) return;
    let x0 = null, y0 = 0, dx = 0, dy = 0;
    const set = (x, y) => { top.style.transform = `translate(${x}px,${y * .15}px) rotate(${x / 22}deg)`; top.style.setProperty('--yes', Math.max(0, Math.min(1, x / 100))); top.style.setProperty('--no', Math.max(0, Math.min(1, -x / 100))); deck.style.setProperty('--p', Math.min(1, Math.abs(x) / 140)); };
    top.addEventListener('pointerdown', e => { if (e.button > 0 || e.target.closest('a,button')) return;
      // Clic sur la barre de défilement de la carte : on laisse défiler, sans glisser.
      const sb = e.target.closest('.swbody'); if (sb && e.pointerType === 'mouse' && sb.offsetWidth > sb.clientWidth && e.clientX > sb.getBoundingClientRect().left + sb.clientWidth) return; x0 = e.clientX; y0 = e.clientY; dx = dy = 0; top.setPointerCapture(e.pointerId); top.classList.add('drag'); });
    top.addEventListener('pointermove', e => { if (x0 == null) return; dx = e.clientX - x0; dy = e.clientY - y0; set(dx, dy); });
    const end = ev => { if (x0 == null) return; x0 = null; top.classList.remove('drag');
      if (Math.abs(dx) > 100) decide(dx > 0);
      else { set(0, 0); top.style.transform = ''; const sb = top.querySelector('.swbody'), justScrolled = sb && Date.now() - (+sb.dataset.st || 0) < 350;
        if (ev.type === 'pointerup' && !justScrolled && Math.abs(dx) < 6 && Math.abs(dy) < 6) location.hash = '#/aide/' + encodeURIComponent(top.dataset.id); } };
    top.addEventListener('pointerup', end); top.addEventListener('pointercancel', end);
  }
  function bindBusiness() {
    app.addEventListener('click', bindBusiness.vt || (bindBusiness.vt = e => { const b = e.target.closest('[data-view]'); if (!b || !location.hash.startsWith('#/business')) return; ls.set('bview', b.dataset.view); route(); const n = document.querySelector(`.vt [data-view="${b.dataset.view}"]`); n && n.focus(); }));
    if (!$('q')) return;
    if (!['score', 'gain', 'auto', 'facile', 'hab', 'acc', 'reu', 'date', 'nom'].includes(F.srt)) F.srt = 'score';
    const redraw = () => VIEW() === 'list' ? drawRows() : drawDeck();
    if (F.ct && !isCE(F.ct)) F.ct = '';
    if (!Object.hasOwn(CAT, F.cat || '')) F.cat = ''; if (!MOD[F.mod]) F.mod = '';
    ['q', 'th', 'st', 'srt', 'dif', 'ct', 'cat', 'mod'].forEach(i => { $(i).value = F[i]; $(i).addEventListener('input', () => { F[i] = $(i).value; ls.set('filters', F); redraw(); }); });
    { const fd = $('filt'); if (fd) fd.addEventListener('toggle', () => { const fb = fd.querySelector('.fbody'); if (!fb) return; if (fd.open && getComputedStyle(fb).position === 'fixed') { const t = Math.round(fd.querySelector('summary').getBoundingClientRect().bottom + 6); fb.style.top = t + 'px'; fb.style.maxHeight = `calc(100svh - ${t}px - var(--tb,56px) - 12px)`; } else { fb.style.top = ''; fb.style.maxHeight = ''; } }); }
    F.nat = ''; ['fav', 'val', 'hc', 'na'].forEach(i => { $(i).checked = !!F[i]; $(i).addEventListener('change', () => { F[i] = $(i).checked; ls.set('filters', F); redraw(); }); });
    if ($('lr')) bindOpps($('lr'));
    redraw();
  }

  function rows() {
    const q = F.q.trim().toLowerCase();
    const r = D.filter(a => (!F.th || a.thematique === F.th) && (!F.st || a.statut === F.st) && (!F.dif || (syn(a).difficulte || 5) <= +F.dif) && (!F.hc || !closR(a.id)) && (!F.nat || (F.nat === 'lien' ? syn(a).lien : syn(a).nature === F.nat)) && (!F.ct || (F.ct === 'aucun' ? ok0(a) : ce(a) === F.ct)) && (!F.cat || catK(a) === F.cat) && (!F.mod || !MOD[F.mod] || MOD[F.mod](a)) && (!F.na || !avisOf(a.id).length) && (!F.fav || S[a.id]?.favori) && (!F.val || avisOf(a.id).some(x => x.verdict === 'valide')) && (!q || [a.nom, a.financeur, a.montant_resume, a.beneficiaires, a.id, syn(a).accroche].join(' ').toLowerCase().includes(q)));
    const k = { gain: a => gMois(a), auto: a => syn(a).automatisation || 0, hab: a => syn(a).habilitation || 0, facile: a => 6 - (syn(a).difficulte || 5), acc: a => acc(a), reu: a => reu(a)?.t ?? -1 }[F.srt];
    if (F.srt === 'nom') r.sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
    else if (F.srt === 'date') r.sort((a, b) => (/^\d/.test(a.date_limite || '') ? a.date_limite : '9').localeCompare(/^\d/.test(b.date_limite || '') ? b.date_limite : '9'));
    else if (k) r.sort((a, b) => closed(a) - closed(b) || k(b) - k(a) || sortScore(a, b));
    else r.sort(sortScore);
    return r;
  }
  function drawRows() {
    const r = rows();
    const on = r.filter(a => !closed(a) && !closR(a.id)).length, offN = r.length - on;
    $('cnt').textContent = `${on} idée${on > 1 ? 's' : ''} active${on > 1 ? 's' : ''}${offN ? ` · ${offN} fermée${offN > 1 ? 's' : ''} ou close${offN > 1 ? 's' : ''}` : ''}`;
    const nf = ['th', 'st', 'dif', 'cat'].filter(k => F[k]).length + (F.ct !== 'aucun' ? 1 : 0) + (F.q.trim() ? 1 : 0) + (F.srt !== 'score' ? 1 : 0) + ['val', 'hc', 'fav'].filter(k => F[k]).length;
    if ($('nf')) $('nf').textContent = nf ? `(${nf} actif${nf > 1 ? 's' : ''})` : '';
    $('lr').innerHTML = r.length ? r.map(opp).join('') : '<p class="pad empty">Aucune aide ne correspond à ces filtres.</p>';
  }
  function vAvis(a) {
    const mine = A.find(r => r.aide_id === a.id && isMine(r)) || { verdict: '', interet: 0, commentaire: '' };
    const need = Sync.mode === 'cloud' && !Sync.user;
    return `<aside class="panel" id="avis"><h3>Avis de l'équipe</h3>
      <div class="tm">${team(a.id).map(({ n, r }) => `<div class="tr"><i class="av ${r ? (VD[r.verdict] || ['', 'mid'])[1] : 'none'}">${esc(n[0])}</i><div><b>${esc(n)}</b> ${r && VD[r.verdict] ? `<span class="vd ${VD[r.verdict][1]}">${VD[r.verdict][0]}</span>` : '<span class="sub">pas encore d\'avis</span>'}${r && r.interet ? (k => `<div class="stars" aria-label="Intérêt ${k} sur 5">${'★'.repeat(k)}<span>${'★'.repeat(5 - k)}</span></div>`)(Math.max(0, Math.min(5, r.interet | 0))) : ''}${r && r.commentaire ? `<p class="cm">${esc(String(r.commentaire).replace(/^\[CLOS\]\s*/, ''))}</p>` : ''}</div></div>`).join('')}</div>
      ${a.reponses_claude?.length ? `<div class="rcl"><h4>Réponses de Claude aux avis</h4>${a.reponses_claude.map(x => `<div class="rc"><p class="rcq"><b>${esc(x.a)}</b>${x.le ? ' · ' + esc(fr(x.le)) : ''} : « ${esc(short(x.avis, 160))} »</p><p>${esc(x.reponse)}</p>${x.statut === 'clos' ? `<p class="rcclos">Clos : avis traité${x.clos_le ? ' le ' + esc(fr(x.clos_le)) : ''}</p>` : ''}</div>`).join('')}</div>` : ''}
      ${need ? '<p class="note"><a href="#/connexion">Connecte-toi</a> pour donner ton avis.</p>' : !QUI() ? `<div class="my"><h4>Qui es-tu ?</h4><p class="note">Choisis ton prénom avant de donner ton avis. Cet appareil s'en souviendra.</p>${whoBtns()}</div>` : `<div class="my"><div class="myh"><h4>Mon avis</h4>${quiSel()}</div>
        <div class="seg sm" id="vd">${Object.entries(VD).filter(([k]) => k !== 'clos').map(([k, [l, c]]) => `<button type="button" class="${c}" data-v="${k}" aria-pressed="${mine.verdict === k}">${l}</button>`).join('')}</div>
        <div class="rate" id="rate" role="group" aria-label="Intérêt">${[1, 2, 3, 4, 5].map(n => `<button type="button" data-n="${n}" aria-pressed="${n <= mine.interet}" aria-label="Intérêt ${n} sur 5">${n <= mine.interet ? '★' : '☆'}</button>`).join('')}<span class="note">intérêt</span></div>
        <textarea id="cmt" placeholder="Un commentaire pour l'équipe (facultatif)" maxlength="1000">${esc(mine.commentaire)}</textarea>
        <button class="pri" id="sav" type="button">Enregistrer mon avis</button><span class="note" id="amsg"></span></div>`}
    </aside>`;
  }
  function bindAvis(a) {
    if (!$('sav')) return;
    const st = { verdict: '', interet: 0 };
    const mine = A.find(r => r.aide_id === a.id && isMine(r)); if (mine) Object.assign(st, { verdict: mine.verdict, interet: mine.interet });
    $('vd').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; st.verdict = st.verdict === b.dataset.v ? '' : b.dataset.v; $('vd').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x.dataset.v === st.verdict)); });
    $('rate').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; st.interet = +b.dataset.n === st.interet ? 0 : +b.dataset.n; $('rate').querySelectorAll('button').forEach(x => { x.setAttribute('aria-pressed', +x.dataset.n <= st.interet); x.textContent = +x.dataset.n <= st.interet ? '★' : '☆'; }); });
    $('sav').onclick = async () => {
      const nom = QUI(); if (!nom) { route(); return; }
      const r = { aide_id: a.id, user_id: Sync.me, nom, verdict: st.verdict, interet: st.interet, commentaire: $('cmt').value.trim() };
      const ok = await Sync.saveAvis(r);
      if (ok) { A = A.filter(x => !(x.aide_id === a.id && isMine(x))).concat(r); $('avis').outerHTML = vAvis(a); bindAvis(a); const n = avisOf(a.id).length; $('fab').textContent = 'Avis et suivi' + (n ? ' (' + n + ')' : ''); toast('Avis enregistré'); }
      else $('amsg').textContent = 'Échec de l\'enregistrement, réessaie.';
    };
  }

  // ---------- Fiche : carte d'identité, plan précis, marché, réussite ----------
  const CL = Object.assign(Object.create(null), { aucune: 'Aucune', base: 'De base', metier: 'Métier' }), CLo = ['aucune', 'base', 'metier'];
  const QUIH = Object.assign(Object.create(null), { toi: 'pour toi', partenaire: 'pour le partenaire', client: 'pour le client' });
  const arr = x => Array.isArray(x) ? x.filter(v => v != null && v !== '') : [];
  const ps = t => t ? `<p>${esc(t)}</p>` : '';
  // Valeur courte d'une case : le texte avant la première parenthèse (le détail complet reste dans « Détail + »).
  const head1 = t => String(t || '').split('(')[0].trim().replace(/[\s,;:.–-]+$/, '') || String(t || '').trim();
  // Optionnel : « Optionnel : X (…) » -> « Optionnel : X » ; coupe à une virgule (jamais au milieu d'un mot) si c'est encore long.
  const headOpt = t => { const m = String(t || '').trim().match(/^([^:]{1,20}?)\s*:\s*([\s\S]*)$/), lab = m ? m[1] : '', v = head1(m ? m[2] : t) || '';
    let w = v; if (w.length > 80) { const c = w.split(/,\s+(?:et\s+)?|\s+et\s+(?=\S+\s)/); let o = c[0]; for (let i = 1; i < c.length && (o + ', ' + c[i]).length <= 80; i++) o += ', ' + c[i]; w = o; }
    return lab ? lab + ' : ' + w : w; };
  function vIdent(a) {
    const y = syn(a), m = mk(a), r = reu(a), k = catK(a);
    const T = (key, lab, val, sub, txt, tone) => `<details class="idt${tone ? ' ' + (tone.startsWith('g-') ? tone : 't-' + tone) : ''}" data-k="${key}"><summary>${ico(key)}<span class="il">${lab}</span><span class="iv">${val}</span>${sub ? `<small>${sub}</small>` : ''}</summary><div class="ix">${txt || '<p class="note">Pas encore d\'explication pour cette aide.</p>'}</div></details>`;
    // 1. Type
    const rvk = y.invest_revente_texte && k !== 'revente', tx = [y.categorie_texte, buyTxt(a) ? 'En clair : ' + buyTxt(a) + '.' : '', rvk ? 'Revente possible : ' + y.invest_revente_texte + '.' : ''].filter(Boolean);
    const tb = typeBdg(a), tv = typeVia(a);
    const t1 = T('type', 'Type', typeHead(a, 'big') || '—', [tv ? VIA : buyTxt(a) ? esc(buyTxt(a).replace(/^l/, 'L')) : '', tb ? `<span class="tbd">${tb}</span>` : ''].filter(Boolean).join(' '), tx.length ? tx.map(ps).join('') : k ? '<p class="note">Type déduit de la nature de l\'aide ; le détail arrive à la prochaine mise à jour.</p>' : '');
    // 2. Mise de départ
    let mv = '—', mt = '';
    if (y.invest_obligatoire === false) { mv = 'Aucune obligatoire'; mt = 'ok'; }
    else if (y.invest_obligatoire === true) { const mm = String(y.invest_obligatoire_texte || '').match(/\d[\d\s\u00a0\u202f.,]*\s?€(\s?(\/|par)\s?mois)?/); mv = 'Obligatoire' + (mm ? ' : ' + mm[0].trim() : ''); mt = 'warn'; }
    else if (y.invest_texte) mv = head1(y.invest_texte);
    const t2 = T('mise', 'Mise de départ', esc(mv), y.invest_optionnel_texte ? esc(headOpt(y.invest_optionnel_texte)) : '', [y.invest_obligatoire_texte, y.invest_optionnel_texte, y.invest_obligatoire == null ? y.invest_texte : '', y.invest_revente_texte].filter(Boolean).map(ps).join(''), mt);
    // 3. Temps pour démarrer
    const t3 = T('temps', 'Temps pour démarrer', esc(head1(y.lancement_texte || y.delai_texte || '—')), y.lancement_texte ? 'avant le 1er client' : y.delai_texte ? 'jusqu\'au 1er client (estimation)' : '', [y.lancement_texte ? 'Pour monter le business avant le premier client : ' + y.lancement_texte + '.' : '', y.delai_texte ? 'Premier client en : ' + y.delai_texte + '.' : '', y.temps_texte ? 'Ensuite, temps de travail : ' + y.temps_texte + '.' : ''].filter(Boolean).map(ps).join(''));
    // 4. Compétences
    const C = arr(y.competences).filter(c => typeof c === 'object'), cmax = C.reduce((mx, c) => Math.max(mx, CLo.indexOf(c.niveau)), -1);
    const t4 = T('comp', 'Compétences', cmax >= 0 ? CL[CLo[cmax]] + (cmax === 0 ? ' requise' : '') : '—', C.length ? esc(short(C.map(c => c.nom).join(', '), 70)) : '', ps(y.competences_texte) + (C.length ? `<ul>${C.map(c => `<li><b>${esc(c.nom)}</b> · ${esc(CL[c.niveau] || c.niveau || '')}</li>`).join('')}</ul>` : ''), cmax === 0 ? 'ok' : cmax === 2 ? 'warn' : '');
    // 5. Agréments / certificats
    let hv, ht, hs = '';
    const H = Array.isArray(y.habilitations) ? y.habilitations.filter(h => h && typeof h === 'object') : null;
    if (H) { const mine = H.filter(h => h.obligatoire && (h.pour_qui || 'toi') === 'toi'); if (!mine.length) { hv = 'Aucun pour toi'; ht = 'ok'; if (H.some(h => h.obligatoire)) hs = 'le partenaire doit être habilité'; } else { hv = mine.length + ' obligatoire' + (mine.length > 1 ? 's' : ''); ht = 'warn'; hs = esc(short(mine.map(h => h.nom).join(', '), 70)); } }
    else { const h = y.habilitation || 0; hv = h >= 8 ? 'Aucun pour toi' : h >= 5 ? 'Habilitation légère' : 'Partenaire habilité requis'; ht = h >= 8 ? 'ok' : 'warn'; }
    const t5 = T('hab', 'Agréments / certificats', esc(hv), hs, ps(y.habilitations_texte) + (H && H.length ? `<ul>${H.map(h => `<li><b>${esc(h.nom)}</b> · ${h.obligatoire ? 'obligatoire' : 'conseillé'}${QUIH[h.pour_qui] ? ' ' + QUIH[h.pour_qui] : ''}${h.cout ? ' · coût : ' + esc(h.cout) : ''}${h.delai ? ' · délai : ' + esc(h.delai) : ''}${h.comment ? `<br><span class="sub">${esc(h.comment)}</span>` : ''}</li>`).join('')}</ul>` : ''), ht);
    // 6. Taux de réussite
    const t6 = T('reu', 'Taux de réussite', r ? `${r.t}\u00a0%` : 'Pas encore calculé', r ? gauge(r) : '', r ? `<p>Niveau ${RN[r.n].toLowerCase()}. ${r.f.slice(0, 3).map(f => esc(f.nom)).join(' · ')}</p><p class="note">Estimation, pas une garantie. Le détail est dans « Taux de réussite » plus bas.</p>` : '<p class="note">Le taux arrive avec la prochaine mise à jour des données.</p>', r ? 'g-' + r.n : '');
    // 7. Âge de l'aide / phase
    const ph = m && PH[m.phase] ? m.phase : '';
    const t7 = T('phase', 'Âge de l\'aide', ph ? PH[ph][0] + (ph === 'jeune' ? ' : créneau idéal' : '') : '—', m && ym(m.aide_depuis) ? 'depuis ' + ym(m.aide_depuis) : ph ? esc(PH[ph][1]) : '', ph ? ps(m.phase_texte) + `<p class="note">${esc(PH[ph][0])} = ${esc(PH[ph][1])}.</p>` : '', ph === 'jeune' ? 'ok' : ph === 'fin' ? 'warn' : '');
    // 8. Concurrence
    const cc = m ? n15(m.concurrence) : 0;
    const t8 = T('conc', 'Concurrence', cc ? `${cc}/5 <small class="ivs">${CC[cc]}</small>` : '—', cc ? pips(cc).replace('class="pips"', 'class="pips cc' + cc + '"') : '', m ? ps(m.concurrence_texte) + (arr(m.concurrents).length ? `<ul>${arr(m.concurrents).map(c => `<li>${esc(c)}</li>`).join('')}</ul>` : '') : '', cc && cc <= 2 ? 'ok' : cc >= 4 ? 'warn' : '');
    return `<div class="idg">${t1}${t2}${t3}${t4}${t5}${t6}${t7}${t8}</div><p class="note">Touche une case pour lire l'explication.</p>`;
  }
  // Glossaire : infobulle <abbr title> sur les sigles, appliquée au HTML déjà échappé, hors balises et hors liens.
  const GLO = { ETI: 'Entreprise de taille intermédiaire, 250 à 4 999 salariés', NAF: 'Code d\'activité de l\'entreprise, visible sur Pappers', Qualiopi: 'Certification qualité obligatoire pour les organismes de formation financés par l\'État', SYMOP: 'Syndicat des fabricants de machines', Syntec: 'Fédération des sociétés de conseil et d\'ingénierie', PME: 'Petite et moyenne entreprise', TPE: 'Très petite entreprise', OPCO: 'Organisme qui finance la formation des salariés', SIRET: 'Numéro d\'identification de ton entreprise', RGE: 'Label obligatoire pour certains travaux de rénovation' };
  const GLR = new RegExp('(?<![\\p{L}\\p{N}_])(' + Object.keys(GLO).join('|') + ')(?![\\p{L}\\p{N}_])', 'gu');
  function gloss(html) {
    let skip = 0;
    return String(html).split(/(<[^>]*>)/).map(x => {
      if (x[0] === '<') { const t = x.match(/^<(\/?)(a|abbr|button|textarea|script|style)\b/i); if (t) skip = Math.max(0, skip + (t[1] ? -1 : 1)); return x; }
      return skip ? x : x.replace(GLR, w => `<abbr class="gls" title="${esc(GLO[w])}" tabindex="0">${w}</abbr>`);
    }).join('');
  }
  const pplan = a => arr(syn(a).plan).filter(x => typeof x === 'object' && (x.etape || x.comment));
  function vPlanP(a) {
    const P = pplan(a), na = P.filter(x => x.auto).length;
    return gloss(`<p class="note">${P.length} étapes, de zéro jusqu'au premier encaissement, puis la répétition.${na ? ` ${na} étape${na > 1 ? 's' : ''} automatisable${na > 1 ? 's' : ''}.` : ''}</p><ol class="pplan" id="pplan">${P.map((x, i) => `<li${x.auto ? ' class="auto"' : ''}><span class="num">${i + 1}</span><div><div class="pph"><b>${esc(x.etape)}</b>${x.auto ? '<span class="bdg aut">Automatisable</span>' : ''}</div>${ps(x.comment)}${x.outil || x.duree ? `<p class="ppm">${x.outil ? `<span><i>Outil</i><em class="ppv">${esc(x.outil)}</em></span>` : ''}${x.duree ? `<span><i>Durée</i><em class="ppv">${esc(x.duree)}</em></span>` : ''}</p>` : ''}</div></li>`).join('')}</ol>`);
  }
  const meter = (n, L, bad) => n ? `<p class="meter m-${bad ? (n >= 4 ? 'warn' : n <= 2 ? 'ok' : 'mid') : (n >= 4 ? 'ok' : n <= 2 ? 'warn' : 'mid')}">${pips(n)}<b>${L[n]}</b><small>${n}/5</small></p>` : '<p class="note">Non évalué.</p>';
  function vMarche(a) {
    const m = mk(a); if (!m) return '';
    const ph = PH[m.phase] ? m.phase : '', t0 = /^\d{4}-\d{2}/.test(m.aide_depuis || '') ? m.aide_depuis.slice(0, 7) : '', fin = /^\d{4}-\d{2}-\d{2}$/.test(m.fin || '') ? m.fin : '';
    let pos = { nouvelle: 15, jeune: 40, mature: 65, fin: 90 }[ph] ?? 50;
    if (t0 && fin) { const a0 = Date.parse(t0 + '-01'), a1 = Date.parse(fin), n = Date.parse(today()); if (a1 > a0) pos = Math.max(3, Math.min(97, (n - a0) / (a1 - a0) * 100)); }
    const K = arr(m.mots_cles).filter(x => typeof x === 'object' && x.mot), rc = RC[m.resultats_concurrents] || RC.inconnu, src = arr(m.sources).filter(hrefOk);
    return gloss(`<div class="mkt">
      <div class="mk wide"><h3>Âge de l'aide</h3><div class="frise"><div class="fl" aria-hidden="true"><span class="fd s"></span><span class="fd now" style="--x:${pos.toFixed(0)}%"></span><span class="fd e"></span></div>
        <div class="flab"><span>Depuis<b>${esc(ym(t0) || m.aide_depuis || 'non vérifié')}</b></span><span class="c">Aujourd'hui<b>${esc(fr(today()))}</b></span><span class="r">Fin<b>${esc(fin ? fr(fin) : m.fin || 'non vérifié')}</b></span></div>
        <ol class="phs" aria-label="Phase du marché">${Object.entries(PH).map(([k, [l, d]]) => `<li class="${k === ph ? 'on' : ''}"${k === ph ? ' aria-current="step"' : ''}><b>${l}</b><span>${esc(d)}</span></li>`).join('')}</ol></div>${ps(m.phase_texte)}</div>
      <div class="mk"><h3>Demande</h3>${meter(n15(m.demande), DM)}${K.length ? `<ul class="kw">${K.map(x => `<li><span>${esc(x.mot)}</span><b class="v-${['faible', 'moyen', 'fort'].includes(x.volume) ? x.volume : 'na'}">${esc(x.volume || '?')}</b><a class="kwv" href="${esc('https://trends.google.com/trends/explore?geo=FR&q=' + encodeURIComponent(String(x.mot)))}" target="_blank" rel="noopener" aria-label="${esc('Vérifier « ' + x.mot + ' » sur Google Trends')}">Vérifier</a></li>`).join('')}</ul><p class="note">Volumes de recherche : estimation, à vérifier.</p><p class="note">Volume deviné, pas mesuré : clique sur Vérifier pour voir la tendance réelle sur Google Trends.</p>` : ''}${ps(m.demande_texte)}</div>
      <div class="mk"><h3>Concurrence</h3>${meter(n15(m.concurrence), CC, true)}${arr(m.concurrents).length ? `<ul>${arr(m.concurrents).map(c => `<li>${esc(c)}</li>`).join('')}</ul>` : ''}${ps(m.concurrence_texte)}</div>
      <div class="mk"><h3>Résultats des concurrents</h3><p><span class="rc r-${rc[1]}">${rc[0]}</span></p>${ps(m.resultats_texte)}</div>
      ${m.verdict ? `<div class="mk wide verdict"><h3>Verdict</h3><p>${esc(m.verdict)}</p></div>` : ''}
      ${arr(m.a_creuser).length ? `<div class="mk wide"><h3>À creuser</h3><ul class="dig">${arr(m.a_creuser).map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
      ${src.length ? `<div class="mk wide"><h3>Sources</h3><ul class="srcs">${src.map(u => `<li><a href="${esc(u)}" target="_blank" rel="noopener">${esc(short(u.replace(/^https?:\/\/(www\.)?/i, ''), 70))}</a></li>`).join('')}</ul></div>` : ''}
    </div>`);
  }
  function vReu(a) {
    const r = reu(a); if (!r) return '';
    const E = f => f.effet === '+' ? 'p' : f.effet === '-' || f.effet === '−' ? 'm' : 'z';
    return `<div class="reuw"><div class="reuh g-${r.n}"><b>${r.t}\u00a0%</b><span>Niveau ${RN[r.n].toLowerCase()}</span>${gauge(r)}</div>
      ${r.f.length ? `<p class="fac0">Point de départ : <b>${r.b}\u00a0%</b></p><ul class="fac">${r.f.map(f => { const e = E(f), pt = Number.isFinite(+f.pts) && f.pts !== null && f.pts !== '' ? Math.round(+f.pts) : null; return `<li class="${e}"><i aria-hidden="true">${e === 'p' ? '+' : e === 'm' ? '−' : '='}</i><span class="sr">${e === 'p' ? 'Point positif' : e === 'm' ? 'Point négatif' : 'Neutre'} : </span><div><b>${esc(f.nom)}</b>${f.texte ? ' ' + esc(f.texte) : ''}</div>${pt !== null ? `<span class="pts ${pt > 0 ? 'p' : pt < 0 ? 'm' : 'z'}">${pt > 0 ? '+' + pt : pt < 0 ? '−' + -pt : '0'}</span>` : ''}</li>`; }).join('')}</ul><p class="fact">Total : <b>${r.t}\u00a0%</b>${(() => { const P = r.f.map(f => +f.pts); if (!P.length || P.some(v => !Number.isFinite(v))) return ''; const raw = r.b + P.reduce((x, v) => x + v, 0); return raw !== r.t ? ` <small>(${raw}\u00a0% ramené dans la limite)</small>` : ''; })()}</p>` : ''}
      <p class="note">Calcul automatique à partir d'estimations, limité entre 10 et 85 %. Ce n'est pas une garantie.</p>
      <p class="warn">Estimation, pas une garantie. Le taux tient compte de la difficulté, du marché, de la concurrence et de l'offre.</p></div>`;
  }
  const sec = (id, title, body, open) => `<details class="sec" id="${id}"${open ? ' open' : ''}><summary><h2>${title}</h2></summary><div class="secb">${body}</div></details>`;

  function nbr(a) { let list = rows(); if (!list.some(x => x.id === a.id)) list = D.slice().sort(sortScore); const i = list.findIndex(x => x.id === a.id); return { list, i, prev: list[i - 1] || null, next: list[i + 1] || null }; }
  function vFiche(a) {
    const o = a.opportunite || {}, p = a.prestataire_requis || {}, s = S[a.id] || { aide_id: a.id, statut: 'a_etudier', favori: false, note: '' }, y = syn(a), cl = closed(a);
    const dl = /^\d{4}-\d{2}-\d{2}/.test(a.date_limite || '') ? daysTo(a.date_limite.slice(0, 10)) : null;
    const n = avisOf(a.id).length, pl = plan(a), done = stepsDone(a.id);
    return `<div class="fiche"><div class="fm">
    <header class="band"><div class="fnav"><a href="#/business" id="back">← Retour</a>${(n => n.list.length > 1 ? `<nav class="pn" aria-label="Business précédent ou suivant">${n.prev ? `<a class="btn sm" id="prevb" href="#/aide/${esc(n.prev.id)}" title="${esc(n.prev.nom)}">‹ Précédent</a>` : '<span class="btn sm" aria-disabled="true">‹ Précédent</span>'}<span class="pos">${n.i + 1} / ${n.list.length}</span>${n.next ? `<a class="btn sm" id="nextb" href="#/aide/${esc(n.next.id)}" title="${esc(n.next.nom)}">Suivant ›</a>` : '<span class="btn sm" aria-disabled="true">Suivant ›</span>'}</nav>` : '')(nbr(a))}</div>
    <p class="tag" style="margin-top:12px">${cl ? '' : 'N° ' + esc(y.rang) + ' · '}${esc(TH[a.thematique] || a.thematique)} · <span class="st ${stc(a.statut)}">${esc(a.statut)}</span>${dl != null && dl >= 0 ? ` · Date limite dans ${dl} j` : ''}</p>
    <h1>${syn(a).etoile_or ? `<span class="or" title="Étoile d'or : formation ou accompagnement payé à 100 % par l'aide. ${esc(syn(a).etoile_or)}">★</span> ` : ''}${esc(a.nom)}</h1>${y.etoile_or ? `<p class="orl"><span class="or">★</span> Étoile d'or : ${esc(y.etoile_or)}${y.etoile_qui ? ' ' + esc(y.etoile_qui) : ''}</p>` : ''}<p class="big">${esc(y.accroche || '')}</p>
    <div class="fhead">${ring(cl ? 0 : y.score_global, true)}${stats(a, true)}</div>
    ${sec('s-id', 'Carte d\'identité du business', vIdent(a), true)}
    <div class="bdgs">${badges(a)}</div>
    <div class="row-btn" style="margin-top:16px">${cl ? '' : `<a class="btn pri big" id="claude" href="${esc(claudeUrl(a))}" target="_blank" rel="noopener">Lancer le projet avec Claude</a><button type="button" class="btn big" id="cprompt">Copier le prompt</button>`}<button type="button" class="btn big" id="follow" aria-pressed="${!!s.favori}">${s.favori ? '★ Suivie' : '☆ Suivre cette aide'}</button></div>
    ${cl ? '' : '<p class="note claude-n">« Lancer le projet avec Claude » ouvre Claude (un assistant IA, compte gratuit) avec tout le plan de cette aide déjà écrit : il te guide étape par étape et rédige avec toi les messages. Tu peux aussi copier le texte et le coller dans l\'assistant de ton choix.</p>'}
    ${(c => c ? `<div class="closban"><p><b>Projet clos</b> par ${esc(c.nom || 'un membre')}${c.updated_at ? ' le ' + esc(fr(String(c.updated_at).slice(0, 10))) : ''}${c.commentaire ? ' : « ' + esc(c.commentaire) + ' »' : ''}</p><button type="button" class="btn" id="reopen">Rouvrir le projet</button></div>` : `<div class="closzone"><button type="button" class="btn ghost" id="closbtn">Déjà essayé ? Clore ce projet</button><div id="closf" hidden><label class="f" for="closc">Qu'avez-vous essayé, et pourquoi on arrête ? (facultatif)<textarea id="closc" maxlength="1000" placeholder="Ex. 20 entreprises appelées, aucune intéressée"></textarea></label><div class="row-btn"><button type="button" class="btn pri" id="closok">Clore le projet</button><button type="button" class="btn" id="closno">Annuler</button></div></div></div>`)(closR(a.id))}
    </header>
    ${y.en_clair ? `<section class="band" style="padding-top:0">${sec('s-clair', 'En clair : l\'aide et l\'argent', `<div class="clair"><p>${esc(y.en_clair)}</p>${y.glossaire?.length ? `<h3>Les mots à connaître</h3><dl class="glo">${y.glossaire.map(g => `<div><dt>${esc(g.mot)}</dt><dd>${esc(g.sens)}</dd></div>`).join('')}</dl>` : ''}</div>
      ${y.prix_propose || y.gain_client || y.invest_texte ? `<div class="money-box">${y.prix_propose ? `<div><span>Prix à proposer</span><b>${esc(y.prix_propose)}</b></div>` : ''}${y.gain_client ? `<div><span>Ce que tu gagnes</span><b>${esc(y.gain_client)}</b></div>` : ''}${dfN(y) ? `<div class="dfb d${dfN(y)}"><span>Difficulté pour un débutant</span><b>${DF[dfN(y)]}</b><small>${esc(y.difficulte_texte || '')}</small></div>` : ''}${y.invest_texte ? `<div class="inv"><span>Mise de départ</span><b>${esc(y.invest_texte)}</b>${y.invest_revente_texte ? `<small>${esc(y.invest_revente_texte)}</small>` : ''}</div>` : ''}</div>` : ''}`)}</section>` : ''}
    <section class="band" style="padding-top:0">${(() => { const pas = `<p class="note">Clique sur le numéro d'une étape quand tu l'as faite. ${done.length}/${pl.length} fait${done.length > 1 ? 'es' : 'e'}.</p>
      <ol class="plan" id="plan">${pl.map((x, i) => `<li class="${done.includes(i) ? 'done' : ''}" style="--i:${i}"><label class="ck"><input type="checkbox" data-i="${i}" aria-label="Étape ${i + 1} faite" ${done.includes(i) ? 'checked' : ''}><span class="num">${i + 1}</span></label>
        <div><b>${esc(x.t)}</b><p>${esc(x.d || '')}</p>${x.sub?.length ? `<ul>${x.sub.map(z => `<li>${esc(z)}</li>`).join('')}</ul>` : ''}${x.liste ? vListe(x.liste) : ''}${x.copy || x.copy2 ? `<div class="row-btn">${x.copy ? `<button type="button" class="btn sm cp" data-c="${i}">${esc(x.cl || 'Copier')}</button>` : ''}${x.copy2 ? `<button type="button" class="btn sm cp" data-c="${i}" data-k="2">${esc(x.cl2 || 'Copier')}</button>` : ''}</div>` : ''}</div></li>`).join('')}</ol>
      ${y.attention ? `<p class="warn">${esc(y.attention)}</p>` : ''}`;
      return pplan(a).length ? sec('s-plan', 'Plan d\'action précis', vPlanP(a) + `<details class="acc2" id="s-pas"><summary>Le pas-à-pas expliqué : messages prêts à copier, liste d'entreprises</summary><div class="dl1">${pas}</div></details>`, true)
        : sec('s-plan', 'Plan d\'action, étape par étape', pas, true); })()}
      ${mk(a) ? sec('s-mkt', 'Analyse de marché', vMarche(a)) : ''}
      ${reu(a) ? sec('s-reu', `Taux de réussite : ${reu(a).t}\u00a0%`, vReu(a)) : ''}
    </section>
    <section class="band" style="padding-top:0"><h2>Pour aller plus loin</h2>
      ${y.objections?.length ? `<details class="acc" open><summary>Objections des clients et quoi répondre</summary><dl class="objs">${y.objections.map(o => `<div><dt>${esc(o.o)}</dt><dd>${esc(o.r)}</dd></div>`).join('')}</dl></details>` : ''}
      ${y.modeles?.length ? `<details class="acc"><summary>Les ${y.modeles.length} façons de gagner de l'argent</summary><div class="dl1"><div class="mods">${y.modeles.map(m => `<div class="mod"><span class="mt ${esc(m.type)}">${esc(MT[m.type] || m.type)}</span><b>${esc(m.titre)}</b><p>${esc(m.comment)}</p><em>${esc(m.gain || '')}</em></div>`).join('')}</div>${y.automatisation_comment ? `<p class="note"><b>Ce qui s'automatise :</b> ${esc(y.automatisation_comment)}</p>` : ''}</div></details>` : ''}
      ${y.conditions3 ? `<details class="acc" open><summary>Les conditions : pour toi, pour l'entreprise, pour toucher l'aide</summary><div class="c3"><p><b>Pour toi :</b> ${esc(y.conditions3.toi)}</p><p><b>Pour l'entreprise :</b> ${esc(y.conditions3.entreprise)}</p><p><b>Pour toucher l'aide :</b> ${esc(y.conditions3.aide)}</p>${a.cout_entreprise?.avance ? `<p class="avn">${esc(a.cout_entreprise.avance)}</p>` : ''}</div></details>` : ''}
      <details class="acc"><summary>Comment fonctionne l'aide</summary><div class="dl">
        <section><h4>Montant</h4><p>${esc(a.montant_resume)}</p>${ce(a) ? `<h4>Ce que paie l'entreprise</h4><p>${ceB(a)} ${esc(a.cout_entreprise.detail || '')}</p>${a.cout_entreprise.avance ? `<p class="avn">${esc(a.cout_entreprise.avance)}</p>` : ''}` : ''}<h4>Qui peut en bénéficier</h4><p>${esc(a.beneficiaires)}</p><h4>Territoire</h4><p>${esc(a.territoire)}</p></section>
        <section><h4>Ce qui est financé</h4>${ul(a.depenses_eligibles)}${a.paliers?.length ? '<h4>Paliers</h4>' + ul(a.paliers) : ''}</section>
        <section><h4>Conditions à remplir</h4>${ul(a.conditions_cles)}</section>
        <section><h4>Qui doit réaliser la prestation</h4><p>${p.oui ? esc(p.type) : 'Pas de prestataire obligatoire'}</p><h4>Démarche</h4><p>${esc(a.demarche)}</p>${a.date_limite ? `<h4>Échéance</h4><p>${esc(a.date_limite)}</p>` : ''}</section>
      </div></details>
      ${a.nouveaute ? `<details class="acc"><summary>Ce qui a changé récemment</summary><div class="dl1"><p>${esc(a.nouveaute)}</p></div></details>` : ''}
      <details class="acc"><summary>Analyse détaillée</summary><div class="dl">
        <section><h4>Ton rôle</h4><p>${esc(a.role_reda || '—')}</p><h4>Pourquoi cette note</h4><p>${esc(o.pourquoi)}</p></section>
        <section><h4>Services à vendre</h4>${ul(o.services_a_vendre)}<h4>Modèle de revenu</h4><p>${esc(o.modele_revenu)}</p></section>
        <section><h4>Entreprises à prospecter</h4>${ul(o.cibles_a_prospecter)}<h4>Partenaires à trouver</h4>${ul(o.partenaires_a_trouver)}</section>
        <section><h4>Barrière d'entrée</h4><p>${esc(a.barriere_entree || '—')}</p><h4>Concurrence</h4><p>${esc(a.concurrence || '—')}</p><h4>Risque d'arrêt</h4><p>${esc(a.risque_arret || '—')}</p></section>
      </div></details>
      <details class="acc"><summary>Lignes rouges et sources officielles</summary><div class="dl">
        <section><h4>Lignes rouges</h4>${ul(a.risques_lignes_rouges)}</section>
        <section><h4>Sources</h4><ul>${(a.sources || []).map(s => `<li>${link(s)}</li>`).join('')}</ul><p class="note">Confiance : ${esc(a.confiance)} · vérifiée le ${esc(fr(a.verifie_le))}</p>${a.historique?.length ? '<h4>Historique</h4>' + ul(a.historique.map(h => fr(h.date) + ' : ' + clean(h.modif))) : ''}</section>
      </div></details>
    </section></div>
    <div class="fs">${vAvis(a)}
    <div class="panel"><h3>Mon suivi</h3><p class="note">Le suivi est commun à l'équipe.</p>
      <div class="seg sm" id="seg">${ST.map(([k, l]) => `<button type="button" data-s="${k}" aria-pressed="${s.statut === k && !!S[a.id]}">${l}</button>`).join('')}</div>
      <label class="chk"><input id="favori" type="checkbox" ${s.favori ? 'checked' : ''}> Suivre (rappels de date limite)</label>
      <label class="f" for="note">Mes notes<textarea id="note">${esc(s.note)}</textarea></label>
      <span class="note" id="saved">${Sync.mode === 'cloud' && !Sync.user ? 'Connecte-toi pour synchroniser ton suivi.' : ''}</span>
    </div></div></div>
    <button type="button" class="fab hide" id="fab">Avis et suivi${n ? ' (' + n + ')' : ''}</button>`;
  }
  async function copyText(t, okMsg) {
    try { await navigator.clipboard.writeText(t); toast(okMsg || 'Copié'); }
    catch (_) { const ta = document.createElement('textarea'); ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); toast(okMsg || 'Copié'); } catch (e) { toast('Copie impossible'); } ta.remove(); }
  }
  function bindFiche(a) {
    document.onkeydown = e => { if (!location.hash.startsWith('#/aide/') || /input|textarea|select/i.test(e.target.tagName) || e.altKey || e.ctrlKey || e.metaKey) return; if (e.key === 'ArrowRight' && $('nextb')) location.hash = $('nextb').getAttribute('href'); if (e.key === 'ArrowLeft' && $('prevb')) location.hash = $('prevb').getAttribute('href'); };
    const rr = () => { const y = scrollY; route(); scrollTo(0, y); };
    if ($('closbtn')) { $('closbtn').onclick = () => { $('closf').hidden = false; $('closbtn').hidden = true; $('closc').focus(); }; $('closno').onclick = () => { $('closf').hidden = true; $('closbtn').hidden = false; }; $('closok').onclick = async () => { await setClos(a.id, true, $('closc').value.trim().slice(0, 1000)); rr(); }; }
    $('back').onclick = e => { if (NAV > 0) { e.preventDefault(); history.back(); } };
    if ($('reopen')) $('reopen').onclick = async () => { await setClos(a.id, false); rr(); };
    const cur = () => S[a.id] || { aide_id: a.id, statut: 'a_etudier', favori: false, note: '' };
    const save = async patch => {
      const r = Object.assign({}, cur(), patch, { aide_id: a.id }); S[a.id] = r;
      const ok = await Sync.saveSuivi(r);
      $('saved') && ($('saved').textContent = ok ? 'Enregistré' : 'Enregistré sur cet appareil, synchronisation en attente');
    };
    $('seg').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; $('seg').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); save({ statut: b.dataset.s }); });
    const fol = v => { $('favori').checked = v; $('follow').setAttribute('aria-pressed', v); $('follow').textContent = v ? '★ Suivie' : '☆ Suivre cette aide'; };
    $('favori').addEventListener('change', () => { fol($('favori').checked); save({ favori: $('favori').checked }); });
    $('follow').onclick = () => { const v = !cur().favori; fol(v); save({ favori: v }); toast(v ? 'Aide ajoutée à Mon suivi' : 'Aide retirée de Mon suivi'); };
    $('note').addEventListener('input', () => save({ note: $('note').value }));
    // Sigles : sur mobile l'infobulle ne s'affiche pas, on montre l'explication au toucher (ou Entrée).
    const gl = e => { const g = e.target.closest && e.target.closest('abbr.gls'); if (g && (e.type === 'click' || e.key === 'Enter')) toast(g.textContent + ' : ' + g.title); };
    document.querySelector('.fiche')?.addEventListener('click', gl); document.querySelector('.fiche')?.addEventListener('keydown', gl);
    $('fab').onclick = () => $('avis').scrollIntoView({ behavior: 'smooth', block: 'start' });
    if ('IntersectionObserver' in window) { const vis = new Map(), fh = document.querySelector('.fhead'), fs = document.querySelector('.fs'); vis.set(fh, true);
      const io = new IntersectionObserver(es => { es.forEach(e => vis.set(e.target, e.isIntersecting)); $('fab') && $('fab').classList.toggle('hide', [...vis.values()].some(Boolean)); });
      [fh, fs].forEach(x => x && io.observe(x)); } else $('fab').classList.remove('hide');
    const pl = plan(a);
    $('plan').addEventListener('change', e => { const c = e.target.closest('input[data-i]'); if (!c) return; const i = +c.dataset.i; let d = stepsDone(a.id).filter(x => x !== i); if (c.checked) d.push(i); ls.set('steps:' + a.id, d); c.closest('li').classList.toggle('done', c.checked); const nn = $('plan').previousElementSibling; if (nn) nn.textContent = `Clique sur le numéro d'une étape quand tu l'as faite. ${d.length}/${pl.length} fait${d.length > 1 ? 'es' : 'e'}.`; if (c.checked && d.length === pl.length) toast('Plan terminé, bravo !'); });
    $('plan').addEventListener('click', e => { const b = e.target.closest('.cp'); if (b) copyText(b.dataset.k ? pl[+b.dataset.c].copy2 : pl[+b.dataset.c].copy, 'Copié : colle-le où tu veux'); });
    if ($('cprompt')) $('cprompt').onclick = () => copyText(prompt(a), 'Prompt copié : colle-le dans Claude');
    bindAvis(a);
  }

  function vSuivi() {
    const items = Object.values(S).filter(r => byId(r.aide_id) && !closR(r.aide_id) && (r.favori || r.statut !== 'a_etudier' || r.note)), CL = D.filter(a => closR(a.id));
    if (Sync.mode === 'cloud' && !Sync.user) return vLogin('Connecte-toi pour voir ton suivi.');
    return `<section class="band"><div class="wrap"><h1>Mon suivi</h1><p class="lede">Les aides sur lesquelles tu travailles, par étape. Change l'étape depuis la fiche de chaque aide.</p><p class="note shared">${Sync.mode === 'cloud' ? 'Le suivi est commun à l\'équipe : Reda, Nasrat et Samy voient et modifient les mêmes projets.' : 'Le suivi est commun à l\'équipe sur cet appareil.'}</p>
    ${items.length ? '' : '<p class="empty">Rien pour l\'instant. Dans <a href="#/business/cartes">Aides de l\'État</a>, clique sur ♥ ; ou ouvre une aide et clique sur « Suivre cette aide ».</p>'}
    ${items.length ? `<div class="board">${ST.map(([k, l]) => { const its = items.filter(r => r.statut === k); return `<div class="col"><h3>${l}<span class="sub">${its.length}</span></h3>${its.map(r => { const a = byId(r.aide_id); return `<a class="mini" href="#/aide/${esc(a.id)}">${r.favori ? '<span class="star">★</span> ' : ''}<b>${esc(a.nom)}</b><div class="sub">${/^\d{4}-\d{2}-\d{2}/.test(a.date_limite || '') ? 'Date limite : ' + esc(fr(a.date_limite.slice(0, 10))) + ' · ' : ''}${stepsDone(a.id).length}/${plan(a).length} étapes faites${r.note ? ' · ' + esc(r.note.slice(0, 80)) : ''}</div></a>`; }).join('') || '<span class="empty">Aucune</span>'}</div>`; }).join('')}</div>${ST.some(([k]) => !items.some(r => r.statut === k)) ? '<p class="note mob-only">Les étapes sans aide sont masquées.</p>' : ''}` : ''}
    <h2 style="margin-top:28px">Projets clos <span class="sub">${CL.length}</span></h2>${CL.length ? `<p class="note">Les projets déjà essayés par l'équipe. Ils restent visibles en grisé dans Business et sur l'Accueil. Ouvre-en un pour le rouvrir.</p>
    <div class="dead" id="clos-list">${CL.map(a => { const c = closR(a.id); return `<a href="#/aide/${esc(a.id)}"><b>${esc(fr(String(c.updated_at || '').slice(0, 10)) || '')}</b><span><b style="color:inherit;min-width:0">${esc(a.nom)}</b><br><span class="sub">Clos par ${esc(c.nom || 'un membre')}${c.commentaire ? ' : ' + esc(c.commentaire.slice(0, 120)) : ''}</span></span></a>`; }).join('')}</div>` : '<p class="note">Aucun projet clos pour l\'instant. Un projet déjà essayé se clôt depuis sa fiche (« Déjà essayé ? Clore ce projet »).</p>'}</div></section>`;
  }

  const clean = m => { const t = String(m || '').trim(); if (/^ajout\s*\(tour d'amélioration n°\s*\d+\)$/i.test(t)) return 'Nouvelle aide ajoutée';
    const c = t.replace(/\(?tour d'amélioration n°\s*\d+\)?/gi, '').replace(/\s*\((?:lacune signalée par )?critique[^)]*\)/gi, '').replace(/ajout accessibilité Reda et champs business/gi, '').replace(/\(?fusion de [a-z0-9-]+\)?(\s*\([^)]*\))?/gi, 'regroupement avec une fiche proche')
      .replace(/\bnouveaute\b/gi, 'nouveauté').split(';').map(x => x.replace(/\s{2,}/g, ' ').trim()).filter((x, i, arr) => x && arr.findIndex(y => y.toLowerCase() === x.toLowerCase()) === i).join(' ; ');
    return c ? c.charAt(0).toUpperCase() + c.slice(1) : 'Fiche mise à jour'; };
  // Résumé en mots simples d'une ou plusieurs modifications techniques.
  const isNew = m => /^ajout\s*(\(tour d'amélioration[^)]*\))?\s*$/i.test(String(m || '').trim()) || /^nouvelle aide/i.test(String(m || '').trim());
  const simple = hs => {
    const out = [], add = x => { if (!out.includes(x)) out.push(x); };
    hs.forEach(h => {
      if (h.modif_simple) return add(h.modif_simple);
      const t = String(h.modif || '');
      if (isNew(t)) return add('Nouvelle aide ajoutée');
      if (/statut\s*→\s*fermée|clôtur|expire|fermée/i.test(t)) add('L\'aide ferme ou a fermé');
      else if (/date|échéance|calendrier|délai|20\d\d/i.test(t)) add('Dates mises à jour');
      if (/montant|taux|plafond|€|\d\s*%|prime|palier/i.test(t)) add('Montants ou plafonds précisés');
      if (/condition|éligib|bénéficiaire|exclusion|minimis/i.test(t)) add('Conditions précisées');
      if (/fusion|regroupement/i.test(t)) add('Regroupée avec une fiche proche');
      if (/source/i.test(t)) add('Sources officielles vérifiées');
      if (/score|note\b|\d\s*→\s*\d/i.test(t)) add('Note de l\'idée revue');
      if (/accessibilité|reformul|simplifi|champs business|contresens|corrig/i.test(t)) add('Explications revues et simplifiées');
    });
    return out.length ? out.slice(0, 3).join(' · ') : 'Fiche mise à jour';
  };
  // Une ligne par aide et par jour, la plus récente en haut.
  function events() {
    const G = new Map();
    D.forEach(a => (a.historique || []).forEach(h => { const k = (h.date || '') + '|' + a.id; if (!G.has(k)) G.set(k, { d: h.date || '', a, hs: [] }); G.get(k).hs.push(h); }));
    return [...G.values()].sort((x, y) => y.d.localeCompare(x.d) || (syn(y.a).score_global || 0) - (syn(x.a).score_global || 0));
  }
  function vNouv() {
    const ev = events();
    let last = '';
    return `<section class="band"><div class="wrap"><h1>Nouveautés</h1><p class="lede">Ce qui a changé dans les aides (nouvelles aides, montants, dates), le plus récent en haut. Une ligne par aide et par jour. Clique sur le nom pour ouvrir l'aide.</p>
    <div class="dead nv">${ev.slice(0, 120).map(e => { const day = e.d !== last ? `<h2 class="nvd">${esc(fr(e.d) || 'Sans date')}</h2>` : ''; last = e.d;
      return `${day}<div class="nrow"><a href="#/aide/${esc(e.a.id)}">${esc(e.a.nom)}</a><p class="nvs">${esc(simple(e.hs))}</p>${syn(e.a).accroche ? `<p class="sub">${esc(syn(e.a).accroche)}</p>` : ''}<details><summary>Détail technique</summary><ul>${e.hs.map(h => `<li>${esc(clean(h.modif))}</li>`).join('')}</ul></details></div>`; }).join('') || '<p class="pad empty">Aucune nouveauté.</p>'}</div></div></section>`;
  }

  function vAlertes() {
    if (Sync.mode === 'cloud' && !Sync.user) return vLogin('Connecte-toi pour régler tes alertes.');
    const p = P || Sync.DEF_PREFS;
    return `<section class="band"><div class="wrap"><h1>Alertes</h1><p class="lede">Chaque matin, le site vérifie les aides publiques. Tu reçois une notification quand une nouvelle aide ou un changement correspond à tes critères, et quand la date limite d'une aide que tu suis approche. Toute l'équipe reçoit aussi chaque nouvelle aide dans le groupe Telegram.</p>
    <div class="track"><h3>Notifications sur cet appareil</h3><p id="pst" class="note">Vérification…</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="pri" id="pon" type="button">Activer les notifications</button><button id="poff" type="button">Désactiver</button><button id="ptest" type="button">Tester</button></div>
      <p class="note">Sur iPhone : ouvre l'appli dans Safari, Partager, « Sur l'écran d'accueil », puis ouvre-la depuis l'écran d'accueil pour activer les notifications.</p></div>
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
      P = { nom: (P && P.nom) || '', notify: $('pn').checked, min_score: +$('pa').value, deadlines: $('pd').checked, themes: [...document.querySelectorAll('.pth:checked')].map(x => x.value) };
      const ok = await Sync.savePrefs(P); $('pmsg').textContent = ok ? 'Enregistré' : 'Échec de l\'enregistrement, réessaie.';
    };
  }

  function vGuide() {
    if (PB === null) { fetch('data/playbooks.md').then(r => r.ok ? r.text() : '').then(t => { PB = t; if (location.hash === '#/guide') route(); }).catch(() => { PB = ''; route(); }); return '<p class="pad">Chargement du guide…</p>'; }
    const md = t => marked.parse(t.replace(/<[^>]*>/g, '')).replace(/<a\s+href="([^"]*)"/gi, (m0, u) => /^https:/i.test(u) ? `<a href="${u}" target="_blank" rel="noopener"` : /^#/.test(u) ? m0 : '<a');
    let html = '<p>Le guide n\'a pas pu être chargé.</p>';
    if (PB && window.marked) {
      const parts = PB.replace(/\b(le|Le|du|au)\s+business n°\s*(\d)/g, (m, a, n) => ({ le: 'la', Le: 'La', du: 'de la', au: 'à la' })[a] + ' méthode ' + n)
        .replace(/\b(aux|des|les)\s+business n°\s*(\d)/gi, '$1 méthodes $2')
        .replace(/méthodes (\d) et n°\s*(\d)/g, 'méthodes $1 et $2')
        .replace(/business n°\s*(\d) et n°\s*(\d)/gi, 'méthodes $1 et $2')
        .replace(/business n°\s*(\d)/gi, (m, n) => 'Méthode ' + n).split(/^## /m).slice(1);
      html = `<p class="note">Ces fiches sont détaillées : ouvre seulement celle de l'idée que tu veux lancer.</p>` + parts.map((p, i) => { const nl = p.indexOf('\n'), t = (nl < 0 ? p : p.slice(0, nl)).trim(), body = nl < 0 ? '' : p.slice(nl + 1).replace(/^\s*---\s*$/gm, '');
        const sum = /^0\./.test(t) ? 'Les règles à connaître avant de commencer (statut, assurance, interdits)' : t.replace(/[*_`]/g, '');
        return `<details class="acc"><summary><h2>${esc(sum)}</h2></summary><div class="dl1 md0">${md(body)}</div></details>`; }).join('');
    }
    return `<section class="band"><div class="wrap"><h1>Comment ça marche</h1><p class="lede">Ce site te propose des idées de petits business qui marchent grâce aux aides de l'État. Voici comment lire une carte, puis les méthodes pour démarrer.</p>
    <div class="md lire"><h2>Lire une carte</h2>
    <h3>Les 4 cases de chaque idée</h3><p><b>Le montant vert</b> : ce que tu touches par dossier ou par client, et une estimation par mois (par exemple « si 8 dossiers par mois »). <b>La durée</b> : ton temps de travail pour un client. <b>La difficulté pour un débutant</b> : de « Très facile » à « Très difficile », avec une petite jauge à 5 traits. <b>Automatisable /10</b> : la part que des outils (e-mails programmés, modèles) peuvent faire à ta place. Sur les cartes à glisser, il n'y a que 3 cases (gain, temps, difficulté) : la note d'automatisation est le premier badge, juste en dessous.</p>
    <h3>Le score sur 100</h3><p>Plus il est haut, plus l'idée est intéressante pour nous. Il mélange : 30 % le gain possible, 20 % ce qu'on peut automatiser, 15 % le fait de ne pas avoir besoin d'un diplôme ou d'un agrément (« habilitation »), 15 % la facilité pour un débutant, 10 % la facilité à trouver et convaincre des clients (marché accessible), 10 % une petite mise de départ.</p>
    <h3>Les badges</h3><dl class="glo">
      <div><dt>Automatisable n/10</dt><dd>Sur les cartes à glisser seulement : la même note que la 4e case ailleurs (la part du travail que des outils peuvent faire à ta place).</dd></div>
      <div><dt>Matériel / produit</dt><dd>Le client achète un équipement. Si c'est un business de lien, c'est le partenaire qui le vend : tu n'achètes rien (badge « Matériel vendu par un partenaire »).</dd></div>
      <div><dt>Service / formation / en ligne</dt><dd>Tu vends ton temps ou un service, sans stock.</dd></div>
      <div><dt>Business de lien</dt><dd>Tu mets en relation une entreprise et un prestataire, et tu touches une commission.</dd></div>
      <div><dt>Mise de départ</dt><dd>L'argent à sortir avant de gagner quelque chose.</dd></div>
      <div><dt>Sans habilitation</dt><dd>Pas besoin de diplôme ou d'agrément officiel pour le faire.</dd></div>
      <div><dt>Habilitation légère</dt><dd>Une petite formation ou une déclaration suffit.</dd></div>
      <div><dt>Partenaire habilité requis</dt><dd>Un organisme agréé doit faire la prestation ; toi, tu apportes le client.</dd></div>
      <div><dt>Clos : déjà essayé</dt><dd>L'équipe a testé et arrêté ; la carte reste grisée.</dd></div>
      <div><dt>Messages prêts à copier</dt><dd>Les e-mails et le script d'appel sont déjà écrits dans le plan.</dd></div>
    </dl>
    <h3>La carte d'identité du business</h3><p>En haut de chaque fiche, 8 cases : le <b>type</b> (service, matériel, revente, formation, en ligne ou mise en relation), la <b>mise de départ</b> (obligatoire ou optionnelle), le <b>temps pour démarrer</b>, les <b>compétences</b>, les <b>agréments ou certificats</b> (en vert s'il n'y en a aucun pour toi), le <b>taux de réussite</b> estimé, l'<b>âge de l'aide</b> (une aide « jeune », de 3 à 18 mois, est le créneau idéal) et la <b>concurrence</b> sur 5. Touche une case pour lire l'explication. Le taux de réussite est une estimation, pas une garantie.</p>
    <h3>Les pastilles R, N, S</h3><p>C'est l'avis de Reda, Nasrat et Samy. Vert = validé, bleu = intéressé, jaune = à creuser, gris plein = pas intéressé, gris vide = pas encore d'avis. Quand tu glisses une carte, ton choix devient ton avis (Intéressé ou Pas intéressé).</p>
    <h3>Qui es-tu ?</h3><p>C'est l'étape 1, quand tu ouvres Business pour la première fois. Le compte peut être partagé : chaque appareil retient donc qui l'utilise (Reda, Nasrat ou Samy). Ton avis porte ton prénom, même sur un compte commun. Change-le avec « Je suis », en haut de la page Business ou dans le panneau Avis d'une fiche. Le suivi, lui, est commun à l'équipe.</p>
    <h3>Clore un projet</h3><p>Si l'équipe a déjà essayé une idée et qu'on arrête, ouvre-la et clique sur « Déjà essayé ? Clore ce projet ». Elle reste visible mais grisée, et tu peux la rouvrir depuis Mon suivi. Pour ne plus la voir du tout, ouvre « Filtres » dans Business et coche « Masquer les projets clos ».</p></div>
    <h2 class="gh">Les méthodes pour démarrer</h2><div class="guide">${html}</div></div></section>`;
  }

  // Page Formations CPF (Reda, 25/12) : classées simple, rapide, automatisable ; données dans data/cpf.json
  let CPF = null;
  async function loadCPF() { try { CPF = await fetch('data/cpf.json', { cache: 'no-cache' }).then(r => r.json()); } catch (e) { CPF = []; } if (location.hash.startsWith('#/cpf')) route(); }
  function vCPF() {
    const head = `<section class="band"><div class="wrap narrow"><h1>Formations CPF à donner</h1><p class="sub">Classées de la plus simple à la plus compliquée, puis la plus rapide et la plus automatisable. <i>Les gains, les notes sur 5 et les durées sont des estimations. Le CPF paie au plus 1 500 € (1 600 € pour un bilan de compétences). Aucune n'est prête à vendre : il faut Qualiopi (pas encore obtenu) et l'accord du propriétaire de la certification.</i></p>`;
    if (!CPF) return head + '<p>Chargement…</p></div></section>';
    const L = CPF.slice().sort((a, b) => (b.simplicite - a.simplicite) || (b.rapidite - a.rapidite) || (b.automatisation - a.automatisation));
    const n5 = (l, v) => `<span class="n5">${l} <b>${+v || 0}/5</b></span>`;
    return head + `<div class="cpfl">${L.map((f, i) => `<article class="cpf"><h3><span class="rk">${i + 1}</span> ${esc(f.titre)}</h3>
      <p class="cg">💰 ${esc(f.gain_texte)}${f.gain_est_une_estimation ? ' <span class="sub">(estimation)</span>' : ''}</p>
      <p class="cn">${n5('Simple', f.simplicite)}${n5('Rapide', f.rapidite)}${n5('Automatisable', f.automatisation)}<span class="n5">${esc(String(f.duree_heures))} h</span><span class="n5">Prix ${esc(String(f.prix_moyen))} €</span></p>
      <p>${esc(f.en_clair)}</p>
      <details class="acc"><summary>Certification, obstacles et demande</summary><div class="dl1">
        <p><b>Certification :</b> ${esc(f.certification)}</p>${f.prix_note ? `<p><b>Prix :</b> ${esc(f.prix_note)}</p>` : ''}
        <p><b>Ce qui bloque :</b></p><ul>${(f.obstacles || []).map(o => `<li>${esc(o)}</li>`).join('')}</ul>
        <p><b>Demande :</b> ${esc(f.demande)}</p>
        ${f.sources?.length ? `<p class="sub">Sources : ${f.sources.filter(x => /^https:\/\//.test(x.url)).map(x => `<a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.titre)}</a>`).join(' · ')}${f.verifie_le ? ' · vérifié le ' + esc(fr(f.verifie_le)) : ''}</p>` : ''}
      </div></details></article>`).join('')}</div></div></section>`;
  }

  function vPlus() {
    const dk = document.documentElement.dataset.theme === 'dark';
    return `<section class="band"><div class="wrap narrow"><h1>Plus</h1><div class="plus">
      <a href="#/cpf"><b>Formations CPF</b><span>Les formations à donner, les plus simples d'abord</span></a>
      <a href="#/nouveautes"><b>Nouveautés</b><span>Ce qui a changé dans les aides</span></a>
      <a href="#/alertes"><b>Alertes</b><span>Notifications sur ton téléphone</span></a>
      <a href="#/guide"><b>Comment ça marche</b><span>Lire une carte, le score, les badges</span></a>
      <button type="button" id="thm2">${dk ? 'Passer en thème clair' : 'Passer en thème sombre'}</button>${Sync.user ? `<button type="button" class="out">Se déconnecter<span class="sub">${esc(Sync.user.email)}</span></button>` : ''}</div></div></section>`;
  }
  // ---------- Connexion : écran plein écran, avant tout le reste (mode cloud uniquement) ----------
  const gated = () => Sync.mode === 'cloud' && (auth.state === 'set-password' || !Sync.user);
  const gateBox = (title, sub, form) => `<section class="gatew"><div class="gbox"><div class="glogo"><img src="icons/icon-192.png" alt="" width="56" height="56"><p>Business <b>Aides de l'État</b></p></div><h1>${title}</h1><p class="gsub">${sub}</p>${form}</div><p class="gfoot">Accès réservé à l'équipe, sur invitation.</p></section>`;
  function vLogin(msg, err) {
    if (Sync.mode !== 'cloud') return `<section class="band"><div class="wrap"><h1>Comptes pas encore activés</h1><p class="lede">L'application fonctionne pour l'instant sur cet appareil uniquement. Les comptes arrivent dès que la base Supabase est branchée.</p></div></section>`;
    return gateBox('Connexion', esc(msg || 'Connecte-toi pour accéder à l\'appli.'), `<form class="login" id="lf" novalidate><label class="f" for="em">E-mail<input id="em" type="email" autocomplete="username" inputmode="email" required></label>
    <label class="f" for="pw">Mot de passe<input id="pw" type="password" autocomplete="current-password" required></label>
    <p class="err" id="lerr" role="alert">${esc(err || '')}</p><p class="okm" id="lok" role="status"></p><button class="pri big" type="submit" id="lgo">Se connecter</button><button type="button" class="lnk" id="forgot">Mot de passe oublié ?</button></form>`);
  }
  function bindLogin() {
    if (!$('lf')) return;
    $('lf').addEventListener('submit', async e => {
      e.preventDefault(); $('lerr').textContent = ''; $('lok').textContent = '';
      if (!$('em').value.trim() || !$('pw').value) { $('lerr').textContent = 'Indique ton e-mail et ton mot de passe.'; return; }
      const b = $('lgo'); b.disabled = true; b.textContent = 'Connexion…';
      try { await Sync.signIn($('em').value, $('pw').value); auth = { state: 'in' }; if (!D.length) { location.reload(); return; } await loadUser(); renderMe(); route(); app.focus({ preventScroll: true }); }
      catch (x) { $('lerr').textContent = /fetch|network/i.test(x.message) ? 'Connexion impossible. Vérifie ton accès à Internet.' : x.message; b.disabled = false; b.textContent = 'Se connecter'; }
    });
    $('forgot').onclick = async () => {
      $('lerr').textContent = ''; $('lok').textContent = '';
      const em = $('em').value.trim(); if (!em) { $('lerr').textContent = 'Indique d\'abord ton e-mail, puis clique à nouveau sur « Mot de passe oublié ? ».'; $('em').focus(); return; }
      try { await Sync.resetPassword(em); $('lok').textContent = 'C\'est envoyé. Ouvre l\'e-mail reçu et clique sur le lien pour choisir un nouveau mot de passe.'; } catch (x) { $('lerr').textContent = x.message; }
    };
  }
  function vSetPw() {
    return gateBox('Choisis ton mot de passe', 'Tu l\'utiliseras pour te connecter sur tous tes appareils.', `<form class="login" id="sf"><label class="f" for="np">Nouveau mot de passe (10 caractères minimum)<input id="np" type="password" autocomplete="new-password" minlength="10" required></label><p class="err" id="serr" role="alert"></p><button class="pri big" type="submit">Enregistrer</button></form>`);
  }
  function bindSetPw() {
    if (!$('sf')) return;
    $('sf').addEventListener('submit', async e => { e.preventDefault(); try { await Sync.setPassword($('np').value); auth = { state: 'in' }; await loadUser(); renderMe(); toast('Mot de passe enregistré'); location.hash = '#/'; route(); } catch (x) { $('serr').textContent = x.message; } });
  }

  // ---------- Routeur ----------
  const SY = new Map(); let lastH = location.hash, NAV = 0;
  window.addEventListener('scroll', () => { SY.set(lastH, scrollY); }, { passive: true });
  function route() {
    { const rb = $('rvbox'); if (rb) rb.querySelector('form').requestSubmit(); }
    if (location.hash.startsWith('#/aide/')) SY.delete(location.hash);
    lastH = location.hash;
    const h = location.hash.replace(/^#\/?/, '');
    const [path, qs] = h.split('?');
    let [v, id] = path.split('/');
    if (qs && v === 'business') { const u = new URLSearchParams(qs); Object.assign(F, { q: '', th: '', st: '', nat: '', dif: '', ct: 'aucun', cat: '', mod: '', na: false, fav: false, val: false, hc: false }); if (Object.hasOwn(CAT, u.get('cat') || '')) F.cat = u.get('cat'); if (MOD[u.get('mod')]) F.mod = u.get('mod'); if (['produit', 'service', 'lien'].includes(u.get('nat'))) F.mod = { produit: 'materiel', service: 'service', lien: 'relation' }[u.get('nat')]; if (isCE(u.get('ct'))) F.ct = u.get('ct'); if (u.get('val')) F.val = true; ls.set('filters', F); }
    if (['aides', 'decouvrir', 'business'].includes(v)) {
      const m = v === 'aides' || id === 'liste' ? 'list' : v === 'decouvrir' || id === 'cartes' ? 'cards' : '';
      if (m) ls.set('bview', m);
      if (v !== 'business' || id || qs) { history.replaceState(null, '', '#/business'); lastH = location.hash; }
      v = 'business';
    }
    const key = ['aide', 'business'].includes(v) ? 'business' : (v || 'home'), tk = ['nouveautes', 'alertes', 'guide', 'cpf'].includes(key) ? 'plus' : key;
    document.querySelectorAll('#nav a,#tabs a').forEach(a => { const on = a.dataset.v === (a.closest('#tabs') ? tk : key); a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    let title = 'Business Aides de l\'État';
    const g = gated(); document.body.classList.toggle('gate', g);
    if (g) { if (auth.state === 'set-password') { app.innerHTML = vSetPw(); bindSetPw(); title = 'Choisis ton mot de passe'; } else { app.innerHTML = vLogin(null, auth.error); bindLogin(); title = 'Connexion'; } }
    else if (v === 'connexion' && Sync.mode === 'cloud') { history.replaceState(null, '', '#/'); lastH = location.hash; app.innerHTML = vHome(); title = 'Accueil · Tableau de bord'; }
    else if (v === 'aide') { const a = byId(decodeURIComponent(id || '')); app.innerHTML = a ? vFiche(a) : vHome(); if (a) { bindFiche(a); title = a.nom; } }
    else if (v === 'business') { app.innerHTML = vBusiness(); bindBusiness(); bindLogin(); title = 'Aides de l\'État'; }
    else if (v === 'suivi') { app.innerHTML = vSuivi(); bindLogin(); title = 'Mon suivi'; }
    else if (v === 'nouveautes') { app.innerHTML = vNouv(); title = 'Nouveautés'; }
    else if (v === 'cpf') { app.innerHTML = vCPF(); title = 'Formations CPF'; if (!CPF) loadCPF(); }
    else if (v === 'alertes') { app.innerHTML = vAlertes(); bindAlertes(); bindLogin(); title = 'Alertes'; }
    else if (v === 'guide') { app.innerHTML = vGuide(); title = 'Comment ça marche'; }
    else if (v === 'plus') { app.innerHTML = vPlus(); $('thm2').onclick = toggleTheme; title = 'Plus'; }
    else if (v === 'connexion') { app.innerHTML = vLogin(null, auth.error); bindLogin(); title = 'Connexion'; }
    else { app.innerHTML = vHome(); title = 'Accueil · Tableau de bord'; }
    document.title = title;
    app.classList.remove('in'); void app.offsetWidth; app.classList.add('in');
    const sd = document.querySelector('.side'), tb = $('tabs'); document.documentElement.style.setProperty('--hh', (sd ? sd.offsetHeight : 0) + 'px'); document.documentElement.style.setProperty('--tb', (tb && tb.offsetHeight ? tb.offsetHeight : 0) + 'px');
    window.scrollTo(0, SY.get(location.hash) || 0);
  }

  async function loadUser() { S = await Sync.loadSuivi(); P = await Sync.loadPrefs(); A = await Sync.loadAvis(); }

  async function start() {
    window.addEventListener('error', e => { (window.__errors = window.__errors || []).push(String(e.message)); });
    if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
    auth = await Sync.init();
    renderMe();
    let dataErr = false;
    try { const r = await fetch('data/aides.json', { cache: 'no-cache' }); D = await r.json(); } catch (e) { dataErr = true; }
    document.body.classList.remove('boot');
    if (dataErr && !gated()) { app.innerHTML = '<p class="pad">La base n\'a pas pu être chargée. Vérifie ta connexion.</p>'; return; }
    if (!gated() && (auth.state === 'in' || auth.state === 'local' || window.__store)) await loadUser();
    window.addEventListener('hashchange', () => { NAV++; route(); app.focus({ preventScroll: true }); });
    document.addEventListener('click', e => { if (e.target.closest('.out')) signOut(); });
    // Filtres des cartes ouverts par-dessus la carte : un clic ailleurs les referme.
    document.addEventListener('click', e => { const f = document.querySelector('.swbar .filt[open]'); if (f && !f.contains(e.target)) { e.preventDefault(); e.stopPropagation(); f.open = false; } }, true);
    document.addEventListener('keydown', e => { const f = document.querySelector('.swbar .filt[open]'); if (f && e.key === 'Escape') { f.open = false; f.querySelector('summary').focus(); } });
    document.addEventListener('change', e => { if (!['quisel', 'quisel2'].includes(e.target.id) || !e.target.value) return; setQui(e.target.value); toast('Tu es ' + e.target.value + ' sur cet appareil.'); const y = scrollY; route(); scrollTo(0, y); const q = $('quisel'); q && q.focus({ preventScroll: true }); });
    document.addEventListener('click', e => { const b = e.target.closest('[data-who]'); if (!b || b.closest('.whodlg')) return; const n = b.dataset.who, was = QUI(); setQui(n); if (n !== was) toast('Bonjour ' + n + ' ! Cet appareil s\'en souviendra.'); const y = scrollY; route(); scrollTo(0, y); const f = document.querySelector(`[data-who="${n}"]`) || app; f.focus({ preventScroll: true }); });
    document.querySelector('.skip')?.addEventListener('click', e => { e.preventDefault(); app.focus(); });
    window.addEventListener('focus', async () => { if (Sync.user) { S = await Sync.loadSuivi(); A = await Sync.loadAvis(); } });
    route();
    window.__ready = true;
  }
  start();
})();
