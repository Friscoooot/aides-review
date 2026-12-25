// Fiche v2 : carte d'identité, plan précis, analyse de marché, taux de réussite, sur les VRAIES données (data/aides.json).
// Deux aides sont modifiées en mémoire seulement : une sans les nouveaux champs (rien ne casse), une avec mise obligatoire
// et texte piégé (échappement). Captures dans SHOTS (par défaut /home/user/tests/shots-fiche2).
import { chromium } from 'playwright-core';
import { readFileSync, mkdirSync } from 'node:fs';
const B = 'http://localhost:8765/';
const SH = process.env.SHOTS || '/home/user/tests/shots-fiche2'; mkdirSync(SH, { recursive: true });
const D = JSON.parse(readFileSync(process.env.DATA || '/home/user/app/data/aides.json', 'utf8'));
const sy = a => a.synthese || {};
const mine = a => (sy(a).habilitations || []).filter(h => h.obligatoire && (h.pour_qui || 'toi') === 'toi');
const live = D.filter(a => a.statut !== 'fermée' && sy(a).reussite && sy(a).plan?.length && sy(a).marche);
// A : aide « jeune », aucun agrément pour toi, revente possible si on en trouve une.
const A = live.find(a => sy(a).marche.phase === 'jeune' && !mine(a).length && sy(a).invest_revente_texte) || live.find(a => sy(a).marche.phase === 'jeune' && !mine(a).length) || live[0];
const Hm = live.find(a => a.id !== A.id && mine(a).length >= 1);
const Pr = live.find(a => sy(a).nature === 'produit' && a.id !== A.id), Sv = live.find(a => sy(a).nature === 'service' && a.id !== A.id);
const best = D.filter(a => a.statut !== 'fermée').reduce((m, a) => (sy(a).reussite?.taux ?? -1) > (sy(m).reussite?.taux ?? -1) ? a : m);
// Copie en mémoire : N sans nouveaux champs, X avec mise obligatoire + texte piégé.
const M = JSON.parse(JSON.stringify(D));
const N = M.find(a => a.statut !== 'fermée' && a.id !== A.id && a.id !== Hm.id && a.id !== best.id && sy(a).score_global > 0);
['categorie', 'categorie_texte', 'invest_obligatoire', 'invest_obligatoire_texte', 'invest_optionnel_texte', 'lancement_texte', 'competences', 'competences_texte', 'habilitations', 'habilitations_texte', 'plan', 'marche', 'reussite'].forEach(k => delete N.synthese[k]);
const X = M.find(a => a.statut !== 'fermée' && ![A.id, Hm.id, N.id, best.id].includes(a.id));
Object.assign(X.synthese, { invest_obligatoire: true, invest_obligatoire_texte: 'Il faut 1 500 € de stock <script>alert(1)</script>', habilitations_texte: '<img src=x onerror=alert(1)>' });
X.synthese.marche.sources = ['javascript:alert(1)', ...(X.synthese.marche.sources || [])];
const DATA = JSON.stringify(M);
const sa = sy(A), ma = sa.marche, ra = sa.reussite;
console.log('Aides testées :', A.id, '|', Hm.id, '|', N.id, '|', X.id);

const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const errs = []; const ok = (c, m) => { console.log((c ? 'OK  ' : 'ÉCHEC ') + m); if (!c) process.exitCode = 1; };
for (const [name, vp, theme] of [['1280', { width: 1280, height: 900 }, 'light'], ['375', { width: 375, height: 812 }, 'dark']]) {
  const ctx = await br.newContext({ viewport: vp, serviceWorkers: 'block' }); const p = await ctx.newPage();
  await p.route('**/config.js', r => r.fulfill({ contentType: 'text/javascript', body: 'window.APP_CONFIG={SUPABASE_URL:"",SUPABASE_KEY:"",VAPID_PUBLIC_KEY:""};' })); await p.addInitScript(()=>{ try{ if(!localStorage.getItem('aides:ct2')){ localStorage.setItem('aides:ct2','true'); localStorage.setItem('aides:filters', JSON.stringify(Object.assign(JSON.parse(localStorage.getItem('aides:filters')||'{}'),{ct:''}))); } }catch(_){} });
  await p.route('**/data/aides.json*', r => r.fulfill({ contentType: 'application/json', body: DATA }));
  await p.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  p.on('pageerror', e => errs.push(name + ': ' + e.message)); p.on('dialog', d => { errs.push(name + ' dialogue inattendu'); d.dismiss(); });
  await p.addInitScript(t => { localStorage.setItem('aides:theme', JSON.stringify(t)); localStorage.setItem('qui', 'Reda'); }, theme);
  const noH = async w => ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), name + ' pas de défilement horizontal ' + w);
  const txt = s => p.locator(s).innerText();

  // --- Fiche complète (vraies données) ---
  await p.goto(B + '#/aide/' + A.id); await p.waitForSelector('#s-id');
  ok(await p.locator('#s-id').evaluate(d => d.open), name + ' carte d\'identité ouverte par défaut');
  ok(await p.locator('#s-id .idt').count() === 8, name + ' 8 tuiles');
  const NT = { service: 'Service', produit: 'Matériel' }[sa.nature];
  ok(await txt('#s-id .idt[data-k="type"] .iv .cat.tt') === NT, name + ' type : titre = ce que le client achète (' + NT + ')');
  if (sa.categorie === 'mise_en_relation') ok((await txt('.idt[data-k="type"] small')).includes('via mise en relation (tu touches une commission ou un prix fixe)') && await p.locator('.idt[data-k="type"] .iv .c-mise_en_relation').count() === 0 && await p.locator('.idt[data-k="type"] small .bdg.catb.c-mise_en_relation').count() === 1, name + ' type : mise en relation en sous-texte + badge, pas en titre');
  if (sa.invest_revente_texte && sa.categorie !== 'revente') ok(await p.locator('.idt[data-k="type"] .bdg.rev').count() === 1, name + ' type : badge Revente');
  ok(/Aucune obligatoire/.test(await txt('.idt[data-k="mise"] .iv')) && (await p.locator('.idt[data-k="mise"] small').count()) === 1, name + ' mise de départ : obligatoire + optionnel');
  { const o = await txt('.idt[data-k="mise"] small'), v = await txt('.idt[data-k="temps"] .iv'); ok(!/[…(]/.test(o) && !/[…(]/.test(v), name + ' mise / temps : valeur courte sans coupure (' + o + ' | ' + v + ')');
    ok(v === sa.lancement_texte.split('(')[0].trim(), name + ' temps : texte avant la parenthèse'); }
  ok((await txt('.idt[data-k="temps"] .iv')).length > 2 && !/—/.test(await txt('.idt[data-k="temps"] .iv')), name + ' temps pour démarrer');
  ok(/Aucune|De base|Métier/.test(await txt('.idt[data-k="comp"] .iv')), name + ' compétences');
  ok(await txt('.idt[data-k="hab"].t-ok .iv') === 'Aucun pour toi', name + ' agréments : aucun pour toi en vert');
  ok((await txt('.idt[data-k="reu"] .iv')).includes(String(ra.taux)) && await p.locator('.idt[data-k="reu"] .gauge').count() === 1, name + ' taux + jauge');
  ok(/Jeune/.test(await txt('.idt[data-k="phase"] .iv')) && await p.locator('.idt[data-k="phase"].t-ok').count() === 1, name + ' phase jeune = créneau idéal');
  ok((await txt('.idt[data-k="conc"] .iv')).includes(ma.concurrence + '/5'), name + ' concurrence ' + ma.concurrence + '/5');
  await p.click('.idt[data-k="hab"] summary');
  ok(await p.locator('.idt[data-k="hab"] .ix').isVisible() && (await txt('.idt[data-k="hab"] .ix')).includes((sa.habilitations_texte || sa.habilitations?.[0]?.nom || '').slice(0, 20)), name + ' tuile dépliée : explication');
  await p.screenshot({ path: `${SH}/${name}-identite.png` });
  // Plan précis
  ok(await p.locator('#s-plan').evaluate(d => d.open), name + ' plan d\'action ouvert par défaut');
  ok(await p.locator('#pplan > li').count() === sa.plan.length, name + ` plan précis : ${sa.plan.length} étapes`);
  ok(await p.locator('#pplan .bdg.aut').count() === sa.plan.filter(x => x.auto).length, name + ' badges Automatisable');
  { const i = sa.plan.findIndex(x => x.outil && x.duree), t = await p.locator('#pplan > li').nth(i).innerText(); ok(t.includes(sa.plan[i].outil.slice(0, 15)) && t.includes(sa.plan[i].duree), name + ' outil et durée'); }
  ok(await p.locator('#s-pas #plan > li').count() >= 3 && !(await p.locator('#s-pas').evaluate(d => d.open)), name + ' pas-à-pas conservé (replié)');
  await p.locator('#s-plan').screenshot({ path: `${SH}/${name}-plan.png` });
  // Analyse de marché
  ok(!(await p.locator('#s-mkt').evaluate(d => d.open)), name + ' analyse de marché repliée par défaut');
  await p.click('#s-mkt > summary'); await p.waitForTimeout(350);
  ok(/Jeune/.test(await txt('#s-mkt .phs li.on')), name + ' frise : phase surlignée');
  ok(await p.locator('#s-mkt .fd.now').count() === 1, name + ' frise : aujourd\'hui');
  ok(await p.locator('#s-mkt .kw li').count() === (ma.mots_cles || []).length && /estimation, à vérifier/.test(await txt('#s-mkt')), name + ' mots-clés + mention estimation');
  { const L = await p.locator('#s-mkt .kw a.kwv').evaluateAll(as => as.map(a => [a.getAttribute('href'), a.rel, a.target, a.textContent]));
    ok(L.length === (ma.mots_cles || []).length && L.every(([h, r, t, x], i) => h === 'https://trends.google.com/trends/explore?geo=FR&q=' + encodeURIComponent(ma.mots_cles[i].mot) && r === 'noopener' && t === '_blank' && x === 'Vérifier'), name + ' mots-clés : liens Vérifier (Google Trends)');
    ok((await txt('#s-mkt')).includes('Volume deviné, pas mesuré : clique sur Vérifier pour voir la tendance réelle sur Google Trends.'), name + ' mots-clés : note Google Trends'); }
  ok(await txt('#s-mkt .rc') === { developpe: 'Développé', stable: 'Stable', mort: 'Mort dans l\'œuf', inconnu: 'Inconnu' }[ma.resultats_concurrents], name + ' résultats des concurrents');
  if (ma.verdict) ok((await txt('#s-mkt .verdict')).includes(ma.verdict.slice(0, 30)), name + ' verdict');
  ok(await p.locator('#s-mkt .dig li').count() === (ma.a_creuser || []).length, name + ' à creuser');
  { const L = await p.locator('#s-mkt .srcs a').evaluateAll(as => as.map(a => [a.getAttribute('href'), a.rel, a.target])); ok(L.length === (ma.sources || []).length && L.every(([h, r, t]) => /^https?:\/\//.test(h) && r === 'noopener' && t === '_blank'), name + ' sources http(s), noopener'); }
  await p.locator('#s-mkt').screenshot({ path: `${SH}/${name}-marche.png` });
  // Taux de réussite
  ok((await txt('#s-reu > summary')).includes(String(ra.taux)) && !(await p.locator('#s-reu').evaluate(d => d.open)), name + ' taux : section repliée avec le %');
  await p.click('#s-reu > summary'); await p.waitForTimeout(350);
  const F = ra.facteurs || [];
  ok(await p.locator('#s-reu .fac li').count() === F.length && await p.locator('#s-reu .fac li.p').count() === F.filter(f => f.effet === '+').length && await p.locator('#s-reu .fac li.m').count() === F.filter(f => f.effet === '-' || f.effet === '−').length, name + ' facteurs + / −');
  ok(/Estimation, pas une garantie/.test(await txt('#s-reu')), name + ' « Estimation, pas une garantie »');
  ok((await txt('#s-reu .fac0')).includes('Point de départ : ' + (ra.base ?? 50)) && (await txt('#s-reu .fact')).includes(ra.taux + '\u00a0%'), name + ' taux : point de départ et total');
  { const P = await p.locator('#s-reu .fac .pts').allInnerTexts(); ok(P.length === F.length && P.every((t, i) => t === (F[i].pts > 0 ? '+' + F[i].pts : F[i].pts < 0 ? '−' + -F[i].pts : '0')), name + ' taux : points par facteur (' + P.join(' ') + ')'); }
  ok(/Calcul automatique à partir d'estimations, limité entre 10 et 85 %\. Ce n'est pas une garantie\./.test(await txt('#s-reu')), name + ' taux : mention calcul automatique');
  await p.locator('#s-reu').screenshot({ path: `${SH}/${name}-reussite.png` });
  // Prompt Lancer avec Claude
  { const q = decodeURIComponent((await p.locator('#claude').getAttribute('href')).split('?q=')[1]);
    ok(/Type de business : /.test(q) && /le client achète/.test(q) && /Agréments \/ certificats/.test(q) && /Plan d'action précis/.test(q) && /Analyse de marché/.test(q) && q.includes(`Taux de réussite estimé : ${ra.taux} %`), name + ' prompt complet'); }
  { const G = await p.locator('#s-plan abbr.gls, #s-mkt abbr.gls').evaluateAll(as => as.map(a => [a.textContent, a.title, !!a.closest('a')]));
    const want = [ma, sa.plan].map(x => JSON.stringify(x)).join(' ');
    if (/\b(PME|TPE|ETI|NAF|OPCO|SIRET|RGE|Qualiopi|SYMOP|Syntec)\b/.test(want)) ok(G.length > 0 && G.every(([t, ti, inA]) => ti.length > 10 && !inA), name + ' glossaire : sigles avec infobulle (' + [...new Set(G.map(g => g[0]))].join(', ') + ')');
    ok(await p.locator('#s-mkt .srcs a abbr, #s-mkt .kw a abbr').count() === 0, name + ' glossaire : liens intacts'); }
  ok(await p.evaluate(() => [...document.querySelectorAll('details.sec>summary')].every(s => { const a = getComputedStyle(s, '::after'); return a.content !== 'none' && parseFloat(a.width) >= 10 && s.getBoundingClientRect().right <= innerWidth; })), name + ' sections : flèche dessinée');
  if (name === '375') { await p.evaluate(() => scrollTo(0, document.documentElement.scrollHeight)); await p.waitForTimeout(400);
    ok(await p.evaluate(() => { const f = document.getElementById('fab'), r = f.getBoundingClientRect(), vis = !f.classList.contains('hide'); const els = [...document.querySelectorAll('.fiche p, .fiche li, .fiche a, .fiche button:not(#fab), .fiche h2, .fiche label')].filter(e => { const q = e.getBoundingClientRect(); return q.height && q.bottom > r.top && q.top < r.bottom && q.right > r.left && q.left < r.right; }); return !vis || els.length === 0; }), name + ' bouton Avis et suivi : ne cache rien en bas de fiche'); }
  await noH('fiche complète');
  await p.screenshot({ path: `${SH}/${name}-fiche.png`, fullPage: true });
  // --- Fiche avec agrément obligatoire pour toi ---
  await p.goto(B + '#/aide/' + Hm.id); await p.waitForSelector('#s-id');
  ok(await p.locator('.idt[data-k="hab"].t-warn').count() === 1 && (await txt('.idt[data-k="hab"] .iv')).startsWith(mine(Hm).length + ' obligatoire'), name + ' agrément obligatoire en orange');
  await noH('fiche agrément');
  // --- Nature produit / service sur la tuile Type ---
  await p.goto(B + '#/aide/' + Pr.id); await p.waitForSelector('#s-id');
  ok(await txt('.idt[data-k="type"] .iv .cat.tt') === 'Matériel', name + ' produit → titre Matériel');
  await p.goto(B + '#/aide/' + Sv.id); await p.waitForSelector('#s-id');
  ok(await txt('.idt[data-k="type"] .iv .cat.tt') === 'Service', name + ' service → titre Service');
  // --- Mise obligatoire + textes piégés : échappés, liens non http filtrés ---
  await p.goto(B + '#/aide/' + X.id); await p.waitForSelector('#s-id');
  ok(/Obligatoire : 1 500/.test(await txt('.idt[data-k="mise"] .iv')) && await p.locator('.idt[data-k="mise"].t-warn').count() === 1, name + ' mise obligatoire chiffrée, en orange');
  ok(await p.locator('.fiche script, .fiche img[src="x"]').count() === 0, name + ' texte des données échappé');
  ok(await p.locator('#s-mkt .srcs a[href^="javascript"]').count() === 0, name + ' source javascript: écartée');
  // --- Fiche sans nouveaux champs : rien ne casse ---
  await p.goto(B + '#/aide/' + N.id); await p.waitForSelector('#s-id');
  ok(await p.locator('.idt').count() === 8 && await p.locator('#s-mkt, #s-reu, #pplan').count() === 0, name + ' sans données : 8 tuiles, pas de section vide');
  ok(await p.locator('#s-plan #plan > li').count() >= 3 && await p.locator('#s-plan #plan > li').first().isVisible(), name + ' sans données : pas-à-pas visible');
  await noH('fiche sans données');
  // --- Liste : catégorie + taux, filtre et tri ---
  await p.goto(B + '#/business/liste'); await p.waitForSelector('#lr .opp');
  ok(await p.locator(`#lr .opp[data-id="${A.id}"] .ocat .cat.tt.big`).innerText() === NT && (await p.locator(`#lr .opp[data-id="${A.id}"] .ocat .reu`).innerText()).includes(String(ra.taux)), name + ' liste : type (ce que le client achète) et taux en gros');
  if (sa.categorie === 'mise_en_relation') ok(await p.locator(`#lr .opp[data-id="${A.id}"] .ocat .via`).count() === 1, name + ' liste : via mise en relation');
  ok(await p.locator('#lr .opp .ocat .bdg.rev').count() > 0, name + ' liste : badges Revente');
  await p.evaluate(() => { document.getElementById('filt').open = true; });
  await p.selectOption('#srt', 'reu'); await p.waitForTimeout(150);
  ok(await p.locator('#lr .opp').first().getAttribute('data-id') === best.id, name + ' tri meilleur taux de réussite');
  { const t = (await p.locator('#lr .opp:not(.cl) .ocat .reu b').allInnerTexts()).map(x => parseInt(x)); ok(t.length > 5 && t.every((v, i) => !i || t[i - 1] >= v), name + ' taux triés décroissants (' + t.length + ')'); }
  await p.selectOption('#cat', 'service'); await p.waitForTimeout(150);
  { const ids = await p.locator('#lr .opp').evaluateAll(as => as.map(a => a.dataset.id)), cs = new Set(D.filter(a => sy(a).categorie === 'service').map(a => a.id)); ok(ids.length > 0 && ids.every(i => cs.has(i)), name + ' filtre catégorie (' + ids.length + ')'); }
  await p.screenshot({ path: `${SH}/${name}-liste.png` });
  await p.selectOption('#cat', ''); await p.selectOption('#srt', 'score');
  await noH('liste');
  // --- Cartes ---
  await p.goto(B + '#/business/cartes'); await p.waitForSelector('#deck .sw.top');
  ok(await p.locator('#deck .sw.top .swid .cat').count() === 1 && await p.locator('#deck .sw.top .swid .reu').count() === 1, name + ' carte : catégorie et taux visibles');
  ok(/^(Matériel|Service)$/.test(await p.locator('#deck .sw.top .swid .cat.tt').innerText()), name + ' carte : titre = ce que le client achète');
  ok(await p.evaluate(() => { const c = document.querySelector('.sw.top'), s = c.querySelector('.swid'), r = c.getBoundingClientRect(), q = s.getBoundingClientRect(); return q.bottom <= r.bottom && q.right <= r.right + 1; }), name + ' carte : tout tient dans la carte');
  await noH('cartes');
  await p.screenshot({ path: `${SH}/${name}-carte.png` });
  // --- Accueil ---
  await p.goto(B); await p.waitForSelector('#dash');
  ok(await p.locator('#dash [data-k="cat"] .hbars li').count() >= 3, name + ' tableau de bord : répartition par catégorie');
  await noH('accueil');
  await ctx.close();
}
ok(errs.length === 0, 'aucune erreur JS' + (errs.length ? ' : ' + errs.join(' | ') : ''));
await br.close();
