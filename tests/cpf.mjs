import { chromium } from 'playwright-core';
const b = await chromium.launch({executablePath:'/usr/bin/google-chrome'});
let fail=0; const ok=(c,m)=>{console.log((c?'OK  ':'ÉCHEC ')+m); if(!c) fail++;};
for (const [w,h] of [[375,780],[1357,600]]) {
  const p = await b.newPage({viewport:{width:w,height:h},serviceWorkers:'block'});
  const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.route('**/config.js', r=>r.fulfill({contentType:'text/javascript',body:'window.APP_CONFIG={SUPABASE_URL:"",SUPABASE_KEY:"",VAPID_PUBLIC_KEY:""};'}));
  await p.addInitScript(()=>{ localStorage.setItem('qui','Reda'); });
  await p.goto('http://localhost:8765/#/cpf'); await p.waitForSelector('.cpf');
  ok(await p.locator('.cpf').count()===6, w+' 6 formations');
  const sw = await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1); ok(sw, w+' pas de débordement horizontal');
  ok(!errs.length, w+' pas d\'erreur JS '+errs.join());
  await p.screenshot({path:`/home/user/scr/cpf-${w}.png`});
  if (w===375) { await p.goto('http://localhost:8765/#/plus'); ok(await p.locator('.plus a[href="#/cpf"]').count()===1, 'lien depuis Plus'); }
  await p.close();
}
await b.close(); process.exit(fail?1:0);
