import { chromium } from 'playwright-core';
const B='http://localhost:8765/';
const br=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
const errs=[];const ok=(c,m)=>{console.log((c?'OK  ':'ÉCHEC ')+m); if(!c) process.exitCode=1;};
for (const [name,vp,theme] of [['desktop',{width:1440,height:900},'dark'],['tablette',{width:1000,height:800},'light'],['mobile',{width:375,height:812},'light']]){
 const ctx=await br.newContext({viewport:vp,serviceWorkers:'block'}); const p=await ctx.newPage();
 // Mode local pour les tests (Supabase injoignable depuis la machine de test).
 await p.route('**/config.js',r=>r.fulfill({contentType:'text/javascript',body:'window.APP_CONFIG={SUPABASE_URL:"",SUPABASE_KEY:"",VAPID_PUBLIC_KEY:""};'})); await p.addInitScript(()=>{ try{ if(!localStorage.getItem('aides:ct2')){ localStorage.setItem('aides:ct2','true'); localStorage.setItem('aides:filters', JSON.stringify(Object.assign(JSON.parse(localStorage.getItem('aides:filters')||'{}'),{ct:''}))); } }catch(_){} });
 await p.route('https://fonts.googleapis.com/**',r=>r.abort()); await p.route('https://fonts.gstatic.com/**',r=>r.abort());
 p.on('pageerror',e=>errs.push(name+': '+e.message)); p.on('console',m=>{if(m.type()==='error'&&!/ERR_FAILED|net::/.test(m.text()))errs.push(name+' console: '+m.text())});
 await p.addInitScript(t=>localStorage.setItem('aides:theme',JSON.stringify(t)),theme);
 await p.goto(B); await p.waitForSelector('#dash',{timeout:15000}); ok(await p.evaluate(()=>window.__ready===true),name+' app prête');
 ok(await p.locator('h1').first().innerText()==='Tableau de bord',name+' accueil = Tableau de bord');
 // Accueil = uniquement le tableau de bord (ni étapes, ni « Qui es-tu ? », ni liste de business)
 ok(await p.locator('#app .opp').count()===0,name+' accueil sans liste de business');
 ok(await p.locator('#app .how3, #app [data-who], #app .whocard, #quisel').count()===0,name+' accueil sans étapes ni choix d\'identité');
 ok(await p.locator('#gobiz').innerText()==='Voir les business',name+' bouton Voir les business');
 ok(await p.locator('#app a[href^="#/business"]').count()===1,name+' un seul lien vers Business');
 ok(await p.locator('.side #quisel, .side .qui').count()===0,name+' pas de « Je suis » dans la barre latérale');
 ok(await p.locator('#dash .tile').count()===6 && parseInt(await p.locator('#dash [data-k="act"] b').innerText())>0,name+' cases chiffrées');
 ok(await p.locator('#dash [data-k="type"] .hbars li').count()===3 && await p.locator('#dash [data-k="dif"] .hbars li').count()===5,name+' barres type et difficulté');
 ok(await p.locator('#dash [data-k="team"] tbody tr').count()===3,name+' tableau équipe 3 lignes');
 ok(await p.locator('#dash [data-k="suivi"] .minis > div').count()===3,name+' projets du suivi');
 { const k=await p.locator('#dash [data-k="nouv"] li').count(); ok(k>=1&&k<=3,name+' 3 dernières nouveautés max ('+k+')'); }
 ok(await p.locator('#dash [data-k="todo"] .hbars li').count()===3,name+' avancement du tri pour les 3');
 await p.waitForTimeout(600); await p.screenshot({path:`/home/user/tests/${name}-accueil.png`,fullPage:true});
 // Étape 1 obligatoire sur Business
 await p.goto(B+'#/business'); await p.waitForSelector('.whocard'); ok(await p.locator('#deck').count()===0&&await p.locator('#lr').count()===0,name+' Business demande « Qui es-tu ? » d\'abord');
 await p.screenshot({path:`/home/user/tests/${name}-quiestu.png`});
 await p.click('.whocard [data-who="Reda"]'); await p.waitForTimeout(300);
 ok(await p.evaluate(()=>localStorage.getItem('qui'))==='Reda',name+' identité mémorisée (qui = Reda)');
 ok(await p.locator('#quisel').inputValue()==='Reda',name+' sélecteur « Je suis » à jour');
 ok(await p.locator('#deck, #lr').count()===1,name+' Business affiché après le choix');
 ok(await p.locator('.bhead #quisel').count()===1,name+' « Je suis » dans l\'en-tête de Business');
 await p.goto(B+'#/aides'); await p.waitForSelector('#lr .opp'); ok(await p.evaluate(()=>location.hash)==='#/business',name+' alias #/aides -> #/business');
 ok(await p.locator('.vt [data-view="list"]').getAttribute('aria-pressed')==='true',name+' vue Liste active');
 const n=await p.locator('#lr .opp').count(); ok(n===75,name+' classement '+n+' aides');
 await p.evaluate(()=>{document.getElementById('filt').open=true}); await p.fill('#q','apprenti'); await p.waitForTimeout(150); const m=await p.locator('#lr .opp').count(); ok(m>0&&m<n,name+' recherche "apprenti" -> '+m);
 await p.fill('#q','');
 // Coût pour l'entreprise : deux catégories, filtre visible et badge sur chaque aide.
 ok(await p.locator('.bar #mod').isVisible()&&await p.locator('.bar #na').isVisible()&&await p.locator('.bar #ct').isVisible(),name+' filtres essentiels visibles, « Coût pour l\'entreprise » dans Filtres avancés');
 ok(await p.locator('#lr .opp .bdg.free').count()+await p.locator('#lr .opp .bdg.ce').count()===75,name+' badge de coût sur les 75 aides');
 await p.selectOption('#ct','aucun'); await p.waitForTimeout(150); { const g=await p.locator('#lr .opp').count(); ok(g===12&&await p.locator('#lr .opp .bdg.ce').count()===0,name+' filtre « Rien à payer » -> '+g); }
 await p.selectOption('#ct','partiel'); await p.waitForTimeout(150); { const g=await p.locator('#lr .opp').count(); ok(g===63&&await p.locator('#lr .opp .bdg.ce').count()===63,name+' filtre « L\'entreprise paie une part » -> '+g); }
 await p.selectOption('#ct',''); await p.waitForTimeout(150); ok(await p.locator('#lr .opp').count()===75,name+' filtre coût retiré');
 await p.click('#lr .opp >> nth=0 >> .more'); await p.waitForTimeout(500);
 { const h=await p.locator('#lr .opp >> nth=0 >> .exp').evaluate(e=>e.getBoundingClientRect().height); ok(h>100,name+' dépliage stratégie ('+Math.round(h)+'px)'); }
 await p.selectOption('#srt','auto'); await p.waitForTimeout(150);
 const autos=await p.locator('#lr .opp:not(.cl) .st1:nth-child(4) b').allInnerTexts(); const v=autos.map(t=>parseInt(t)); ok(v.every((x,i)=>i===0||v[i-1]>=x),name+' tri automatisation');
 await p.selectOption('#srt','score'); await p.evaluate(()=>{document.getElementById('filt').open=false});
 const first=await p.locator('#lr .opp h3 a').first().getAttribute('href');
 await p.goto(B+first); await p.waitForSelector('#seg');
 ok(await p.locator('#plan > li').count()>=5,name+' plan étape par étape ('+await p.locator('#plan > li').count()+')');
 ok((await p.locator('#claude').getAttribute('href')).startsWith('https://claude.ai/new?q='),name+' bouton Lancer avec Claude');
 if(await p.locator('#s-pas').count()) await p.click('#s-pas > summary'); await p.check('#plan input[data-i="0"]'); ok(await p.locator('#plan > li.done').count()===1,name+' étape cochée');
 ok(await p.locator('details.acc').count()>=3,name+' sections de détails');
 ok(await p.locator('#follow').isVisible(),name+' bouton Suivre en haut de fiche');
 { const pg=await ctx.newPage(); await pg.route('**/config.js',r=>r.fulfill({contentType:'text/javascript',body:'window.APP_CONFIG={SUPABASE_URL:"",SUPABASE_KEY:"",VAPID_PUBLIC_KEY:""};'})); await pg.addInitScript(()=>{ try{ if(!localStorage.getItem('aides:ct2')){ localStorage.setItem('aides:ct2','true'); localStorage.setItem('aides:filters', JSON.stringify(Object.assign(JSON.parse(localStorage.getItem('aides:filters')||'{}'),{ct:''}))); } }catch(_){} }); pg.on('pageerror',e=>errs.push(name+': '+e.message));
   await pg.goto(B+'#/aide/opco-pdc-moins-50'); await pg.waitForSelector('#avis');
   ok(await pg.locator('#avis .rc').count()===1&&(await pg.locator('#avis .rc').innerText()).includes('Reda'),name+' réponse de Claude à l\'avis de Reda');
   ok((await pg.locator('#plan').textContent()).includes('Choisis une formation qui se vend'),name+' étape ajoutée au plan suite à l\'avis');
   await pg.goto(B+'#/aide/subvention-prevention-chutes'); await pg.waitForSelector('#avis'); await pg.waitForTimeout(200);
   ok(await pg.locator('.objs > div').count()===3&&await pg.locator('.objs').isVisible(),name+' objections des clients visibles dans la fiche');
   if(name==='mobile') await pg.screenshot({path:'/tmp/reponses-mobile.png',fullPage:true}); await pg.close(); }
 ok(await p.locator('.fiche header .bdgs .bdg.free, .fiche header .bdgs .bdg.ce').count()===1&&(await p.locator('.fiche').textContent()).includes('Ce que paie l\'entreprise'),name+' fiche : badge et détail du coût pour l\'entreprise');
 await p.click('details.acc >> nth=0 >> summary'); ok(await p.locator('details.acc >> nth=0').evaluate(d=>d.open),name+' détails dépliables');
 await p.click('#seg button[data-s="prospection"]'); await p.check('#favori'); await p.fill('#note','Appeler 3 OF habilités');
 await p.waitForTimeout(600);
 const saved=await p.evaluate(()=>JSON.parse(localStorage.getItem('aides:suivi')));
 const id=first.split('/').pop(); ok(saved[id]?.statut==='prospection'&&saved[id]?.favori&&saved[id]?.note.includes('OF'),name+' suivi enregistré');
 // Avis
 ok(await p.locator('#avis #quisel').inputValue()==='Reda',name+' mon avis au nom de Reda'); await p.click('#vd button[data-v="valide"]'); await p.click('#rate button[data-n="4"]'); await p.fill('#cmt','On lance');
 await p.click('#sav'); await p.waitForTimeout(400);
 ok(await p.locator('#avis .vd.ok').count()===1,name+' avis « Validé » affiché');
 ok(await p.locator('#avis .stars').first().innerText().then(t=>t.startsWith('★★★★')),name+' intérêt 4/5 affiché');
 // Même appareil, autre identité : un 2e avis distinct sur la même aide
 ok(await p.locator('#avis #quisel').count()===1&&await p.locator('#quisel').count()===1,name+' « Je suis » dans le panneau Avis de la fiche');
 await p.selectOption('#quisel','Nasrat'); await p.waitForTimeout(300); ok(await p.locator('#avis #quisel').inputValue()==='Nasrat',name+' changement d\'identité');
 await p.click('#vd button[data-v="a_creuser"]'); await p.click('#sav'); await p.waitForTimeout(400);
 { const av=await p.evaluate(i=>JSON.parse(localStorage.getItem('aides:avis')||'[]').filter(r=>r.aide_id===i),id); ok(av.length===2&&av.some(r=>r.nom==='Reda'&&r.verdict==='valide')&&av.some(r=>r.nom==='Nasrat'&&r.verdict==='a_creuser'),name+' 2 identités = 2 avis distincts'); }
 ok(await p.locator('#avis .vd.ok').count()===1&&await p.locator('#avis .vd.mid').count()===1,name+' panneau équipe : 2 lignes distinctes');
 await p.selectOption('#quisel','Reda'); await p.waitForTimeout(300);
 const fabv=await p.locator('#fab').evaluate(e=>getComputedStyle(e).display!=='none'); ok(name==='desktop'?!fabv:fabv,name+' bouton avis flottant '+(fabv?'présent':'absent'));
 if(name!=='desktop'){ await p.evaluate(()=>scrollTo(0,0)); await p.waitForTimeout(400); ok(!(await p.locator('#fab').isVisible()),name+' bouton avis caché en haut de fiche');
  await p.locator((await p.locator('#pplan').count())?'#pplan > li':'#plan > li').nth(2).scrollIntoViewIfNeeded(); await p.waitForTimeout(400); ok(await p.locator('#fab').isVisible(),name+' bouton avis visible dans le plan'); }
 await p.screenshot({path:`/home/user/tests/${name}-fiche.png`,fullPage:name==='desktop'});
 // Découvrir
 await p.goto(B+'#/business'); await p.click('.vt [data-view="cards"]'); await p.waitForSelector('#deck .sw.top');
 ok(await p.evaluate(()=>localStorage.getItem('aides:bview'))==='"cards"',name+' choix Cartes mémorisé');
 { const vh=await p.evaluate(()=>[document.documentElement.scrollHeight<=innerHeight+1, document.querySelector('.sw-btns').getBoundingClientRect().bottom<=(document.getElementById('tabs').getBoundingClientRect().top||innerHeight)]); ok(vh[0]&&vh[1],name+' vue cartes tient dans l\'écran sans défiler'); }
 // Carte détaillée : elle défile pour montrer plus (en clair, coût, plan complet) ; sur ordinateur elle prend toute la largeur et se glisse à la souris.
 { const d=await p.evaluate(()=>{const c=document.querySelector('.sw.top'),b=c.querySelector('.swbody');return {w:c.getBoundingClientRect().width,scroll:getComputedStyle(b).overflowY,plan:c.querySelectorAll('.swplan li').length,more:!!c.querySelector('.swcol2')};});
   ok(d.scroll==='auto'&&d.more&&d.plan>=3,name+' carte défilante avec détails et plan complet ('+d.plan+' étapes)');
   if(name==='desktop'){ ok(d.w>1000,name+' carte large sur ordinateur ('+Math.round(d.w)+' px)');
     const id0=await p.locator('.sw.top').getAttribute('data-id'), bb=await p.locator('.sw.top').boundingBox(), y=bb.y+bb.height/2;
     await p.mouse.move(bb.x+bb.width/2,y); await p.mouse.down(); for(let k=1;k<=10;k++) await p.mouse.move(bb.x+bb.width/2-k*25,y); await p.mouse.up(); await p.waitForTimeout(700);
     ok(await p.locator('.sw.top').getAttribute('data-id')!==id0&&(await p.evaluate(()=>location.hash)).startsWith('#/business'),name+' glisser à la souris vers la gauche = carte suivante');
     await p.click('#swun'); await p.waitForTimeout(500); ok(await p.locator('.sw.top').getAttribute('data-id')===id0,name+' annuler après le glisser à la souris'); }
   else { const s1=await p.evaluate(()=>{const b=document.querySelector('.sw.top .swbody');b.scrollTop=200;return b.scrollTop;}); ok(s1>0,name+' la carte défile sur petit écran'); await p.evaluate(()=>{document.querySelector('.sw.top .swbody').scrollTop=0}); } }
 { const c0=await p.locator('#cnt').innerText(); await p.evaluate(()=>{document.getElementById('filt').open=true}); await p.selectOption('#mod','materiel'); await p.waitForTimeout(150); const c1=await p.locator('#cnt').innerText(); ok(c0!==c1,name+' filtre Type appliqué aux cartes ('+c0+' -> '+c1+')'); await p.selectOption('#mod',''); await p.evaluate(()=>{document.getElementById('filt').open=false}); }
 const first2=await p.locator('#deck .sw.top').getAttribute('data-id');
 await p.screenshot({path:`/home/user/tests/${name}-decouvrir.png`});
 await p.click('#swyes'); await p.waitForTimeout(700);
 const av=await p.evaluate(()=>JSON.parse(localStorage.getItem('aides:avis')||'[]')); ok(av.some(r=>r.aide_id===first2&&r.verdict==='interesse'),name+' glisser à droite = intéressé');
 const sv=await p.evaluate(()=>JSON.parse(localStorage.getItem('aides:suivi'))); ok(sv[first2]?.favori===true,name+' ajouté au suivi');
 const second=await p.locator('#deck .sw.top').getAttribute('data-id'); ok(second!==first2,name+' carte suivante');
 await p.keyboard.press('ArrowLeft'); await p.waitForTimeout(700);
 const av2=await p.evaluate(()=>JSON.parse(localStorage.getItem('aides:avis')||'[]')); ok(av2.some(r=>r.aide_id===second&&r.verdict==='non'),name+' flèche gauche = pas pour moi');
 await p.click('#swun'); await p.waitForTimeout(300); ok(await p.locator('#deck .sw.top').getAttribute('data-id')===second,name+' annuler');
 await p.goto(B+'#/business/liste'); await p.waitForSelector('#val',{state:'attached'}); await p.evaluate(()=>{const d=document.getElementById('filt'); if(d) d.open=true;}); await p.check('#val'); await p.waitForTimeout(150); ok(await p.locator('#lr .opp').count()===1,name+' filtre validées par l\'équipe');
 await p.uncheck('#val');
 await p.goto(B+'#/'); await p.waitForSelector('#dash'); ok(await p.locator('#dash .vt1 b').innerText()==='1',name+' compteur validées');
 ok(await p.locator('#dash [data-k="team"] tbody tr').nth(0).locator('td').nth(2).innerText()==='1' && await p.locator('#dash [data-k="team"] tbody tr').nth(1).locator('td').nth(0).innerText()==='1',name+' équipe : avis de Reda et Nasrat comptés');
 await p.goto(B+'#/suivi'); await p.waitForTimeout(200); ok(await p.locator('.board .mini').count()===2,name+' tableau de suivi'); ok(/commun à l'équipe/.test(await p.locator('.note.shared').innerText()),name+' suivi commun signalé');
 await p.goto(B+'#/nouveautes'); await p.waitForTimeout(200); ok(await p.locator('.dead a').count()>10,name+' nouveautés');
 await p.goto(B+'#/alertes'); await p.waitForTimeout(300); ok(await p.locator('h1').innerText().then(t=>/Alertes|Comptes/.test(t)),name+' alertes');
 await p.goto(B+'#/plus'); await p.waitForTimeout(200); ok(await p.locator('.plus a').count()===3,name+' page Plus');
 if(name==='mobile'){ ok(await p.locator('#tabs a[data-v="plus"]').isVisible(),name+' onglet Plus visible'); }
 await p.goto(B+'#/guide'); await p.waitForSelector('.guide details.acc',{timeout:8000}); ok(await p.locator('.guide details.acc').count()>3,name+' guide replié par parties');
 for (const r of ['#/','#/business/liste','#/business/cartes','#/decouvrir',first]) { await p.goto(B+r); await p.waitForTimeout(400); const ow=await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1); ok(!ow,name+' pas de défilement horizontal '+r); }
 await ctx.close();
}
ok(errs.length===0,'aucune erreur JS'+(errs.length?': '+errs.join(' | '):''));
await br.close();
