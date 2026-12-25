// Mode cloud : l'écran de connexion s'affiche seul (sans menu) tant qu'on n'est pas connecté.
import { chromium } from 'playwright-core';
const B='http://localhost:8765/';
const br=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
const ok=(c,m)=>{console.log((c?'OK  ':'ÉCHEC ')+m); if(!c) process.exitCode=1;};
const errs=[];
const shots=process.env.SHOTS||'/home/user/tests';
for (const [name,vp] of [['desktop',{width:1440,height:900}],['mobile',{width:375,height:780}]]){
 // 1) Fausse URL Supabase, réseau bloqué
 const ctx=await br.newContext({viewport:vp,serviceWorkers:'block'}); const p=await ctx.newPage();
 p.on('pageerror',e=>errs.push(name+': '+e.message));
 await p.route('**/config.js',r=>r.fulfill({contentType:'text/javascript',body:'window.APP_CONFIG={SUPABASE_URL:"https://faux-projet.supabase.co",SUPABASE_KEY:"cle-factice",VAPID_PUBLIC_KEY:""};'})); await p.addInitScript(()=>{ try{ if(!localStorage.getItem('aides:ct2')){ localStorage.setItem('aides:ct2','true'); localStorage.setItem('aides:filters', JSON.stringify(Object.assign(JSON.parse(localStorage.getItem('aides:filters')||'{}'),{ct:''}))); } }catch(_){} });
 await p.route(/supabase\.co|fonts\.(googleapis|gstatic)/,r=>r.abort());
 for (const h of ['#/','#/business','#/aide/subvention-risque-chimique-equipements']){
  await p.goto(B+h); await p.waitForSelector('#lf',{timeout:15000}); await p.waitForTimeout(300);
  ok(await p.locator('#em').isVisible()&&await p.locator('#pw').isVisible()&&await p.locator('#lf button[type=submit]').innerText()==='Se connecter',name+' '+h+' écran de connexion');
  ok(/Connecte-toi pour accéder à l'appli/.test(await p.locator('.gsub').innerText()),name+' '+h+' phrase d\'accueil');
  ok(!(await p.locator('.side').isVisible())&&!(await p.locator('#tabs').isVisible())&&!(await p.locator('#nav a').first().isVisible()),name+' '+h+' aucun menu');
  ok(await p.locator('#dash, #deck, #lr, .whocard, .fiche').count()===0,name+' '+h+' aucun contenu de l\'appli');
  ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name+' '+h+' pas de défilement horizontal');
 }
 await p.goto(B+'#/business'); await p.waitForSelector('#lf'); await p.waitForTimeout(300);
 await p.screenshot({path:`${shots}/${name}-connexion.png`});
 await p.click('#forgot'); ok(/e-mail/.test(await p.locator('#lerr').innerText()),name+' mot de passe oublié sans e-mail : message');
 await p.click('#lgo'); ok((await p.locator('#lerr').innerText()).length>0,name+' champs vides : message');
 await ctx.close();
 // 2) Connexion simulée (API Supabase factice) : retour à l'adresse demandée, menu visible
 const SB='https://epihtvwvhmmclmimpdiy.supabase.co';
 const b64=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
 const user={id:'00000000-0000-0000-0000-000000000001',aud:'authenticated',role:'authenticated',email:'equipe@example.com',app_metadata:{},user_metadata:{},created_at:'2026-01-01T00:00:00Z'};
 const jwt=b64({alg:'HS256',typ:'JWT'})+'.'+b64({sub:user.id,exp:Math.floor(Date.now()/1000)+3600,aud:'authenticated',role:'authenticated',email:user.email})+'.sig';
 const c2=await br.newContext({viewport:vp,serviceWorkers:'block'}); const q=await c2.newPage();
 q.on('pageerror',e=>errs.push(name+' (2): '+e.message));
 await q.route(/fonts\.(googleapis|gstatic)/,r=>r.abort());
 await q.route(SB+'/**',r=>{ const u=r.request().url();
  if(u.includes('/auth/v1/token')) return r.fulfill({contentType:'application/json',body:JSON.stringify({access_token:jwt,refresh_token:'r1',expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600,token_type:'bearer',user})});
  if(u.includes('/auth/v1/user')) return r.fulfill({contentType:'application/json',body:JSON.stringify(user)});
  if(u.includes('/auth/v1/logout')) return r.fulfill({status:204,body:''});
  if(u.includes('/rest/v1/')) return r.fulfill({contentType:'application/json',body:'[]'});
  return r.abort(); });
 await q.goto(B+'#/business'); await q.waitForSelector('#lf');
 await q.fill('#em','equipe@example.com'); await q.fill('#pw','motdepasse-test'); await q.click('#lgo');
 await q.waitForSelector('.bhead',{timeout:10000});
 ok(await q.evaluate(()=>location.hash)==='#/business',name+' après connexion : retour à #/business');
 ok(await q.locator(name==='mobile'?'#tabs':'#nav').isVisible(),name+' menu visible après connexion');
 await q.goto(B+'#/plus'); await q.waitForSelector('.plus'); ok(await q.locator('.plus .out').isVisible(),name+' bouton Se déconnecter dans Plus');
 await q.click('.plus .out'); await q.waitForSelector('#lf'); ok(!(await q.locator('.side').isVisible()),name+' déconnecté : retour à l\'écran de connexion');
 // 3) Lien d'invitation : « Choisis ton mot de passe »
 await q.goto(B+'#access_token='+jwt+'&refresh_token=r1&expires_in=3600&token_type=bearer&type=invite'); await q.reload();
 await q.waitForSelector('#sf',{timeout:10000}); ok(/Choisis ton mot de passe/.test(await q.locator('h1').innerText())&&!(await q.locator('.side').isVisible()),name+' lien d\'invitation : choisis ton mot de passe');
 await q.screenshot({path:`${shots}/${name}-motdepasse.png`});
 await c2.close();
}
ok(errs.length===0,'aucune erreur JS'+(errs.length?': '+errs.join(' | '):''));
await br.close();
