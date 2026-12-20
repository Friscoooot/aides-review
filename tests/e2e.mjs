import { chromium } from 'playwright-core';
const B='http://localhost:8765/';
const br=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
const errs=[];const ok=(c,m)=>{console.log((c?'OK  ':'ÉCHEC ')+m); if(!c) process.exitCode=1;};
for (const [name,vp,theme] of [['desktop',{width:1440,height:900},'dark'],['tablette',{width:1000,height:800},'light'],['mobile',{width:375,height:812},'light']]){
 const ctx=await br.newContext({viewport:vp}); const p=await ctx.newPage();
 // Mode local pour les tests (Supabase injoignable depuis la machine de test).
 await p.route('**/config.js',r=>r.fulfill({contentType:'text/javascript',body:'window.APP_CONFIG={SUPABASE_URL:"",SUPABASE_KEY:"",VAPID_PUBLIC_KEY:""};'}));
 await p.route('https://fonts.googleapis.com/**',r=>r.abort()); await p.route('https://fonts.gstatic.com/**',r=>r.abort());
 p.on('pageerror',e=>errs.push(name+': '+e.message)); p.on('console',m=>{if(m.type()==='error'&&!/ERR_FAILED|net::/.test(m.text()))errs.push(name+' console: '+m.text())});
 await p.addInitScript(t=>localStorage.setItem('aides:theme',JSON.stringify(t)),theme);
 await p.goto(B); await p.waitForSelector('#opps .opp',{timeout:15000}); ok(await p.evaluate(()=>window.__ready===true),name+' app prête');
 ok(await p.locator('h1').first().innerText().then(t=>/rapportent/i.test(t)),name+' accueil');
 ok(await p.locator('#opps .opp').count()===10,name+' top 10');
 ok(await p.locator('#opps .opp .rk').first().innerText()==='1',name+' rang 1 en tête');
 await p.waitForTimeout(900); await p.screenshot({path:`/home/user/tests/${name}-accueil.png`});
 await p.click('#opps .opp >> nth=0 >> .more'); await p.waitForTimeout(500);
 const h=await p.locator('#opps .opp >> nth=0 >> .exp').evaluate(e=>e.getBoundingClientRect().height); ok(h>100,name+' dépliage stratégie ('+Math.round(h)+'px)');
 await p.screenshot({path:`/home/user/tests/${name}-deplie.png`});
 await p.goto(B+'#/aides'); await p.waitForSelector('#lr .opp'); ok(await p.evaluate(()=>location.hash)==='#/business',name+' alias #/aides -> #/business');
 ok(await p.locator('.vt [data-view="list"]').getAttribute('aria-pressed')==='true',name+' vue Liste active');
 const n=await p.locator('#lr .opp').count(); ok(n===74,name+' classement '+n+' aides');
 await p.fill('#q','apprenti'); await p.waitForTimeout(150); const m=await p.locator('#lr .opp').count(); ok(m>0&&m<n,name+' recherche "apprenti" -> '+m);
 await p.fill('#q','');
 await p.selectOption('#srt','auto'); await p.waitForTimeout(150);
 const autos=await p.locator('#lr .opp:not(.cl) .st1:nth-child(3) b').allInnerTexts(); const v=autos.map(t=>parseInt(t)); ok(v.every((x,i)=>i===0||v[i-1]>=x),name+' tri automatisation');
 await p.selectOption('#srt','score');
 const first=await p.locator('#lr .opp h3 a').first().getAttribute('href');
 await p.goto(B+first); await p.waitForSelector('#seg');
 ok(await p.locator('#plan > li').count()>=5,name+' plan étape par étape ('+await p.locator('#plan > li').count()+')');
 ok((await p.locator('#claude').getAttribute('href')).startsWith('https://claude.ai/new?q='),name+' bouton Lancer avec Claude');
 await p.check('#plan input[data-i="0"]'); ok(await p.locator('#plan > li.done').count()===1,name+' étape cochée');
 ok(await p.locator('details.acc').count()>=3,name+' sections de détails');
 ok(await p.locator('#follow').isVisible(),name+' bouton Suivre en haut de fiche');
 await p.click('details.acc >> nth=0 >> summary'); ok(await p.locator('details.acc >> nth=0').evaluate(d=>d.open),name+' détails dépliables');
 await p.click('#seg button[data-s="prospection"]'); await p.check('#favori'); await p.fill('#note','Appeler 3 OF habilités');
 await p.waitForTimeout(600);
 const saved=await p.evaluate(()=>JSON.parse(localStorage.getItem('aides:suivi')));
 const id=first.split('/').pop(); ok(saved[id]?.statut==='prospection'&&saved[id]?.favori&&saved[id]?.note.includes('OF'),name+' suivi enregistré');
 // Avis
 await p.selectOption('#who','Reda'); await p.click('#vd button[data-v="valide"]'); await p.click('#rate button[data-n="4"]'); await p.fill('#cmt','On lance');
 await p.click('#sav'); await p.waitForTimeout(400);
 ok(await p.locator('#avis .vd.ok').count()===1,name+' avis « Validé » affiché');
 ok(await p.locator('#avis .stars').first().innerText().then(t=>t.startsWith('★★★★')),name+' intérêt 4/5 affiché');
 const fabv=await p.locator('#fab').evaluate(e=>getComputedStyle(e).display!=='none'); ok(name==='desktop'?!fabv:fabv,name+' bouton avis flottant '+(fabv?'présent':'absent'));
 if(name!=='desktop'){ await p.evaluate(()=>scrollTo(0,0)); await p.waitForTimeout(400); ok(!(await p.locator('#fab').isVisible()),name+' bouton avis caché en haut de fiche');
  await p.locator('#plan > li').nth(2).scrollIntoViewIfNeeded(); await p.waitForTimeout(400); ok(await p.locator('#fab').isVisible(),name+' bouton avis visible dans le plan'); }
 await p.screenshot({path:`/home/user/tests/${name}-fiche.png`,fullPage:name==='desktop'});
 // Découvrir
 await p.goto(B+'#/business'); await p.click('.vt [data-view="cards"]'); await p.waitForSelector('#deck .sw.top');
 ok(await p.evaluate(()=>localStorage.getItem('aides:bview'))==='"cards"',name+' choix Cartes mémorisé');
 { const vh=await p.evaluate(()=>[document.documentElement.scrollHeight<=innerHeight+1, document.querySelector('.sw-btns').getBoundingClientRect().bottom<=(document.getElementById('tabs').getBoundingClientRect().top||innerHeight)]); ok(vh[0]&&vh[1],name+' vue cartes tient dans l\'écran sans défiler'); }
 { const c0=await p.locator('#cnt').innerText(); await p.evaluate(()=>{document.getElementById('filt').open=true}); await p.selectOption('#nat','produit'); await p.waitForTimeout(150); const c1=await p.locator('#cnt').innerText(); ok(c0!==c1,name+' filtre Type appliqué aux cartes ('+c0+' -> '+c1+')'); await p.selectOption('#nat',''); await p.evaluate(()=>{document.getElementById('filt').open=false}); }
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
 await p.goto(B+'#/'); await p.waitForSelector('#opps'); ok(await p.locator('.kpis b').nth(3).innerText()==='1',name+' compteur validées');
 await p.goto(B+'#/suivi'); await p.waitForTimeout(200); ok(await p.locator('.board .mini').count()===2,name+' tableau de suivi');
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
