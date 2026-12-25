import {diff,matches,message,telegramText,gratuit} from '../scripts/notify.mjs';
import assert from 'node:assert';
const a={id:'x',nom:'Aide X',montant_resume:'70 %',statut:'ouverte',thematique:'sante-securite',opportunite:{accessibilite:6,score:9}};
const b={...a,id:'y',nom:'Aide Y',opportunite:{accessibilite:2,score:4},thematique:'export'};
const ev=diff([a],[{...a,montant_resume:'85 %'},b]);
assert.equal(ev.length,2);assert.equal(ev[0].kind,'change');assert.deepEqual(ev[0].fields,['montant_resume']);assert.equal(ev[1].kind,'new');
const pr={notify:true,themes:[],min_acc:5,min_opp:8};
assert.ok(matches(ev[0],pr));assert.ok(!matches(ev[1],pr));assert.ok(matches({...ev[1],followed:true},pr));
assert.ok(!matches(ev[0],{...pr,themes:['export']}));assert.ok(!matches(ev[0],{...pr,notify:false}));
const m=message([ev[0],ev[1]]);assert.ok(m.title.startsWith('Aide modifiée'));assert.ok(m.body.includes('+1 autre'));assert.ok(m.url.endsWith('#/nouveautes'));

{ const t=telegramText([{kind:'new',a:{id:'x<y',nom:'Aide <b>test</b>',synthese:{score_global:72,gain_min:500,gain_max:1000,volume_mois:8,automatisation:8,gain_texte:'500 à 1 000 € par dossier',strategie:'Vendre & monter'}}}],'https://ex.test/');
  assert.ok(t.includes('Aide &lt;b&gt;test&lt;/b&gt;'));assert.ok(t.includes('500 à 1 000 € par dossier'));assert.ok(t.includes('6 000 €/mois'));assert.ok(t.includes('Vendre &amp; monter'));assert.ok(t.includes('https://ex.test/#/aide/x&lt;y')); }
console.log('notify: tous les tests passent');

{ const g=gratuit([{a:{id:'a',cout_entreprise:{categorie:'aucun'}}},{a:{id:'b',cout_entreprise:{categorie:'partiel'}}},{a:{id:'c'}}]);
  if(g.length!==1||g[0].a.id!=='a') throw new Error('gratuit: filtre Telegram faux'); console.log('ok gratuit'); }

{ const t=telegramText([{kind:'new',a:{id:'z',nom:'Formation X',synthese:{etoile_or:'Formation payée à 100 %'}}}],'https://ex.test/');
  if(!t.includes('ANNONCE IMPORTANTE')) throw new Error('annonce étoile absente');
  const u=telegramText([{kind:'new',a:{id:'y',nom:'Autre',synthese:{}}}],'https://ex.test/'); if(u.includes('ANNONCE')) throw new Error('annonce en trop'); console.log('ok annonce or'); }
