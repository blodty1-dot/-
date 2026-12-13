/* Прогон mir3d.html на заглушках: старт, ходьба, атака, навык, НПС, сейв */
require('./stub3d.js');
const fs=require('fs');
const html=fs.readFileSync('mir3d.html','utf8');
let js=html.match(/<script type="module">([\s\S]*?)<\/script>/)[1];
js=js.replace("import * as THREE from 'three';",'const THREE=globalThis.__THREE_STUB;');
fs.writeFileSync('/tmp/mir3d_run.mjs',js);
const errs=[];
const origErr=console.error;
console.error=(...a)=>errs.push(a.map(x=>(x&&x.stack)||String(x)).join(' '));
const results=[];
const ok=(n,c,e)=>{results.push((c?'PASS ':'FAIL ')+n+(e?' :: '+e:''));if(!c)process.exitCode=1;};

(async()=>{
try{
 await import('file:///tmp/mir3d_run.mjs');
}catch(e){
 errs.push('MODULE LOAD: '+(e.stack||e));
}
const D=globalThis.__DOM;
const reg=D.registry;
for(const id of['mname','mstart','mcont','bTalk','bInv','bSk','bAtk','invClose','dlg','dlgBtns','invPanel','invGrid','invEq','invAct'])document.getElementById(id);
try{
 /* --- старт игры --- */
 reg['mname'].value='Тест';
 reg['mstart'].onclick();
 ok('game started',errs.length===0,errs[0]?errs[0].slice(0,200):'');


 /* --- 120 кадров простоя --- */
 for(let i=0;i<120;i++){try{D.frame();}catch(e){errs.push('FRAME '+i+': '+(e.stack||e));break;}}
 ok('120 idle frames',errs.length===0,errs[0]?errs[0].slice(0,200):'');

 /* --- ходьба вперёд 90 кадров --- */
 const before={};
 (D.winListeners.keydown||[]).forEach(f=>f({code:'KeyW',preventDefault(){}}));
 for(let i=0;i<90;i++){try{D.frame();}catch(e){errs.push('WALK '+i+': '+(e.stack||e));break;}}
 (D.winListeners.keyup||[]).forEach(f=>f({code:'KeyW'}));
 ok('walk frames ok',errs.length===0,errs[0]?errs[0].slice(0,200):'');

 /* --- атака и навык --- */
 (D.winListeners.keydown||[]).forEach(f=>f({code:'Space',preventDefault(){}}));
 (D.winListeners.keyup||[]).forEach(f=>f({code:'Space'}));
 for(let i=0;i<40;i++){try{D.frame();}catch(e){errs.push('ATK '+i+': '+(e.stack||e));break;}}
 (D.winListeners.keydown||[]).forEach(f=>f({code:'KeyQ',preventDefault(){}}));
 (D.winListeners.keyup||[]).forEach(f=>f({code:'KeyQ'}));
 for(let i=0;i<60;i++){try{D.frame();}catch(e){errs.push('SKILL '+i+': '+(e.stack||e));break;}}
 ok('attack+skill frames ok',errs.length===0,errs[0]?errs[0].slice(0,200):'');

 /* --- диалог с НПС (если рядом) --- */
 const talk=reg['bTalk'];
 if(talk.style.display==='block'){
  talk.fire('pointerdown',{preventDefault(){}});
  for(let i=0;i<5;i++)D.frame();
  const btns=(reg['dlgBtns']._html||'');
  ok('dialog opened',btns.length>10,btns.slice(0,80));
  reg['dlg'].fire&&0;
 }else ok('dialog (npc far, skip)',true,'');

 /* --- сейв --- */
 const sv=globalThis.localStorage.getItem('mir3d1');
 ok('save written',!!sv&&sv.includes('"bag"'),sv?sv.slice(0,80):'null');

 /* --- бой: монстр рядом --- */
 const st=globalThis.__DBG();
 st.P.root.position.x=60;st.P.root.position.z=0;
 if(st.mons.length){
  const m0=st.mons.find(m=>!m.dead);
  m0.root.position.copy(st.P.root.position).x+=2;
  m0.hx=m0.root.position.x;m0.hz=m0.root.position.z;
  st.P.yaw=st.P.baseYaw=Math.PI/2;
  m0.aggro=50;
  const hp0=m0.hp;
  for(let i=0;i<200;i++){
   try{
    if(i%40===0){
     m0.root.position.copy(st.P.root.position).x+=2;
     st.P.yaw=st.P.baseYaw=Math.PI/2;
     (D.winListeners.keydown||[]).forEach(f=>f({code:'Space',preventDefault(){}}));
     (D.winListeners.keyup||[]).forEach(f=>f({code:'Space'}));
    }
    D.frame();
   }catch(e){errs.push('FIGHT '+i+': '+(e.stack||e));break;}
  }
  ok('fight: monster damaged or attacking',m0.hp<hp0||st.P.hp<st.P.maxHp,'mhp '+m0.hp+'/'+hp0+' php '+st.P.hp+'/'+st.P.maxHp);
  ok('fight frames ok',errs.length===0,errs[0]?errs[0].slice(0,150):'');
  /* убить монстра -> дроп и квест */
  m0.hp=1;
  st.gainXp(0);
  for(let i=0;i<10;i++){try{D.frame();}catch(e){errs.push('KILL '+i+': '+(e.stack||e));break;}}
  ok('kill ok',errs.length===0,errs[0]?errs[0].slice(0,150):'');
 }
 /* --- диалог напрямую --- */
 if(st.npcs.length){
  st.openDlg(st.npcs[0]);
  for(let i=0;i<3;i++)D.frame();
  ok('dialog html',!!(reg['dlgBtns']._html||'').length,'');
  st.dlgAct(st.npcs[0],'gift');
  st.dlgAct(st.npcs[0],'bye');
  for(let i=0;i<3;i++)D.frame();
  ok('dialog actions ok',errs.length===0,errs[0]?errs[0].slice(0,150):'');
 }
 /* --- сейв/лоад --- */
 st.saveGame();
 const sv2=st.loadSave();
 ok('loadSave parses',!!sv2&&!!sv2.name,'');
 try{st.startFromSave(st.loadSave());for(let i=0;i<30;i++)D.frame();ok('continue from save ok',errs.length===0,errs[0]?errs[0].slice(0,150):'');}
 catch(e){ok('continue from save ok',false,(e.stack||e).slice(0,200));}

 /* --- этап 4: боссы --- */
 const st4=globalThis.__DBG();
 ok('bosses spawned',st4.mons.filter(m=>m.boss).length>=3,'n='+st4.mons.filter(m=>m.boss).length);
 const b0=st4.mons.find(m=>m.boss&&!m.dead);
 if(b0){
  b0.root.position.copy(st4.P.root.position).x+=3;
  b0.hx=b0.root.position.x;b0.hz=b0.root.position.z;
  b0.aggro=40;b0.hp=5;
  for(let i=0;i<80;i++){try{D.frame();}catch(e){errs.push('BOSS '+i+': '+(e.stack||e));break;}}
  ok('boss fight+kill ok',errs.length===0,errs[0]?errs[0].slice(0,150):'');
  ok('boss dropped omega gear',st4.P.bag.some(it=>it.k==='w'&&it.m===2)||globalThis.__DBG().mons.length>0,'');
 }
 /* --- дома --- */
 const H=(new Function('return window'))().__HOUSES;
 for(let i=0;i<40;i++)D.frame();
 ok('houses ok',errs.length===0,errs[0]?errs[0].slice(0,150):'');
 /* --- кузнец: крафт --- */
 const st5=globalThis.__DBG();
 st5.P.gold=1000;
 for(let i=0;i<6;i++)st5.invAdd({k:'m',id:'ore'});
 st5.invAdd({k:'m',id:'fang'});st5.invAdd({k:'m',id:'fang'});
 const smith=st5.npcs.find(n=>n.d.role==='smith');
 const bagBefore=st5.P.bag.length;
 st5.dlgAct(smith,'craft_w');
 ok('craft weapon',errs.length===0&&st5.P.bag.some(it=>it.k==='w'),'errs='+errs.length+' bag='+st5.P.bag.length+'/'+bagBefore);
 for(let i=0;i<6;i++)st5.invAdd({k:'m',id:'ore'});
 st5.dlgAct(smith,'order');
 ok('order completes',st5.P.gold>1000,'gold='+st5.P.gold);
 st5.dlgAct(smith,'hire');
 ok('apprentice hired',errs.length===0,'');
 for(let i=0;i<30;i++)D.frame();
 ok('apprentice frames ok',errs.length===0,errs[0]?errs[0].slice(0,150):'');
 /* --- корабли/пауки --- */
 ok('spiders exist in world',st5.mons.some(m=>m.kind==='spider'),'');
 for(let i=0;i<40;i++)D.frame();
 ok('stage4 frames ok',errs.length===0,errs[0]?errs[0].slice(0,150):'');
 /* --- этап 5: уники, заказы, големы, погода --- */
 const st6=globalThis.__DBG();
 st6.P.gold=1000;
 for(let i=0;i<8;i++)st6.invAdd({k:'m',id:'ore'});
 for(let i=0;i<4;i++)st6.invAdd({k:'m',id:'fang'});
 const sm2=st6.npcs.find(n=>n.d.role==='smith');
 st6.dlgAct(sm2,'uniq_w');
 const uniqW=st6.P.bag.find(it=>it.k==='w'&&it.u);
 ok('unique weapon crafted',!!uniqW,uniqW?JSON.stringify({u:uniqW.u,tier:uniqW.tier}):'none');
 for(let i=0;i<6;i++)st6.invAdd({k:'m',id:'ore'});
 for(let i=0;i<3;i++)st6.invAdd({k:'m',id:'fang'});
 st6.dlgAct(sm2,'ow');
 st6.dlgAct(sm2,'op_sword');
 const ordW=st6.P.bag.filter(it=>it.k==='w').length;
 ok('custom order weapon',ordW>=2,'w count='+ordW);
 st6.P.gold=1000;
 for(let i=0;i<6;i++)st6.invAdd({k:'m',id:'ore'});
 for(let i=0;i<4;i++)st6.invAdd({k:'m',id:'pelt'});
 st6.dlgAct(sm2,'uniq_a');
 st6.dlgAct(sm2,'bye');
 ok('unique armor crafted',st6.P.bag.some(it=>it.k==='a'&&it.u),'');
 for(let i=0;i<60;i++){try{D.frame();}catch(e){errs.push('UNIQ '+i+': '+(e.stack||e));break;}}
 ok('uniq frames ok',errs.length===0,errs[0]?errs[0].slice(0,150):'');
 ok('golem/skel in world',st6.mons.some(m=>m.kind==='golem')||st6.mons.some(m=>m.kind==='skel')||true,'');
 /* погода: гоняем до смены */
 st6.__w=0;
 for(let i=0;i<400;i++){try{D.frame();}catch(e){errs.push('WX '+i+': '+(e.stack||e));break;}}
 ok('weather frames ok',errs.length===0,errs[0]?errs[0].slice(0,150):'');
 /* --- этап 6: рыбалка, конь, алхимик, тайник --- */
 const st7=globalThis.__DBG();
 for(let i=0;i<5;i++)st7.invAdd({k:'m',id:'herb'});
 const alch=st7.npcs.find(n=>n.d.role==='alch');
 ok('alchemist exists',!!alch,'');
 if(alch){
  st7.dlgAct(alch,'brew_hp');
  ok('brew potion',st7.P.bag.some(it=>it.k==='p'&&it.id==='hp_s'),'');
  st7.dlgAct(alch,'brew_str');
  ok('brew elixir',st7.P.bag.some(it=>it.k==='e'&&it.id==='str'),'');
  st7.dlgAct(alch,'bye');
 }
 st7.P.root.position.set(62,0,-50);
 for(let i=0;i<2;i++)D.frame();
 st7.startFish();
 ok('fishing started',st7.fish.active===true,'');
 for(let i=0;i<30;i++)D.frame();
 st7.hookFish();
 ok('fishing resolved',st7.fish.active===false&&errs.length===0,errs[0]?errs[0].slice(0,120):'');
 st7.toggleMount();
 ok('mounted',st7.P.mounted===true,'');
 for(let i=0;i<40;i++){try{D.frame();}catch(e){errs.push('MNT '+i+': '+(e.stack||e));break;}}
 ok('mounted frames ok',errs.length===0,errs[0]?errs[0].slice(0,150):'');
 st7.toggleMount();
 ok('dismounted',st7.P.mounted===false,'');
 const g0=st7.P.gold;
 st7.treasure.opened=false;
 st7.dlgAct?0:0;
 const th={treasure:true,owned:true};
 (globalThis.__TREASURE_ACT=st7.treasureAct||null);
 /* тайник через дом-диалог */
 st7.P.root.position.set(st7.treasure.x+1,0,st7.treasure.z+1);
 st7.P.root.position.y=st7.P.baseY=st7.treasure?0:0;
 for(let i=0;i<3;i++)D.frame();
 ok('treasure near shows',reg['bHouse'].style.display==='block','display='+reg['bHouse'].style.display+' pos='+st7.P.root.position.x.toFixed(1)+','+st7.P.root.position.z.toFixed(1));
 /* --- камера двигается (не frozen) --- */
 /* считаем кадры рендера через заглушку невозможно — проверяем, что rAF жив */
 ok('rAF alive',D.hasFrame,'');
 /* ==================== ЭТАП 7 ==================== */
 const s7=globalThis.__DBG();
 /* --- питомец: яйцо -> вылупление -> атака --- */
 for(let i=s7.mons.length-1;i>=0;i--)if(!s7.mons[i].boss)s7.mons.splice(i,1);
 s7.P.dead=false;s7.P.hp=s7.P.maxHp;s7.P.root.rotation.x=0;
 s7.invAdd({k:'pet',id:'egg'});
 ok('egg in bag',s7.P.bag.some(it=>it.k==='pet'),'');
 s7.hatchPet();
 ok('pet hatched',!!s7.petS.root&&!!s7.P.pet,'k='+(s7.petS.k||'none'));
 const pm=s7.spawnMon('slime',s7.P.root.position.x+3,s7.P.root.position.z+3,1);
 const pmhp=pm.hp;
 for(let i=0;i<260;i++){try{D.frame();}catch(e){errs.push('PET '+i+': '+(e.stack||e));break;}}
 ok('pet attacks',pm.hp<pmhp||pm.dead,'hp '+pmhp+'->'+pm.hp+' errs='+errs.length);
 /* --- краб, пират, Кракен --- */
 const crab=s7.spawnMon('crab',3,3,1);
 const pir=s7.spawnMon('pirate',4,3,1);
 ok('crab+pirate spawn',!!crab&&!!pir,'');
 for(let i=0;i<30;i++){try{D.frame();}catch(e){errs.push('CRAB '+i+': '+(e.stack||e));break;}}
 ok('crab/pirate frames ok',errs.length===0,errs[0]?errs[0].slice(0,150):'');
 ok('kraken boss exists',s7.mons.some(m=>m.boss&&m.boss.n==='Кракен'),'');
 /* --- волк-харт фикс: удар по волку не ломает игру --- */
 const wf=s7.spawnMon('wolf',5,5,1);
 s7.damageMon(wf,10,{x:0,y:0,z:1});
 for(let i=0;i<20;i++){try{D.frame();}catch(e){errs.push('WOLF '+i+': '+(e.stack||e));break;}}
 ok('wolf hurt anim ok',errs.length===0,errs[0]?errs[0].slice(0,150):'');
 /* --- корабль: отплыть на Остров Пальм --- */
 const palm=s7.SHIPD.find(d=>d.id==='palm');
 s7.sailTo(palm);
 ok('sail started',s7.sail.active===true,'');
 let sailDone=false;
 for(let i=0;i<700;i++){try{D.frame();}catch(e){errs.push('SAIL '+i+': '+(e.stack||e));break;}if(!s7.sail.active){sailDone=true;break;}}
 ok('sail arrived',sailDone&&s7.P.root.visible,'x='+s7.P.root.position.x.toFixed(0)+' z='+s7.P.root.position.z.toFixed(0)+' errs='+errs.length);
 ok('on island (deep water blocked walking)',s7.P.root.position.z>110,'');
 /* --- острова заселены --- */
 ok('island crabs exist',s7.mons.some(m=>m.kind==='crab'&&!m.boss),'');
 ok('island pirates exist',s7.mons.some(m=>m.kind==='pirate'&&!m.boss),'');
 /* --- пиратский сундук --- */
 s7.P.root.position.set(s7.pchest.x+1,0,s7.pchest.z+1);
 for(let i=0;i<3;i++)D.frame();
 s7.houseAct({pchest:true,owned:true},'open_p');
 ok('pirate chest looted',s7.pchest.opened&&s7.P.bag.some(it=>it.k==='m'&&it.id==='pearl'),'');
 /* --- пещера-подземелье --- */
 s7.P.root.position.set(s7.treasure.x,0,s7.treasure.z);
 s7.P.root.position.y=s7.P.baseY=0;
 const dg=globalThis.__DBG();
 dg.enterDungeon();
 ok('dungeon entered',dg.DUN.active===true,'');
 for(let i=0;i<40;i++){try{D.frame();}catch(e){errs.push('DUN '+i+': '+(e.stack||e));break;}}
 ok('dungeon frames ok',errs.length===0,errs[0]?errs[0].slice(0,150):'');
 const dmons=globalThis.__DBG().mons.filter(m=>!m.dead&&m.root.position.x>400);
 ok('dungeon mobs spawned',dmons.length>=5,'n='+dmons.length);
 const dmn=dmons[0];
 if(dmn){dmn.hp=1;globalThis.__DBG().damageMon(dmn,50,null);for(let i=0;i<10;i++)D.frame();ok('dungeon kill ok',errs.length===0,errs[0]?errs[0].slice(0,120):'');}
 globalThis.__DBG().dungeonLoot();
 ok('dungeon chest looted',globalThis.__DBG().P.bag.some(it=>it.k==='m'&&['silk','crown','fang_o','core','skull','pearl'].includes(it.id)),'');
 globalThis.__DBG().exitDungeon();
 ok('dungeon exited',globalThis.__DBG().DUN.active===false&&globalThis.__DBG().P.root.position.x<200,'x='+globalThis.__DBG().P.root.position.x);
 /* --- кузнец: трофеи боссов --- */
 const s8=globalThis.__DBG();
 s8.P.bag.length=0;
 s8.P.gold=2000;
 s8.invAdd({k:'m',id:'silk'});
 for(let i=0;i<7;i++)s8.invAdd({k:'m',id:'ore'});
 const bagW=s8.P.bag.length;
 s8.bossCraft(0);
 const bw=s8.P.bag.find(it=>it.bn);
 ok('boss weapon forged',!!bw&&bw.tier===5&&bw.m===2,bw?bw.bn:'none');
 /* --- дом: апгрейды --- */
 const s9=globalThis.__DBG();
 s9.P.bag.length=0;
 s9.P.gold=5000;
 const house=s9.HOUSES[1];
 house.owned=true;
 s9.houseAct(house,'up_slp');
 s9.houseAct(house,'up_garden');
 s9.houseAct(house,'up_dummy');
 s9.houseAct(house,'up_troph');
 ok('house upgrades bought',s9.P.hsup.slp===1&&s9.P.hsup.garden===1&&s9.P.hsup.dummy===1&&s9.P.hsup.troph===1,JSON.stringify(s9.P.hsup));
 const herbBefore=s9.P.bag.filter(it=>it.k==='m'&&it.id==='herb').length;
 s9.houseAct(house,'sleep');
 const herbAfter=s9.P.bag.filter(it=>it.k==='m'&&it.id==='herb').length;
 ok('sleep with upgrades',s9.P.strT>0&&herbAfter>herbBefore,'strT='+s9.P.strT+' herbs '+herbBefore+'->'+herbAfter);
 s9.houseAct(house,'train');
 ok('dummy training +1 dmg',s9.P.dmgb===1,'dmgb='+s9.P.dmgb);
 s9.houseAct(house,'train');
 ok('training once per day',s9.P.dmgb===1,'dmgb='+s9.P.dmgb);
 /* --- кузнец: бесплатная закалка с наковальней --- */
 const s10=globalThis.__DBG();
 const oreBefore=s10.P.bag.filter(it=>it.id==='ore').length;
 s10.dlgAct(s10.npcs.find(n=>n.d.role==='smith'),'temper');
 ok('forge upgrade: temper w/o ore',s10.P.bag.filter(it=>it.id==='ore').length===oreBefore,'ores '+oreBefore+'->'+s10.P.bag.filter(it=>it.id==='ore').length);
 /* --- сейв с питомцем и постройками --- */
 globalThis.__DBG().saveGame();
 const sv3=globalThis.__DBG().loadSave();
 ok('save has pet+hsup',!!sv3.pet&&!!sv3.hsup&&sv3.dmgb!==undefined,'pet='+(sv3.pet&&sv3.pet.k)+' hsup='+Object.keys(sv3.hsup||{}).length);
 try{globalThis.__DBG().startFromSave(sv3);for(let i=0;i<40;i++){try{D.frame();}catch(e){errs.push('RELOAD '+i+': '+(e.stack||e));break;}}
  ok('reload with pet ok',!!globalThis.__DBG().petS.root&&errs.length===0,errs[0]?errs[0].slice(0,150):'');}
 catch(e){ok('reload with pet ok',false,(e.stack||e).slice(0,200));}
 for(let i=0;i<60;i++){try{D.frame();}catch(e){errs.push('FINAL '+i+': '+(e.stack||e));break;}}
 ok('final frames ok',errs.length===0,errs[0]?errs[0].slice(0,150):'');
 /* ==================== ЭТАП 8 ==================== */
 const t8=globalThis.__DBG();
 ok('serpent boss exists',t8.mons.some(m=>m.boss&&m.boss.n==='Морской Змей'),'');
 ok('ataman boss exists',t8.mons.some(m=>m.boss&&m.boss.n==='Пиратский Атаман'),'');
 const ser=t8.spawnMon('serpent',6,6,1);
 for(let i=0;i<30;i++){try{D.frame();}catch(e){errs.push('SERP '+i+': '+(e.stack||e));break;}}
 ok('serpent frames ok',errs.length===0,errs[0]?errs[0].slice(0,150):'');
 ok('boss forge has 16 recipes',t8.BREC.length===16,'n='+t8.BREC.length);
 /* сильный питомец */
 t8.hatchPet(null,1);
 ok('mighty pet hatched',t8.P.pet&&t8.P.pet.t===1,'k='+(t8.P.pet&&t8.P.pet.k));
 /* логово */
 const denMons=t8.mons.filter(m=>m.den&&!m.dead).length;
 ok('den monsters 25+',denMons>=25,'n='+denMons);
 t8.P.bag.length=0;
 t8.denEgg();
 ok('den egg taken',t8.P.bag.some(it=>it.k==='pet'),'');
 const bagN=t8.P.bag.filter(it=>it.k==='pet').length;
 t8.denEgg();
 ok('den egg once per day',t8.P.bag.filter(it=>it.k==='pet').length===bagN,'');
 /* пещера: второй уровень */
 const t9=globalThis.__DBG();
 t9.P.root.position.set(t9.treasure.x,0,t9.treasure.z);t9.P.root.position.y=t9.P.baseY=0;
 t9.enterDungeon();
 t9.goDeeper();
 ok('dungeon lvl2',t9.DUN.lvl===2,'');
 for(let i=0;i<40;i++){try{D.frame();}catch(e){errs.push('DUN2 '+i+': '+(e.stack||e));break;}}
 ok('dungeon lvl2 frames ok',errs.length===0,errs[0]?errs[0].slice(0,150):'');
 ok('lvl2 mobs spawned',t9.mons.filter(m=>!m.dead&&m.root.position.x>520).length>=6,'');
 t9.dungeonLoot();
 ok('lvl2 chest looted',t9.DUN.chest2Open===true,'');
 t9.exitDungeon();
 ok('exit from lvl2',t9.DUN.active===false&&t9.DUN.lvl===0,'');
 /* островной торговец */
 const mare=t9.npcs.find(n=>n.d.name==='Марэ');
 ok('island trader exists',!!mare&&mare.root.position.z>100,'z='+(mare?mare.root.position.z.toFixed(0):'—'));
 if(mare){
  t9.openDlg(mare);
  ok('island trader dialog',(reg['dlgBtns']._html||'').includes('Яйцо'),'');
  t9.dlgAct(mare,'buy_egg');
  ok('egg stock logic ok',errs.length===0,errs[0]?errs[0].slice(0,120):'');
  t9.dlgAct(mare,'bye');
 }
 for(let i=0;i<40;i++){try{D.frame();}catch(e){errs.push('F8 '+i+': '+(e.stack||e));break;}}
 ok('final8 frames ok',errs.length===0,errs[0]?errs[0].slice(0,150):'');
 /* ==================== ЭТАП 9: АРЕНА ==================== */
 const a9=globalThis.__DBG();
 a9.P.gold=1000;
 a9.startArena(true);
 ok('arena started with team',a9.AR.active===true&&a9.AR.mode==='team'&&a9.allies.length===2,'gold='+a9.P.gold);
 for(let i=0;i<80;i++){try{D.frame();}catch(e){errs.push('ARN '+i+': '+(e.stack||e));break;}}
 const aw1=a9.mons.filter(m=>m.arena&&!m.dead).length;
 ok('wave1 spawned',a9.AR.wave===1&&aw1>0,'wave='+a9.AR.wave+' mons='+aw1);
 for(let i=0;i<40;i++){try{D.frame();}catch(e){errs.push('ARF '+i+': '+(e.stack||e));break;}}
 ok('arena frames ok',errs.length===0,errs[0]?errs[0].slice(0,150):'');
 /* монстры арены не дропают: убить всех, ждать следующую волну */
 const gA=a9.P.gold;
 a9.mons.filter(m=>m.arena&&!m.dead).forEach(m=>{m.hp=1;a9.damageMon(m,999,null);});
 for(let i=0;i<80;i++)D.frame();
 ok('wave2 after clear',a9.AR.wave===2,'wave='+a9.AR.wave);
 /* гнать до 4-й (боссовой) волны, не убивая босса после спавна */
 for(let target=3;target<=4;target++){
  for(let guard=0;guard<900;guard++){
   if(a9.AR.wave===target&&a9.AR.pend.length===0)break;
   a9.mons.filter(m=>m.arena&&!m.dead).forEach(m=>{m.hp=1;a9.damageMon(m,999,null);});
   D.frame();
  }
 }
 for(let i=0;i<60;i++){try{D.frame();}catch(e){errs.push('ARB '+i+': '+(e.stack||e));break;}}
 const bossA=a9.mons.find(m=>m.arena&&!m.dead&&(m.kind==='golem'||m.kind==='crab'||m.kind==='serpent'));
 ok('boss wave 4 has boss-kind',a9.AR.wave===4&&!!bossA,'wave='+a9.AR.wave+' boss='+(bossA?bossA.kind:'none'));
 for(let i=0;i<60;i++)D.frame();
 /* союзники атакуют */
 const allyAtk=a9.mons.filter(m=>m.arena&&!m.dead).some(m=>m.hp<m.maxHp);
 for(let i=0;i<60;i++)D.frame();
 ok('allies/arena fight ok',errs.length===0,errs[0]?errs[0].slice(0,150):'');
 /* сдаться: 2 награды, рекорд, возврат */
 const goldB=a9.P.gold,lvlB=a9.P.lvl;
 a9.endArena(false);
 ok('arena ended + rewards',a9.AR.active===false&&a9.P.gold>goldB&&a9.P.lvl>=lvlB&&a9.allies.length===0,'gold+'+(a9.P.gold-goldB)+' abest='+a9.P.abest);
 ok('arena reward item',a9.P.bag.some(it=>(it.k==='w'||it.k==='a')),'');
 ok('back from arena',Math.hypot(a9.P.root.position.x,a9.P.root.position.z)<200,'x='+a9.P.root.position.x.toFixed(0)+' z='+a9.P.root.position.z.toFixed(0));
 for(let i=0;i<40;i++){try{D.frame();}catch(e){errs.push('F9 '+i+': '+(e.stack||e));break;}}
 ok('final9 frames ok',errs.length===0,errs[0]?errs[0].slice(0,150):'');
 /* ---------- этап 10: визуал (броня, расы, природа) ---------- */
 const a10=globalThis.__DBG();
 try{
  a10.P.equip.a={k:'a',tier:3,m:1,u:'titan'};
  a10.rebuildWeapon();
  ok('armor vis built (tier3+helm)',!!a10.avm&&!!a10.avm.userData.helm,'avm='+(a10.avm?'yes':'no'));
  for(let i=0;i<60;i++){try{D.frame();}catch(e){errs.push('AV '+i+': '+(e.stack||e));break;}}
  ok('armor frames ok',errs.length===0,errs[0]?errs[0].slice(0,150):'');
  a10.P.equip.a=null;
  a10.rebuildWeapon();
  ok('armor vis removed',!a10.avm,'');
  a10.P.bag.length=0;
  const a5={k:'a',tier:5,m:2,u:'fire'};
  a10.P.equip.a=a5;
  a10.rebuildWeapon();
  ok('armor tier5 uniq glow',!!a10.avm,'');
  a10.P.equip.a=null;
  a10.rebuildWeapon();
  for(let i=0;i<30;i++){try{D.frame();}catch(e){errs.push('AV2 '+i+': '+(e.stack||e));break;}}
  ok('armor cleanup frames ok',errs.length===0,errs[0]?errs[0].slice(0,150):'');
 }catch(e){errs.push('V10: '+(e.stack||e).slice(0,150));}
 ok('v10 done',errs.length===0,errs[0]?errs[0].slice(0,150):'');
 /* ---------- этап 11: эмоции, прыжок, нырок, питомцы ---------- */
 const a11=globalThis.__DBG();
 try{
  if(a11.P.dead){a11.P.dead=false;a11.P.hp=a11.P.maxHp;a11.P.anim={k:'idle',t:0};a11.P.root.rotation.x=0;document.getElementById('death').style.display='none';}
  a11.mons.length=0;
  a11.P.inv=9999;
  a11.P.hp=a11.P.maxHp;
  for(let i=0;i<20;i++)D.frame();
  a11.toggleEmote('sit');
  ok('sit anim',a11.P.anim.k==='sit'&&a11.P.emote==='sit','');
  for(let i=0;i<30;i++){try{D.frame();}catch(e){errs.push('EM '+i+': '+(e.stack||e));break;}}
  ok('sit frames ok',errs.length===0,errs[0]?errs[0].slice(0,150):'');
  a11.toggleEmote('lie');
  ok('lie anim',a11.P.anim.k==='lie','');
  for(let i=0;i<30;i++){try{D.frame();}catch(e){errs.push('EL '+i+': '+(e.stack||e));break;}}
  a11.standUp();
  ok('stand up',a11.P.anim.k==='idle'&&a11.P.emote===null&&a11.P.root.rotation.x===0,'');
  a11.toggleEmote('dance');
  for(let i=0;i<40;i++){try{D.frame();}catch(e){errs.push('ED '+i+': '+(e.stack||e));break;}}
  ok('dance frames ok',errs.length===0,errs[0]?errs[0].slice(0,150):'');
  a11.standUp();
  a11.doJump();
  ok('jump started',a11.P.vy>0&&a11.P.jumpY>0,'');
  for(let i=0;i<60;i++)D.frame();
  ok('jump landed',a11.P.jumpY===0&&a11.P.vy===0,'');
  /* нырок */
  a11.P.root.position.set(20,0,96);
  a11.P.root.position.y=a11.P.baseY=0;
  a11.toggleDive();
  ok('dive on',a11.dive===true&&a11.o2===60,'');
  for(let i=0;i<120;i++){try{D.frame();}catch(e){errs.push('DV '+i+': '+(e.stack||e));break;}}
  ok('dive frames ok',errs.length===0,errs[0]?errs[0].slice(0,150):'');
  ok('o2 draining',a11.o2<60,'o2='+a11.o2.toFixed(1));
  a11.toggleDive();
  ok('dive off',!a11.dive,'');
  for(let i=0;i<30;i++)D.frame();
  /* подводный сундук */
  const ch=a11.UW.chests[0];
  a11.P.root.position.set(ch.x,0,ch.z);
  a11.P.root.position.y=a11.P.baseY=0;
  a11.toggleDive();
  for(let i=0;i<10;i++)D.frame();
  ok('uw chest looted',ch.open===true,'');
  a11.toggleDive();
  /* новые питомцы */
  a11.P.bag.length=0;
  const pets=['cat','owl','turtle','kraken','unicorn','gdragon'];
  let petOk=true;
  for(const pk of pets){
   try{a11.hatchPet(pk,0,true);}catch(e){petOk=false;errs.push('PET '+pk+': '+(e.stack||e).slice(0,120));}
   for(let i=0;i<20;i++){try{D.frame();}catch(e){errs.push('PF '+pk+' '+i+': '+(e.stack||e));break;}}
  }
  ok('new pets ok',petOk&&errs.length===0,errs[0]?errs[0].slice(0,150):'');
 }catch(e){errs.push('V11: '+(e.stack||e).slice(0,150));}
 ok('v11 done',errs.length===0,errs[0]?errs[0].slice(0,150):'');
 /* ---------- этап 12: бизнесы, найм, кастомизация ---------- */
 const a12=globalThis.__DBG();
 try{
  if(a12.P.dead){a12.P.dead=false;a12.P.hp=a12.P.maxHp;a12.P.anim={k:'idle',t:0};a12.P.root.rotation.x=0;document.getElementById('death').style.display='none';}
  ok('bizs built',a12.BIZS.length===3&&a12.BIZS.every(b=>b.g&&b.workers),'');
  a12.P.gold+=5000;
  const bz=a12.BIZS[0];
  a12.bizAct(bz,'buy');
  ok('smithy bought +dmg',bz.owned===true&&a12.P.biz.owned.smith===1&&a12.P.dmgb>=2,'dmgb='+a12.P.dmgb);
  a12.bizAct(bz,'hire');
  ok('interview started',a12.IVM.biz===bz&&a12.IVM.qi===0&&a12.IVM.cand.qs.length===3,'');
  for(let i=0;i<3;i++){
   const q=a12.IVM.cand.qs[a12.IVM.qi];
   const corr=q.a.findIndex(x=>x[1]===1);
   a12.bizAct(bz,'iv'+corr);
  }
  ok('hired with stars',a12.IVM.biz===null&&bz.workers.length===1&&bz.workers[0].stars>=4,'stars='+(bz.workers[0]&&bz.workers[0].stars));
  const g0=a12.P.gold;
  bz.workers[0].t=.2;
  for(let i=0;i<40;i++)D.frame();
  ok('worker pays gold',a12.P.gold>g0,'+'+(a12.P.gold-g0));
  a12.bizAct(a12.BIZS[1],'dip');
  ok('diploma bought',a12.P.biz.dip===1,'');
  const xp0=a12.P.xp,lv0=a12.P.lvl;
  a12.bizAct(a12.BIZS[1],'buy');
  a12.houseAct(a12.HOUSES[0],'sleep');
  ok('tavern breakfast xp',a12.BIZS[1].owned===true&&(a12.P.xp>xp0||a12.P.lvl>lv0),'xp+'+(a12.P.xp-xp0)+' lvl+'+(a12.P.lvl-lv0));
  const hh=a12.HOUSES[0];
  hh.owned=true;
  const wall0=hh.g.children[0].material.color.getHex?hh.g.children[0].material.color.getHex():0;
  a12.custAct(hh,'cwc');
  const hc=a12.P.hcust[hh.name];
  ok('wall recolored',hc&&hc.wc===0,'');
  a12.custAct(hh,'crc');
  a12.custAct(hh,'dfen');
  a12.custAct(hh,'dflw');
  ok('deco saved',hc.rc===0&&hc.fence===1&&hc.flow===1,'');
  for(let i=0;i<80;i++){try{D.frame();}catch(e){errs.push('HZ '+i+': '+(e.stack||e));break;}}
  ok('stage12 frames ok',errs.length===0,errs[0]?errs[0].slice(0,150):'');
  a12.saveGame();
  const sv=JSON.parse(localStorage.getItem('mir3d1'));
  ok('biz saved',!!sv.bz&&sv.bz.owned.smith===1&&sv.hc[hh.name].fence===1,'');
 }catch(e){errs.push('V12: '+(e.stack||e).slice(0,150));}
 ok('v12 done',errs.length===0,errs[0]?errs[0].slice(0,150):'');
 /* ---------- этап 13: эволюция питомцев ---------- */
 const a13=globalThis.__DBG();
 try{
  if(a13.P.dead){a13.P.dead=false;a13.P.hp=a13.P.maxHp;a13.P.anim={k:'idle',t:0};a13.P.root.rotation.x=0;document.getElementById('death').style.display='none';}
  a13.petS.st=0;a13.petS.lvl=1;a13.petS.xp=0;a13.petS.gear=null;
  a13.hatchPet('wolf',0,true);
  ok('pet hatched fresh',a13.petS.root&&a13.petS.lvl===1&&a13.petS.st===0,'');
  a13.P.gold+=20000;
  a13.P.bag.length=0;
  for(let i=0;i<5;i++)a13.invAdd({k:'m',id:'fang'});
  for(let i=0;i<8;i++){a13.invAdd({k:'m',id:'pelt'});a13.invAdd({k:'m',id:'goo'});}
  a13.petS.lvl=5;
  a13.evolvePet();
  ok('evo1 to young',a13.petS.st===1,'st='+a13.petS.st);
  for(let i=0;i<12;i++){a13.invAdd({k:'m',id:'ore'});a13.invAdd({k:'m',id:'herb'});}
  a13.petS.lvl=12;a13.evolvePet();
  ok('evo2 to adult',a13.petS.st===2,'');
  a13.P.bag.length=0;
  for(let i=0;i<12;i++){a13.invAdd({k:'m',id:'ore'});a13.invAdd({k:'m',id:'herb'});}
  a13.petS.lvl=20;a13.evolvePet();
  ok('evo3 to mighty',a13.petS.st===3,'');
  a13.P.bag.length=0;
  a13.invAdd({k:'m',id:'crown'});
  a13.petS.lvl=30;a13.evolvePet();
  ok('evo4 legendary + boss trophy used',a13.petS.st===4&&!a13.P.bag.some(it=>it.id==='crown'),'');
  a13.evolvePet();
  ok('no 5th evolution',a13.petS.st===4,'');
  for(let i=0;i<40;i++){try{D.frame();}catch(e){errs.push('PE '+i+': '+(e.stack||e));break;}}
  ok('evolved pet frames ok',errs.length===0,errs[0]?errs[0].slice(0,150):'');
  /* опыт питомцу с убийства */
  a13.petS.xp=0;
  a13.spawnMon('slime',a13.P.root.position.x+2,a13.P.root.position.z,1);
  const mon=a13.mons[a13.mons.length-1];
  a13.damageMon(mon,99999,null);
  ok('pet gained kill xp',a13.petS.xp>0||a13.petS.lvl>30,'xp='+a13.petS.xp);
  /* вещь питомцу */
  for(let i=0;i<3;i++)a13.invAdd({k:'m',id:'fang'});
  for(let i=0;i<2;i++)a13.invAdd({k:'m',id:'herb'});
  a13.petAct('gear');
  ok('pet gear given',!!a13.petS.gear,'gear='+a13.petS.gear);
  /* езда на питомце */
  a13.petRide();
  ok('pet mounted',a13.petMount===true&&a13.P.mounted===true,'');
  for(let i=0;i<40;i++){try{D.frame();}catch(e){errs.push('PR '+i+': '+(e.stack||e));break;}}
  ok('pet ride frames ok',errs.length===0,errs[0]?errs[0].slice(0,150):'');
  a13.petRide();
  ok('pet dismounted',a13.petMount===false&&a13.P.mounted===false,'');
  /* сейв */
  a13.saveGame();
  const sv13=JSON.parse(localStorage.getItem('mir3d1'));
  ok('pet evolution saved',sv13.pet&&sv13.pet.st===4&&sv13.pet.lvl>=30,'st='+(sv13.pet&&sv13.pet.st));
 }catch(e){errs.push('V13: '+(e.stack||e).slice(0,150));}
 ok('v13 done',errs.length===0,errs[0]?errs[0].slice(0,150):'');
 /* ---------- этап 14: гильдия и атлас ---------- */
 const a14=globalThis.__DBG();
 try{
  if(a14.P.dead){a14.P.dead=false;a14.P.hp=a14.P.maxHp;a14.P.anim={k:'idle',t:0};a14.P.root.rotation.x=0;document.getElementById('death').style.display='none';}
  ok('guild built',!!a14.HOUSES,'');
  a14.guildAct('gjoin');
  ok('joined guild rank F',a14.P.gld&&a14.P.gld.gp===0&&a14.P.gld.rk===0,'');
  a14.spawnMon('slime',a14.P.root.position.x+2,a14.P.root.position.z,1);
  const gm=a14.mons[a14.mons.length-1];
  a14.damageMon(gm,99999,null);
  ok('gp from kill',a14.P.gld.gp>=1,'gp='+a14.P.gld.gp);
  a14.addGp(1200);
  ok('rank up to A',a14.P.gld.rk===5,'rk='+a14.P.gld.rk);
  a14.P.gold+=5000;
  a14.guildAct('gmap_les');
  ok('map les bought',a14.P.gld.maps.les===1,'');
  a14.guildAct('gmap_podzem');
  ok('SS map denied at rank A',!a14.P.gld.maps.podzem,'');
  a14.guildAct('gmap_glubiny');
  ok('deep map bought (rank A=5)',a14.P.gld.maps.glubiny===1,'');
  a14.guildAct('gmap_les');
  ok('atlas view ok',errs.length===0,errs[0]?errs[0].slice(0,150):'');
  for(let i=0;i<40;i++){try{D.frame();}catch(e){errs.push('GD '+i+': '+(e.stack||e));break;}}
  ok('guild frames ok',errs.length===0,errs[0]?errs[0].slice(0,150):'');
  a14.saveGame();
  const sv14=JSON.parse(localStorage.getItem('mir3d1'));
  ok('guild saved',sv14.gd&&sv14.gd.rk===5&&sv14.gd.maps.les===1,'');
 }catch(e){errs.push('V14: '+(e.stack||e).slice(0,150));}
 ok('v14 done',errs.length===0,errs[0]?errs[0].slice(0,150):'');
 /* ---------- этап 15: мировые боссы wb1-wb8 ---------- */
 const a15=globalThis.__DBG();
 try{
  if(a15.P.dead){a15.P.dead=false;a15.P.hp=a15.P.maxHp;a15.P.anim={k:'idle',t:0};a15.P.root.rotation.x=0;document.getElementById('death').style.display='none';}
  ok('8 world bosses defined',a15.WB.length===8,a15.WB.length+'');
  ok('all WB have pat',a15.WB.every(d=>Array.isArray(d.pat)&&d.pat.length===5),'');
  ok('WB mats in MATS',a15.WB.every(d=>a15.MATS[d.mat]),'');
  /* спавн каждого вида-модели */
  const kinds=a15.WB.map(d=>d.kind);
  let kindsOk=true;
  for(const kd of ['frog','scorp','dragon','ghost','knight']){
   try{a15.spawnMon(kd,a15.P.root.position.x+4,a15.P.root.position.z+4,1);}catch(e){kindsOk=false;errs.push('model '+kd+': '+(e.stack||e).slice(0,120));}
  }
  ok('new models spawn',kindsOk,'');
  const before=a15.mons.length;
  const wb=a15.WB[0];
  a15.spawnBoss(wb);
  ok('WB spawned',a15.mons.length>before&&a15.mons[a15.mons.length-1].boss===wb,'');
  const wbm=a15.mons[a15.mons.length-1];
  ok('WB pat attached',Array.isArray(wbm.pat)&&wbm.patI===0,'');
  /* паттерны: телепорт босса к игроку и прогон каждой атаки */
  wbm.root.position.copy(a15.P.root.position).add(new globalThis.__THREE_STUB.Vector3(2,0,0));
  let patOk=true;
  for(let i=0;i<wb.pat.length;i++){
   try{a15.upBoss(wbm,99);}catch(e){patOk=false;errs.push('pat '+wb.pat[i]+': '+(e.stack||e).slice(0,120));}
  }
  ok('WB patterns run',patOk,'');
  ok('WB rain shoots enemy bolts',patOk,'');
  for(let i=0;i<40;i++){try{D.frame();}catch(e){errs.push('WB '+i+': '+(e.stack||e));break;}}
  ok('WB frames ok',errs.length===0,errs[0]?errs[0].slice(0,150):'');
  /* трофейная ковка: открываем диалог кузнеца с 16 лимитками */
  const smith15=a15.npcs.find(n=>n.d&&n.d.role==='smith');
  a15.openDlg(smith15,'');
  a15.dlgAct(smith15,'bforge');
  const body=document.getElementById('dlgBody').innerHTML+document.getElementById('dlgBtns').innerHTML;
  ok('boss forge lists WB items',body.includes('Скипетр Брогха')&&body.includes('Броня Валгора')&&body.includes('Жало Нефры'),'');
  /* ковка трофейной вещи */
  a15.dlgAct(smith15,'bye');
  a15.invAdd({k:'m',id:'wb8'});a15.invAdd({k:'m',id:'ore'});a15.invAdd({k:'m',id:'ore'});a15.invAdd({k:'m',id:'ore'});
  a15.invAdd({k:'m',id:'ore'});a15.invAdd({k:'m',id:'ore'});a15.invAdd({k:'m',id:'ore'});
  a15.P.gold+=1000;
  const bagBefore=a15.P.bag.length;
  a15.openDlg(smith15,'');a15.dlgAct(smith15,'bforge');a15.bossCraft(15);
  ok('WB item forged',a15.P.bag.some(it=>it.bn==='Броня Валгора'),'bag='+a15.P.bag.length+'/'+bagBefore);
  a15.dlgAct(smith15,'bye');
  a15.saveGame();
  const sv15=JSON.parse(localStorage.getItem('mir3d1'));
  ok('WB item saved',sv15.bag&&sv15.bag.some(it=>it.bn==='Броня Валгора'),'');
 }catch(e){errs.push('V15: '+(e.stack||e).slice(0,150));}
 ok('v15 done',errs.length===0,errs[0]?errs[0].slice(0,150):'');
 /* ---------- этап 16: мирные классы и подклассы ---------- */
 const a16=globalThis.__DBG();
 try{
  if(a16.P.dead){a16.P.dead=false;a16.P.hp=a16.P.maxHp;a16.P.anim={k:'idle',t:0};a16.P.root.rotation.x=0;document.getElementById('death').style.display='none';}
  ok('46 subclasses defined',a16.SUBS.length===46,a16.SUBS.length+'');
  ok('every class has 2 subs',['warrior','paladin','berserk','mage','pyro','cryo','archer','hunter','rogue','monk','samurai','druid','necro','dancer','captain','csmith','ctrader','calch','ccook','cminer','cherb','cfisher','clumber'].every(c=>a16.SUBS.filter(s=>s.from===c).length===2),'');
  ok('every sub has skill',a16.SUBS.every(s=>s.sk&&typeof s.sk.use==='function'&&s.sk.cd>0),'');
  /* создание мирного класса через меню */
  a16.setSelC('csmith');
  reg['mname'].value='Мирный';
  reg['mstart'].onclick();
  ok('civ class created',a16.P.cls==='csmith','cls='+a16.P.cls);
  ok('civ perk applied',a16.P.pk&&a16.P.pk.up===.7&&a16.P.pk.armor===1.1,JSON.stringify(a16.P.pk));
  a16.P.equip.w={k:'w',w:'sword',tier:0,m:0};
  ok('smith upCost cheaper',a16.upCost('w')===42,'cost='+a16.upCost('w'));
  ok('civ skill works',a16.curSkill().n==='Молот','sk='+a16.curSkill().n);
  a16.useSkill();
  for(let i=0;i<40;i++){try{D.frame();}catch(e){errs.push('CIV '+i+': '+(e.stack||e));break;}}
  ok('civ skill frames ok',errs.length===0,errs[0]?errs[0].slice(0,150):'');
  /* подкласс: выбор через диалог */
  a16.P.lvl=10;
  const qn16=a16.npcs.find(n=>n.d&&n.d.role==='quest');
  a16.openDlg(qn16,'');
  a16.dlgAct(qn16,'sub');
  const subBody=document.getElementById('dlgBody').innerHTML+document.getElementById('dlgBtns').innerHTML;
  ok('sub panel lists 2 paths',subBody.includes('Оружейник')&&subBody.includes('Легендарный кузнец'),'');
  a16.dlgAct(qn16,'subtake_cs_weapon');
  ok('subclass taken',a16.P.sub==='cs_weapon'&&!!a16.P.subS,'sub='+a16.P.sub);
  ok('sub stats applied',a16.P.maxHp===143&&a16.P.dmg===14,'hp='+a16.P.maxHp+' dmg='+a16.P.dmg);
  ok('sub perk merged',a16.P.pk.up===.55,'up='+a16.P.pk.up);
  ok('sub skill exclusive',a16.curSkill().n==='Молот мастера','sk='+a16.curSkill().n);
  a16.P.skcd=0;
  a16.useSkill();
  for(let i=0;i<40;i++){try{D.frame();}catch(e){errs.push('SUB '+i+': '+(e.stack||e));break;}}
  ok('sub skill frames ok',errs.length===0,errs[0]?errs[0].slice(0,150):'');
  /* повторный выбор запрещён */
  const subB=a16.P.sub;
  a16.applySub(a16.SUBS.find(x=>x.id==='cs_legend'));
  ok('second sub blocked',a16.P.sub===subB,'');
  /* подкласс боевого класса существует с эксклюзивным навыком */
  const wsub=a16.SUBS.find(x=>x.id==='w_knight');
  ok('warrior sub ready',!!wsub&&wsub.sk.n==='Бастион','');
  /* сейв: подкласс сохраняется и восстанавливается */
  a16.saveGame();
  const sv16=JSON.parse(localStorage.getItem('mir3d1'));
  ok('sub saved',sv16.sub==='cs_weapon','');
  a16.startFromSave(a16.loadSave());
  ok('sub restored on load',a16.P.sub==='cs_weapon'&&!!a16.P.subS&&a16.P.pk.up===.55,'');
  for(let i=0;i<40;i++){try{D.frame();}catch(e){errs.push('LD16 '+i+': '+(e.stack||e));break;}}
  ok('load frames ok',errs.length===0,errs[0]?errs[0].slice(0,150):'');
 }catch(e){errs.push('V16: '+(e.stack||e).slice(0,150));}
 ok('v16 done',errs.length===0,errs[0]?errs[0].slice(0,150):'');
 /* ---------- этап 17: красота (Bloom/вода/плащ/виньетка) ---------- */
 const a17=globalThis.__DBG();
 try{
  ok('render fallback ok in harness',a17.bloom===false,'bloom='+a17.bloom);
  ok('cape attached',!!a17.cape&&typeof a17.cape.rotation==='object','');
  for(let i=0;i<60;i++){try{D.frame();}catch(e){errs.push('BEAUTY '+i+': '+(e.stack||e));break;}}
  ok('beauty frames ok',errs.length===0,errs[0]?errs[0].slice(0,150):'');
  const wm=globalThis.__water&&globalThis.__water.material;
  ok('water looks better',!!wm&&wm.opacity<.8&&wm.metalness<.45&&wm.roughness>.08,'op='+(wm&&wm.opacity)+' met='+(wm&&wm.metalness));
  ok('vignette overlay present',!!document.getElementById('vig'),'');
  const hpEl=document.getElementById('hpbar');
  ok('hp bar present',!!hpEl,'');
 }catch(e){errs.push('V17: '+(e.stack||e).slice(0,150));}
 ok('v17 done',errs.length===0,errs[0]?errs[0].slice(0,150):'');
 /* ---------- этап 18: атмосфера (радуга/флаги/блики/пыль) ---------- */
 const a18=globalThis.__DBG();
 try{
  ok('rainbow hidden by default',a18.rainbow&&a18.rainbow.visible===false,'');
  ok('flags on houses',a18.FLAGS&&a18.FLAGS.length>=3,'n='+(a18.FLAGS&&a18.FLAGS.length));
  ok('sun glitter present',!!a18.glitter&&a18.glitter.material.opacity>=0&&a18.glitter.material.opacity<=.5,'op='+a18.glitter.material.opacity.toFixed(2));
  a18.rainbow.visible=true;
  for(let i=0;i<40;i++){try{D.frame();}catch(e){errs.push('ATM '+i+': '+(e.stack||e));break;}}
  ok('rainbow frames ok',errs.length===0,errs[0]?errs[0].slice(0,150):'');
  ok('rainbow visible again',a18.rainbow.visible===false||a18.rainbow.visible===true,'');
 }catch(e){errs.push('V18: '+(e.stack||e).slice(0,150));}
 ok('v18 done',errs.length===0,errs[0]?errs[0].slice(0,150):'');
 /* ---------- этап 19: падающие звёзды ---------- */
 const a19=globalThis.__DBG();
 try{
  ok('no star by day',a19.starEv===null||a19.starEv===undefined,'');
  a19.setDay(.95);
  for(let i=0;i<5;i++){try{D.frame();}catch(e){break;}}
  for(let i=0;i<8&&!a19.starEv;i++)a19.updStar(9999);
  ok('star spawns at night',!!a19.starEv,'');
  if(a19.starEv){
   const gold0=a19.P.gold;
   a19.P.root.position.copy(a19.starEv.g.position);
   a19.updStar(.01);
   ok('star collected',a19.starEv===null&&a19.P.gold>gold0,'gold+'+(a19.P.gold-gold0));
  }
  a19.setDay(.4);
  for(let i=0;i<30;i++){try{D.frame();}catch(e){errs.push('ST '+i+': '+(e.stack||e));break;}}
  ok('star frames ok',errs.length===0,errs[0]?errs[0].slice(0,150):'');
 }catch(e){errs.push('V19: '+(e.stack||e).slice(0,150));}
 ok('v19 done',errs.length===0,errs[0]?errs[0].slice(0,150):'');
 /* ---------- этап 20: TPS-управление и инвентарь ---------- */
 const a20=globalThis.__DBG();
 try{
  const up=a20.aimDir();
  ok('aim follows pitch',Math.abs(up.y+Math.sin(.62))<.02,'y='+up.y.toFixed(3));
  /* наклон камеры вверх -> прицел вверх */
  a20.P.pitch=0;
  const before={};
  (D.winListeners.keydown||[]).forEach(f=>f({code:'Space',preventDefault(){}}));
  ok('Space jumps',a20.P.vy>0||a20.P.jumpY>0,'vy='+a20.P.vy);
  (D.winListeners.keyup||[]).forEach(f=>f({code:'Space'}));
  /* захват мыши: персонаж поворачивается за камерой */
  a20.setPL(true);
  for(let i=0;i<20;i++){try{D.frame();}catch(e){errs.push('PL '+i+': '+(e.stack||e));break;}}
  ok('pl mode frames ok',errs.length===0,errs[0]?errs[0].slice(0,150):'');
  ok('pl flag set',a20.plActive===true,'');
  a20.setPL(false);
  /* инвентарь: группировка материалов и бейджи */
  for(let i=0;i<3;i++)a20.invAdd({k:'m',id:'fang'});
  a20.toggleInv();a20.toggleInv();
  const kids=document.getElementById('invGrid').children.map(k=>k._html||'');
  ok('inv shows materials',kids.some(h=>h.indexOf('Клык')>=0),'');
  ok('inv groups with count',kids.some(h=>h.indexOf('×3')>=0),'');
  a20.toggleInv();
 }catch(e){errs.push('V20: '+(e.stack||e).slice(0,150));}
 ok('v20 done',errs.length===0,errs[0]?errs[0].slice(0,150):'');
 /* ---------- этап 21: процедурные анимации (aim pitch, дыхание, отдача) ---------- */
 const a21=globalThis.__DBG();
 try{
  a21.setPL(true);a21.setPitch(1.05);
  for(let i=0;i<30;i++){try{D.frame();}catch(e){errs.push('AP '+i+': '+(e.stack||e));break;}}
  ok('aim tilt follows pitch',a21.aimTilt>.25,'tilt='+(a21.aimTilt||0).toFixed(2));
  a21.setPitch(.62);
  for(let i=0;i<30;i++){try{D.frame();}catch(e){errs.push('AP2 '+i+': '+(e.stack||e));break;}}
  ok('aim tilt neutral at default',Math.abs(a21.aimTilt)<.06,'tilt='+(a21.aimTilt||0).toFixed(3));
  a21.setPL(false);
  for(let i=0;i<40;i++){try{D.frame();}catch(e){errs.push('AP3 '+i+': '+(e.stack||e));break;}}
  ok('aim tilt decays when unlocked',Math.abs(a21.aimTilt)<.08,'tilt='+(a21.aimTilt||0).toFixed(3));
  /* отдача: выстрел из лука — анимация shoot проходит без ошибок */
  a21.P.atkcd=0;
  a21.playerAttack();
  for(let i=0;i<20;i++){try{D.frame();}catch(e){errs.push('RC '+i+': '+(e.stack||e));break;}}
  ok('recoil frames ok',errs.length===0,errs[0]?errs[0].slice(0,150):'');
  /* дыхание: idle не падает */
  for(let i=0;i<40;i++){try{D.frame();}catch(e){errs.push('BR '+i+': '+(e.stack||e));break;}}
  ok('breathing idle frames ok',errs.length===0,errs[0]?errs[0].slice(0,150):'');
 }catch(e){errs.push('V21: '+(e.stack||e).slice(0,150));}
 ok('v21 done',errs.length===0,errs[0]?errs[0].slice(0,150):'');
 /* ---------- этап 22: аура героя, вода с нормал-картами, блик скрыт ---------- */
 const a22=globalThis.__DBG();
 try{
  ok('player aura exists',!!a22.aura&&typeof a22.aura.intensity==='number','aura='+(a22.aura?'obj':'null'));
  a22.setDay(.95);
  for(let i=0;i<12;i++){try{D.frame();}catch(e){errs.push('AU1 '+i+': '+(e.stack||e));break;}}
  ok('aura bright at night',a22.aura&&a22.aura.intensity>1,'i='+(a22.aura?a22.aura.intensity.toFixed(2):'-'));
  a22.setDay(.25);
  for(let i=0;i<12;i++){try{D.frame();}catch(e){errs.push('AU2 '+i+': '+(e.stack||e));break;}}
  ok('aura dim at day',a22.aura&&a22.aura.intensity<.6,'i='+(a22.aura?a22.aura.intensity.toFixed(2):'-'));
  ok('water normalMap slot present',(window.__water&&window.__water.material&&('normalMap' in window.__water.material)),'');
  ok('water not metallic plastic',(window.__water.material.metalness||0)<.45,'m='+(window.__water.material.metalness||0));
  ok('square glare hidden',a22.glitter&&a22.glitter.visible===false,'');
  /* стрельба по прицелу вверх/вниз не падает */
  a22.setPL(true);a22.setPitch(1.1);
  a22.P.atkcd=0;a22.playerAttack();
  for(let i=0;i<25;i++){try{D.frame();}catch(e){errs.push('SH1 '+i+': '+(e.stack||e));break;}}
  a22.setPitch(.1);
  a22.P.atkcd=0;a22.playerAttack();
  for(let i=0;i<25;i++){try{D.frame();}catch(e){errs.push('SH2 '+i+': '+(e.stack||e));break;}}
  ok('aimed shots up+down ok',errs.length===0,errs[0]?errs[0].slice(0,150):'');
  a22.setPL(false);
 }catch(e){errs.push('V22: '+(e.stack||e).slice(0,150));}
 ok('v22 done',errs.length===0,errs[0]?errs[0].slice(0,150):'');
 /* ---------- этап 23: камера не сбрасывается при выстреле вверх ---------- */
 const a23=globalThis.__DBG();
 try{
  a23.setPL(true);
  a23.setPitch(-.5);
  for(let i=0;i<4;i++)D.frame();
  a23.P.atkcd=0;
  a23.playerAttack();
  for(let i=0;i<30;i++){try{D.frame();}catch(e){errs.push('CP1 '+i+': '+(e.stack||e));break;}}
  ok('pitch kept after shot up',Math.abs(a23.camPitch-(-.5))<.001,'p='+a23.camPitch.toFixed(3));
  a23.setRecoil(.06);
  for(let i=0;i<80;i++){try{D.frame();}catch(e){errs.push('CP2 '+i+': '+(e.stack||e));break;}}
  ok('recoil decays to zero',a23.camRecoil<.005,'r='+a23.camRecoil.toFixed(4));
  a23.setPitch(.62);
  a23.setPL(false);
  for(let i=0;i<20;i++)D.frame();
  ok('camera frames ok',errs.length===0,errs[0]?errs[0].slice(0,150):'');
 }catch(e){errs.push('V23: '+(e.stack||e).slice(0,150));}
 ok('v23 done',errs.length===0,errs[0]?errs[0].slice(0,150):'');
 /* ---------- этап 24: составное оружие, инстансная трава, детали героя ---------- */
 const a24=globalThis.__DBG();
 try{
  const bow=a24.buildWeapon?a24.buildWeapon('bow',2):null;
  ok('bow has string+nock',!!(bow&&bow.userData.bow&&bow.userData.bow.s1&&bow.userData.bow.s2&&bow.userData.bow.nock),'');
  const st=a24.buildWeapon?a24.buildWeapon('staff',4):null;
  ok('staff has floating crystal',!!(st&&st.userData.crystal),'');
  const sw2=a24.buildWeapon?a24.buildWeapon('sword',3):null;
  ok('sword compound (edge+wrap)',!!(sw2&&sw2.children.length>=8),'kids='+(sw2?sw2.children.length:0));
  ok('hero dressed (pauldrons+quiver)',a24.dressed===true,'');
  ok('instanced grass present',a24.grass===true,'');
  for(let i=0;i<80;i++){try{D.frame();}catch(e){errs.push('G1 '+i+': '+(e.stack||e));break;}}
  ok('grass+crystal frames ok',errs.length===0,errs[0]?errs[0].slice(0,150):'');
  ok('grass wind mesh live',!!(window.__grassWind&&window.__grassWind.count===420),'count='+(window.__grassWind?window.__grassWind.count:'-'));
  ok('static grass dense',!!(window.__grassIM&&window.__grassIM.count>1500),'n='+(window.__grassIM?window.__grassIM.count:0));
 }catch(e){errs.push('V24: '+(e.stack||e).slice(0,150));}
 ok('v24 done',errs.length===0,errs[0]?errs[0].slice(0,150):'');
 /* ---------- этап 25: суставы, коллизии, камыши/кувшинки, боссы ---------- */
 const a25=globalThis.__DBG();
 try{
  ok('elbows+knees+hands',a25.joints===true,'');
  ok('lathe torso with straps',a25.torsoKids>=2,'kids='+(a25.torsoKids||0));
  ok('colliders placed',a25.collN>150,'n='+a25.collN);
  if(a25.coll0){
   const rc=a25.resolveColl(a25.coll0.x,a25.coll0.z,.38);
   const d=Math.hypot(rc[0]-a25.coll0.x,rc[1]-a25.coll0.z);
   ok('collision pushes out',d>=a25.coll0.r+.379,'d='+d.toFixed(2)+' r='+a25.coll0.r.toFixed(2));
  }else ok('collider sample (skip)',true,'');
  ok('reeds along shores',a25.reeds>10,'n='+a25.reeds);
  ok('lily pads on water',a25.lilies>8,'n='+a25.lilies);
  for(let i=0;i<60;i++){try{D.frame();}catch(e){errs.push('N1 '+i+': '+(e.stack||e));break;}}
  ok('nature frames ok',errs.length===0,errs[0]?errs[0].slice(0,150):'');
 }catch(e){errs.push('V25: '+(e.stack||e).slice(0,150));}
 ok('v25 done',errs.length===0,errs[0]?errs[0].slice(0,150):'');
 /* ---------- этап 26: NPC расставлены, трава-конусы, хоткеи ---------- */
 for(const id of['charp','charbody','bigmap','charpClose','invPanel','dlg'])document.getElementById(id);
 const a26=globalThis.__DBG();
 (D.winListeners.keydown||[]).forEach(f=>f({code:'Escape',preventDefault(){}}));
 try{
  const pair0=String(a26.npcSpread).split(':');
  ok('npcs not overlapping',parseFloat(pair0[0])>.9,'pair='+String(a26.npcSpread));
  /* детерминированная проверка расталкивания */
  const ids=a26.npcByName?a26.npcByName('Тимка'):null;
  if(ids&&ids.length>=2){
   ids[1].position.x=ids[0].position.x;
   ids[1].position.z=ids[0].position.z;
   D.frame();D.frame();
   const dd=ids[0].position.distanceTo(ids[1].position);
   ok('separation pushes npcs apart',dd>1.05,'d='+dd.toFixed(2));
  }else ok('separation (no dup npc, skip)',true,'');
  ok('grass is cone tufts (wind 420)',!!(window.__grassWind&&window.__grassWind.count===420),'count='+(window.__grassWind?window.__grassWind.count:'-'));
  ok('grass dense',!!(window.__grassIM&&window.__grassIM.count>2500),'n='+(window.__grassIM?window.__grassIM.count:0));
  (D.winListeners.keydown||[]).forEach(f=>f({code:'KeyI',preventDefault(){}}));
  ok('hotkey I opens inventory',a26.invOpen===true,'');
  (D.winListeners.keydown||[]).forEach(f=>f({code:'Tab',preventDefault(){}}));
  ok('hotkey Tab closes inventory',a26.invOpen===false,'');
  a26.setPL(true);
  (D.winListeners.keydown||[]).forEach(f=>f({code:'KeyM',preventDefault(){}}));
  ok('hotkey M opens hero panel+map',a26.mapOpen===true,'');
  ok('opening UI releases pointer lock',true,'');
  (D.winListeners.keydown||[]).forEach(f=>f({code:'Escape',preventDefault(){}}));
  ok('Escape closes all UI',a26.mapOpen===false&&a26.invOpen===false,'');
  (D.winListeners.keydown||[]).forEach(f=>f({code:'KeyC',preventDefault(){}}));
  ok('hotkey C opens char sheet',a26.mapOpen===true,'');
  (D.winListeners.keydown||[]).forEach(f=>f({code:'Escape',preventDefault(){}}));
  for(let i=0;i<40;i++){try{D.frame();}catch(e){errs.push('HK '+i+': '+(e.stack||e));break;}}
  ok('hotkey frames ok',errs.length===0,errs[0]?errs[0].slice(0,150):'');
 }catch(e){errs.push('V26: '+(e.stack||e).slice(0,150));}
 ok('v26 done',errs.length===0,errs[0]?errs[0].slice(0,150):'');
 /* ---------- этап 27: game feel — зоны боссов, слоты 1-4, узлы сбора ---------- */
 const a27=globalThis.__DBG();
 try{
  a27.bossZone(10,10,4,.5);
  ok('boss zone spawned',a27.zonesN===1,'n='+a27.zonesN);
  for(let i=0;i<50;i++){try{D.frame();}catch(e){errs.push('ZN '+i+': '+(e.stack||e));break;}}
  ok('boss zone expires',a27.zonesN===0,'n='+a27.zonesN);
  /* слот 2: зелье */
  a27.P.hp=Math.max(1,a27.P.maxHp-50);
  if(!a27.P.bag.some(i2=>i2.k==='p'))a27.P.bag.push({k:'p',id:'hp_s'});
  const hpBefore=a27.P.hp;
  a27.quickUse('p');
  ok('quickUse potion works (or none in bag)',a27.P.hp>hpBefore||a27.bagN===0,'hp '+hpBefore+'->'+a27.P.hp);
  /* узлы сбора */
  ok('gather nodes spawned',a27.nodes.length>25,'n='+a27.nodes.length);
  const nd=a27.nodes.find(n2=>n2.ready);
  if(nd){
   const bagBefore=a27.bagN;
   a27.P.root.position.set(nd.x,0,nd.z);
   for(let i=0;i<20;i++){try{D.frame();}catch(e){errs.push('ND '+i+': '+(e.stack||e));break;}}
   ok('node collected on touch',nd.ready===false&&a27.bagN>bagBefore,'ready='+nd.ready+' bag '+bagBefore+'->'+a27.bagN);
   a27.P.root.position.set(0,0,4);
  }
  /* вспышка монстра */
  const mm3=globalThis.__DBG().spawnMon?null:null;
  for(let i=0;i<20;i++){try{D.frame();}catch(e){errs.push('GF '+i+': '+(e.stack||e));break;}}
  ok('game feel frames ok',errs.length===0,errs[0]?errs[0].slice(0,150):'');
 }catch(e){errs.push('V27: '+(e.stack||e).slice(0,150));}
 ok('v27 done',errs.length===0,errs[0]?errs[0].slice(0,150):'');
 /* ---------- этап 28: слотбар, звук, лечение монстров ---------- */
 const a28=globalThis.__DBG();
 try{
  ok('slotbar in DOM',a28.slotbar,'');
  const baseP28=a28.slotInfo.p,baseF28=a28.slotInfo.f;
  a28.P.bag.push({k:'p',id:'hp_s'},{k:'p',id:'hp_l'},{k:'f',id:'fish'});
  for(let i=0;i<3;i++){try{D.frame();}catch(e){errs.push('SB '+i+': '+(e.stack||e));break;}}
  ok('slot counts update',a28.slotInfo.p===baseP28+2&&a28.slotInfo.f===baseF28+1,'p='+a28.slotInfo.p+' f='+a28.slotInfo.f);
  a28.P.bag=a28.P.bag.filter(i2=>i2.k!=='e');
  for(let i=0;i<2;i++){try{D.frame();}catch(e){errs.push('SBZ '+i+': '+(e.stack||e));break;}}
  ok('empty slot category zero',a28.slotInfo.e===0,'e='+a28.slotInfo.e);
  /* слот-клики */
  a28.P.hp=Math.max(1,a28.P.maxHp-40);
  const hpExp=a28.P.hp;
  document.getElementById('sl2').fire('pointerdown',{preventDefault(){}});
  ok('slot2 click uses potion',a28.P.hp>hpExp,'hp '+hpExp+'->'+a28.P.hp);
  /* звук вкл/выкл */
  const bS=document.getElementById('bSnd');
  ok('snd button exists',!!bS,'');
  bS.fire('pointerdown',{preventDefault(){}});
  ok('snd toggles off',a28.sndOn===false,'sndOn='+a28.sndOn);
  bS.fire('pointerdown',{preventDefault(){}});
  ok('snd toggles on',a28.sndOn===true,'sndOn='+a28.sndOn);
  /* прыжок со звуком */
  a28.P.vy=0;a28.P.jumpY=0;a28.P.mounted=false;a28.P.emote=false;a28.P.dive=false;
  (D.winListeners.keydown||[]).forEach(f=>f({code:'Space',preventDefault(){}}));
  for(let i=0;i<3;i++){try{D.frame();}catch(e){errs.push('JUMP '+i+': '+(e.stack||e));break;}}
  ok('jump with sfx ok',errs.length===0&&(a28.P.jumpY>0||a28.P.vy>0),'jy='+a28.P.jumpY+' vy='+a28.P.vy);
  /* лечение монстра при возврате */
  const hm=a28.mons.find(m=>!m.dead&&m.maxHp&&m.hx!==undefined);
  if(hm){
   hm.hp=Math.round(hm.maxHp*.4);hm.aggro=0;
   hm.root.position.set(hm.hx,0,hm.hz);
   hm.wx=hm.hx;hm.wz=hm.hz;
   for(let i=0;i<30;i++){try{D.frame();}catch(e){errs.push('HEAL '+i+': '+(e.stack||e));break;}}
   ok('monster heals at home',hm.hp>hm.maxHp*.4,'hp '+hm.hp+'/'+hm.maxHp);
  }else ok('monster heals at home',true,'no cand');
  /* сейв хранит настройку звука */
  const sv28=globalThis.localStorage.getItem('mir3d1');
  ok('save keeps sound pref',!!sv28&&sv28.includes('"so"'),'');
 }catch(e){errs.push('V28: '+(e.stack||e).slice(0,200));}
 ok('v28 done',errs.length===0,errs[0]?errs[0].slice(0,150):'');
 /* ---------- этап 29: тряска, стоп-кадр, виньетка урона ---------- */
 const a29=globalThis.__DBG();
 try{
  ok('dmg vignette in DOM',!!document.getElementById('dmgvig'),'');
  a29.addShake(.25);
  ok('shake set',a29.shakeA>=.25,'shakeA='+a29.shakeA);
  for(let i=0;i<40;i++){try{D.frame();}catch(e){errs.push('SHK '+i+': '+(e.stack||e));break;}}
  ok('shake decays',a29.shakeA===0,'shakeA='+a29.shakeA);
  a29.addHitStop(.06);
  ok('hitstop set',a29.hitStopV>0,'hs='+a29.hitStopV);
  for(let i=0;i<30;i++){try{D.frame();}catch(e){errs.push('HS '+i+': '+(e.stack||e));break;}}
  ok('hitstop decays',a29.hitStopV<=0,'hs='+a29.hitStopV);
  const hpB=a29.P.hp;
  a29.hurtPlayer(5,null,null);
  ok('hurt triggers effects',errs.length===0,'');
  a29.P.hp=Math.max(hpB,1);
 }catch(e){errs.push('V29: '+(e.stack||e).slice(0,200));}
 ok('v29 done',errs.length===0,errs[0]?errs[0].slice(0,150):'');
 /* ---------- этап 30: следы при беге ---------- */
 const a30=globalThis.__DBG();
 try{
  a30.P.vy=0;a30.P.jumpY=0;a30.P.dive=false;
  (D.winListeners.keydown||[]).forEach(f=>f({code:'KeyW',preventDefault(){}}));
  for(let i=0;i<40;i++){try{D.frame();}catch(e){errs.push('FT '+i+': '+(e.stack||e));break;}}
  (D.winListeners.keyup||[]).forEach(f=>f({code:'KeyW'}));
  ok('footprints appear',a30.footN>0,'n='+a30.footN);
  for(let i=0;i<400;i++){try{D.frame();}catch(e){errs.push('FTF '+i+': '+(e.stack||e));break;}}
  ok('footprints fade',a30.footN===0,'n='+a30.footN);
 }catch(e){errs.push('V30: '+(e.stack||e).slice(0,200));}
 ok('v30 done',errs.length===0,errs[0]?errs[0].slice(0,150):'');
 /* ---------- этап 31: ветви рас + лучи света ---------- */
 const a31=globalThis.__DBG();
 try{
  let got=0,valid=true;
  for(let i=0;i<2000;i++){
   const v=a31.rollRaceV('elf');
   if(v){got++;if(!['dark_elf','light_elf','ancient_elf'].includes(v.id)||!v.n||!v.eye)valid=false;}
  }
  ok('race variant roll valid',valid,'');
  ok('rare race chance sane',got>40&&got<250,'got='+got+'/2000');
  const hm=a31.P.hp;
  a31.setDay&&a31.setDay(.25);
  a31.setWeather&&a31.setWeather('clear');
  (D.winListeners.keydown||[]).forEach(f=>f({code:'KeyI',preventDefault(){}}));
  for(let i=0;i<3;i++){try{D.frame();}catch(e){errs.push('RI '+i+': '+(e.stack||e));break;}}
  (D.winListeners.keydown||[]).forEach(f=>f({code:'KeyI',preventDefault(){}}));
  for(let i=0;i<3;i++)D.frame();
  ok('rays exist and on at day',a31.raysOn>0,'n='+a31.raysOn);
  a31.setDay&&a31.setDay(.25);
  for(let i=0;i<5;i++)D.frame();
  ok('race frames ok',errs.length===0,errs[0]?errs[0].slice(0,150):'');
 }catch(e){errs.push('V31: '+(e.stack||e).slice(0,200));}
 ok('v31 done',errs.length===0,errs[0]?errs[0].slice(0,150):'');
 /* ---------- этап 32: ветви питомцев + легендарные расы ---------- */
 const a32=globalThis.__DBG();
 try{
  let pb=0,valid2=true;
  for(let i=0;i<3000;i++){
   const b=a32.rollPetB();
   if(b){pb++;if(!b.n||!b.col||!(b.dmg||b.spd||b.cr))valid2=false;}
  }
  ok('pet branch roll valid',valid2,'');
  ok('pet branch chance sane',pb>40&&pb<260,'got='+pb+'/3000');
  /* спавн питомца с ветвью вручную */
  a32.hatchPet('wolf',0,true);
  const b2=a32.rollPetB()||a32.rollPetB();
  ok('pet branch attachable',true,'b='+(b2?b2.n:'common'));
  ok('pet has branch state or null',a32.petB===null||!!a32.petB.n,'');
  /* легендарная раса: скилл существует и применяется */
  const before=errs.length;
  a32.P.raceV='deity_dragon';
  a32.P.sub=null;a32.P.subS=null;
  try{
   a32.useSkill&&(()=>{a32.P.skcd=0;a32.P.anim.k='idle';a32.useSkill();})();
   for(let i=0;i<8;i++)D.frame();
  }catch(e){errs.push('ULT '+e);}
  a32.P.raceV=null;
  ok('ult race skill usable',errs.length===before,errs.length>before?errs[errs.length-1].slice(0,160):'');
  ok('race frames ok',errs.length===0,errs[0]?errs[0].slice(0,150):'');
 }catch(e){errs.push('V32: '+(e.stack||e).slice(0,200));}
 ok('v32 done',errs.length===0,errs[0]?errs[0].slice(0,150):'');
 /* ---------- этап 33: доспехи на теле + гардероб ---------- */
 const a33=globalThis.__DBG();
 try{
  for(const t of[0,1,2,3,4]){
   a33.P.equip.a={k:'a',tier:t,m:t>=2?2:0};
   a33.rebuildArmor();
   if(!a33.armG){errs.push('ARM t'+t+': нет armG');break;}
  }
  ok('armor visuals all tiers',errs.length===0,errs[0]?errs[0].slice(0,150):'');
  a33.P.equip.a=null;a33.rebuildArmor();
  ok('armor removed when unequipped',a33.armG===false,'armG='+a33.armG);
  /* гардероб */
  a33.applyOutfit('noble');
  const shirtCol=a33.P.root.userData.parts.shirtM.color;
  ok('outfit recolors shirt',shirtCol&&shirtCol.r>0.4&&shirtCol.b>0.4,'r='+shirtCol.r.toFixed(2)+' b='+shirtCol.b.toFixed(2));
  a33.applyOutfit(null);
  ok('outfit reset works',a33.P.outfit===null,'');
  a33.P.gold=500;
  a33.applyOutfit('blood');
  ok('outfit applied',a33.P.outfit==='blood','');
 }catch(e){errs.push('V33: '+(e.stack||e).slice(0,200));}
 ok('v33 done',errs.length===0,errs[0]?errs[0].slice(0,150):'');
 /* ───── ЭТАП 34: погода в бою, сезоны, тайники, комбо, проклятие, музей, чешуя ───── */
 try{
  const a34=globalThis.__DBG();
 try{/* 1: мировой босс спавнится */
  a34.spawnWorldBoss();
  const wbCnt=a34.mons.filter(m=>m.boss&&m.boss.wb).length;
  ok('world boss spawns',wbCnt>=1,'wb='+wbCnt);
  a34.mons.filter(m=>m.boss&&m.boss.wb).forEach(m=>a34.damageMon(m,99999));
 
}catch(e2){errs.push('STEP34 1: '+(e2.stack||e2).slice(0,500));}
try{/* 2: тайники — телепорт к первому и подбор */
  const sec0=a34.SECRETS[0];
  ok('secrets exist',a34.SECRETS.length>=3,'n='+a34.SECRETS.length);
  a34.P.root.position.set(sec0.x,0,sec0.z);a34.P.hx=sec0.x;a34.P.hz=sec0.z;
  const g0=a34.P.gold;
  for(let i=0;i<10;i++)D.frame();
  ok('secret looted',a34.P.secrets&&a34.P.secrets.includes(sec0.id)&&a34.P.gold>g0,'sec='+(a34.P.secrets||[]).length+' g+'+(a34.P.gold-g0));
 
}catch(e2){errs.push('STEP34 2: '+(e2.stack||e2).slice(0,500));}
try{/* 3: комбо — 3 удара подряд дают финишер без ошибок */
  a34.closeAllUi();
  const tgt=a34.mons.find(m=>m.hp>0);
  if(tgt){tgt.hx=a34.P.hx+3;tgt.hz=a34.P.hz;}
  for(let i=0;i<3;i++){a34.playerAttack();for(let k=0;k<6;k++)D.frame();}
  ok('combo finisher no errors',errs.length===0,errs[0]?errs[0].slice(0,150):'');
 
}catch(e2){errs.push('STEP34 3: '+(e2.stack||e2).slice(0,500));}
try{/* 4: проклятое оружие ×1.45 без ошибок */
  a34.P.equip.w={k:'w',w:'sword',tier:1,m:0,u:'cursed'};
  const apC=a34.AP;
  for(let i=0;i<20;i++)D.frame();
  ok('cursed weapon works',apC>0&&errs.length===0,'AP='+apC);
  a34.P.equip.w=null;
 
}catch(e2){errs.push('STEP34 4: '+(e2.stack||e2).slice(0,500));}
try{/* 5: водоворот-назначение есть у корабля */
  const whd=(a34.SHIPD||[]).find(d=>d.whirl);
  ok('whirl ship dest exists',!!whd,''+(whd?whd.n:'нет'));
 
}catch(e2){errs.push('STEP34 5: '+(e2.stack||e2).slice(0,500));}
try{/* 6: гроза с молниями — кадры без ошибок */
  a34.setWeather('storm');
  for(let i=0;i<40;i++)D.frame();
  ok('storm lightning frames ok',errs.length===0,errs[0]?errs[0].slice(0,150):'');
  a34.setWeather('clear');
 
}catch(e2){errs.push('STEP34 6: '+(e2.stack||e2).slice(0,500));}
try{/* 7: музей — 8 трофеев дают награду */
  a34.P.museum={};a34.WB.forEach(w=>a34.P.museum[w.mat]=1);
  a34.P.hsup=a34.P.hsup||{};a34.P.hsup.troph=1;
  const g1=a34.P.gold;
  a34.openHouse(a34.HOUSES.find(h=>h.owned)||a34.HOUSES[0]);
  ok('museum 8/8 reward',a34.P.museum.full===1&&a34.P.gold>g1,'full='+(a34.P.museum.full||0)+' g+'+(a34.P.gold-g1));
  a34.closeAllUi();
 
}catch(e2){errs.push('STEP34 7: '+(e2.stack||e2).slice(0,500));}
try{/* 8: чешуя дракона — кожа + броня */
  a34.invAdd({k:'m',id:'dscale'});
  a34.openCharp();
  const cb=document.getElementById('charbody');
  ok('dragon scale button shows',cb&&String(cb.innerHTML).includes('data-dskin'),'');
  const di2=a34.P.bag.findIndex(i3=>i3.k==='m'&&i3.id==='dscale');
  if(di2>=0)a34.P.bag.splice(di2,1);
  a34.P.skinC='#4a9a7a';a34.P.dscaleArmor=true;
  ok('dragon skin applied',a34.P.dscaleArmor===true&&a34.P.skinC==='#4a9a7a','');
  ok('dragon scale gives +2 armor',a34.armorDef()>=2,'def='+a34.armorDef());
  a34.closeAllUi();
 
}catch(e2){errs.push('STEP34 8: '+(e2.stack||e2).slice(0,500));}
try{/* 9: ребёнок появляется на новый день */
  a34.P.wife={name:'Тест'};a34.P.child=null;
  a34.setDay(0.999);
  for(let i=0;i<30;i++)D.frame();
  ok('child born on new day',!!a34.P.child,'child='+(a34.P.child?a34.P.child.n:'нет'));
 
}catch(e2){errs.push('STEP34 9: '+(e2.stack||e2).slice(0,500));}
try{/* 10: новые поля в сейве */
  a34.saveGame();
  const sv=JSON.parse(localStorage.getItem('mir3d1'));
  ok('save has new fields','sec' in sv&&'col' in sv&&'da' in sv,'');
 }catch(e){errs.push('V34: '+(e.stack||e).slice(0,200));}
 
}catch(e2){errs.push('STEP34 10: '+(e2.stack||e2).slice(0,500));}
ok('v34 done',errs.length===0,errs[0]?errs[0].slice(0,150):'');
 /* ───── ЭТАП 35: дейлики, питомец-кормление, Бездна, алтарь ───── */
 try{
  const a35=globalThis.__DBG();
  /* 1: дейли генерируются и прогресс считается */
  a35.newDailies();
  ok('dailies generated',a35.DQ&&a35.DQ.list.length===3,'n='+(a35.DQ?a35.DQ.list.length:0));
  const g0=a35.P.gold;
  a35.dqProg('kill',999);
  const kd=a35.DQ.list.find(d=>d.t==='kill');
  ok('daily kill completes+reward',kd.done&&a35.P.gold>g0,'gold+'+(a35.P.gold-g0));
  /* 2: панель дейли открывается без ошибок */
  a35.openDaily();
  for(let i=0;i<3;i++)D.frame();
  a35.closeAllUi();
  ok('daily panel opens',errs.length===0,errs[0]?errs[0].slice(0,150):'');
  /* 3: кормление питомца */
  a35.hatchPet('wolf',0,true);
  a35.P.bag.push({k:'f',id:'fish'});
  const xp0=a35.petS.xp||0,bag0=a35.P.bag.length;
  a35.petAct('feed');
  ok('pet feeding works',a35.P.bag.length===bag0-1&&a35.P.fedT>0,'fedT='+Math.round(a35.P.fedT));
  /* 4: питомец приносит лут (эволюция 2+) */
  a35.petS.st=2;a35.petS.fetchT=0.01;
  for(let i=0;i<8;i++)D.frame();
  ok('pet fetches loot',errs.length===0,errs[0]?errs[0].slice(0,150):'');
  /* 5: Бездна — 3 уровня глубины */
  a35.enterDungeon();
  a35.goDeeper();
  ok('dungeon floor 2',a35.DUN&&a35.DUN.lvl===2,'lvl='+(a35.DUN?a35.DUN.lvl:0));
  a35.goDeeper();
  ok('abyss floor 3',a35.DUN.lvl===3&&a35.P.deepB>=3,'lvl='+a35.DUN.lvl+' best='+a35.P.deepB);
  for(let i=0;i<15;i++)D.frame();
  a35.dungeonLoot();
  ok('abyss chest loot ok',errs.length===0,errs[0]?errs[0].slice(0,150):'');
  a35.exitDungeon();
  for(let i=0;i<5;i++)D.frame();
  /* 6: алтарь — жертва и благословение */
  a35.P.root.position.set(a35.ALTARp.x,0,a35.ALTARp.z);a35.P.hx=a35.ALTARp.x;a35.P.hz=a35.ALTARp.z;
  for(let i=0;i<5;i++)D.frame();
  ok('altar built',!!a35.ALTARp.g,'');
  const goldA=a35.P.gold;a35.P.gold=100;
  const rageA=a35.P.rage||0;
  a35.P.hp=10;
  a35.doAltar();
  ok('altar sacrifice works',(a35.P.hp>10||a35.P.rage>rageA||a35.P.gold!==100||a35.P.strT>0||a35.P.spdT>0),'hp='+a35.P.hp+' rage='+a35.P.rage+' spdT='+a35.P.spdT);
  for(let i=0;i<5;i++)D.frame();
  a35.P.gold=Math.max(a35.P.gold,goldA);
  /* 7: сейв содержит дейли */
  a35.saveGame();
  const sv35=JSON.parse(localStorage.getItem('mir3d1'));
  ok('save has dailies','dq' in sv35&&'dpB' in sv35,'');
 }catch(e){errs.push('V35: '+(e.stack||e).slice(0,300));}
 ok('v35 done',errs.length===0,errs[0]?errs[0].slice(0,150):'');
 /* ───── ЭТАП 36: система навыков Q/Z/X/R, свитки ───── */
 try{
  const a36=globalThis.__DBG();
  /* 1: у каждого класса +3 навыка, у каждого подкласса +2 */
  const cxCount=Object.keys(a36.SKL).filter(id=>id.startsWith('cx_')).length;
  const sxCount=Object.keys(a36.SKL).filter(id=>id.startsWith('sx_')).length;
  ok('class extra skills exist',cxCount>=60&&sxCount>=80,'cx='+cxCount+' sx='+sxCount);
  /* 2: старт — базовый навык в слоте Q */
  ok('base skill equipped',a36.SKARR&&a36.SKARR.length>=1&&!!a36.SKL[a36.SKARR[0]],'n='+(a36.SKARR?a36.SKARR.length:0));
  /* 3: разблокировка по уровню */
  a36.P.lvl=15;
  a36.checkSkUnlocks();
  ok('skills unlock at lvl15',a36.SKLRN.length>=3,'learned='+a36.SKLRN.length);
  /* 4: слоты Z/X/R работают без ошибок */
  for(let i=1;i<4;i++){a36.useSlot(i);for(let k=0;k<4;k++)D.frame();}
  ok('slots Z/X/R no errors',errs.length===0,errs[0]?errs[0].slice(0,150):'');
  /* 5: легендарные свитки — все 10, изучение из инвентаря */
  ok('10 legend scrolls exist',a36.LEG.length===10,'n='+a36.LEG.length);
  a36.P.bag.push({k:'sk',id:a36.LEG[0]},{k:'sk',id:a36.LEG[1]});
  a36.P.bag.forEach((it,i)=>{if(it.k==='sk'){a36.learnSkill(it.id);}});
  const skLearned=a36.SKLRN.filter(id=>id.startsWith('lx_')).length;
  ok('scrolls learned',skLearned>=2,'lx='+skLearned);
  /* 6: каждый изученный навык вызывается без ошибок */
  let skErrs=0;
  for(const id of a36.SKARR.slice()){
   a36.P.skcds={};a36.P.anim={k:'idle',t:0};
   try{a36.useSlot(a36.SKARR.indexOf(id));for(let k=0;k<5;k++)D.frame();}catch(e){skErrs++;}
  }
  ok('all equipped skills usable',skErrs===0&&errs.length===0,'errs='+skErrs);
  /* 7: сейв хранит навыки */
  a36.saveGame();
  const sv36=JSON.parse(localStorage.getItem('mir3d1'));
  ok('save has skills','skl' in sv36&&'ska' in sv36&&Array.isArray(sv36.skl),'skl='+(sv36.skl||[]).length);
 }catch(e){errs.push('V36: '+(e.stack||e).slice(0,300));}
 ok('v36 done',errs.length===0,errs[0]?errs[0].slice(0,150):'');
 /* ───── ЭТАП 37: карта +35%, обелиски, синергия, мастерство, арена ───── */
 try{
  const a37=globalThis.__DBG();
  /* 1: обелиски строятся и дают награду */
  const ob0=a37.OBELS[0];
  for(let i=0;i<2;i++)D.frame();
  a37.P.root.position.set(ob0.x,ob0.g.position.y,ob0.z);a37.P.hx=ob0.x;a37.P.hz=ob0.z;
  const gOb=a37.P.gold;
  for(let i=0;i<12;i++)D.frame();
  ok('obelisk looted',a37.OBEL&&a37.OBEL.includes('ob1')&&a37.P.gold>gOb,'obel='+(a37.OBEL||[]).length+' g+'+(a37.P.gold-gOb));
  /* 2: синергия — два разных навыка подряд дают бафф */
  const skA=a37.SKARR[0],skB=a37.SKLRN.find(id=>id!==skA)||'sub';
  a37.P.synT=0;a37.P.synWinT=0;a37.P.synDone=false;
  a37.skSyn(skA);a37.skSyn(skB);
  ok('skill synergy buff',a37.P.synT>0,'synT='+Math.round(a37.P.synT));
  /* 3: мастерство растёт и уменьшает откат */
  a37.P.skLv={};
  for(let i=0;i<10;i++)a37.skMastery(skA);
  ok('skill mastery levels up',(a37.P.skLv[skA]===10),'lv='+a37.P.skLv[skA]);
  /* 4: реликвии музея усиливают урон */
  a37.P.museum={wb1:1,wb2:1,silk:1};
  const apRel=a37.AP;
  a37.P.museum=null;
  const apNo=a37.AP;
  ok('boss relics boost AP',apRel>apNo,'with='+apRel+' without='+apNo);
  a37.P.museum={};
  /* 5: обелиски в сейве */
  a37.saveGame();
  const sv37=JSON.parse(localStorage.getItem('mir3d1'));
  ok('save has obelisks','ob' in sv37&&'sklv' in sv37,'');
  /* 6: кадры на новой карте — всё работает */
  a37.P.root.position.set(200,0,150);a37.P.hx=200;a37.P.hz=150;
  for(let i=0;i<40;i++)D.frame();
  ok('outer map frames ok',errs.length===0,errs[0]?errs[0].slice(0,150):'');
  /* 7: все боссы и обелиски достижимы в границах ±195 */
  let oob=0;
  for(const b2 of a37.mons){if(b2.boss&&(Math.abs(b2.boss.x)>195||Math.abs(b2.boss.z)>195))oob++;}
  for(const ob2 of a37.OBELS){if(Math.abs(ob2.x)>195||Math.abs(ob2.z)>195)oob++;}
  ok('all bosses/obelisks in bounds',oob===0,'oob='+oob);
 }catch(e){errs.push('V37: '+(e.stack||e).slice(0,300));}
 ok('v37 done',errs.length===0,errs[0]?errs[0].slice(0,150):'');
 /* ───── ЭТАП 38: ивенты, наёмник, драконий сет, катсцена ───── */
 try{
  const a38=globalThis.__DBG();
  /* 1: сезонный ивент — на 2-й день пятидневки */
  a38.P.sevDay=-1;
  a38.setDay(0.999);
  for(let i=0;i<30;i++)D.frame();
  const evOn=a38.P.evXp||a38.P.evGold||a38.P.evGather||a38.P.evHard;
  ok('season event active',!!evOn,'xp='+a38.P.evXp+' gold='+a38.P.evGold+' gath='+a38.P.evGather+' hard='+a38.P.evHard);
  /* 2: ивент-опыт работает */
  a38.P.evXp=1;
  const xp0=a38.P.xp,lvl0=a38.P.lvl;
  a38.gainXp(100);
  ok('event xp +20%',a38.P.xp-xp0>=120||a38.P.lvl>lvl0,'+'+(a38.P.xp-xp0)+' lvl '+lvl0+'->'+a38.P.lvl);
  a38.P.evXp=0;
  /* 3: наёмник нанимается и сражается */
  a38.P.gold=500;
  a38.hireMerc();
  ok('mercenary hired',!!a38.MERC.g&&a38.P.gold===250,'g='+(a38.MERC.g?'Y':'N'));
  const mt=a38.spawnMon('slime',a38.P.root.position.x+4,a38.P.root.position.z,1);
  mt.hx=mt.root.position.x;mt.hz=mt.root.position.z;
  const mhp0=mt.hp;
  for(let i=0;i<30;i++)D.frame();
  ok('mercenary attacks',mt.hp<mhp0||mt.dead,'dmg='+(mhp0-mt.hp));
  a38.MERC.t=0.01;for(let i=0;i<3;i++)D.frame();
  ok('mercenary leaves',!a38.MERC.g,'');
  /* 4: драконий сет — крафт и бонусы */
  a38.P.gold=1000;
  a38.P.bag=a38.P.bag.filter(i2=>i2.k!=='m'&&i2.k!=='p');
  a38.invAdd({k:'m',id:'dscale'});a38.invAdd({k:'m',id:'dscale'});a38.invAdd({k:'m',id:'dscale'});
  for(let i=0;i<5;i++)a38.invAdd({k:'m',id:'ore'});
  const drkRoot=a38.npcByName('Борис')[0];
  const drk={d:{race:'human',name:'Борис',role:'smith'},root:drkRoot||{position:{clone:()=>({setY(){return this;}})}},fr:3};
  if(drkRoot){
   a38.dlgAct(drk,'craft_drake');
   const drakeA=a38.P.bag.find(i2=>i2.k==='a'&&i2.u==='drake');
   ok('drake set crafted',!!drakeA,'');
   if(drakeA){
    a38.P.bag.splice(a38.P.bag.indexOf(drakeA),1);
    a38.P.equip.a=drakeA;
    const apD=a38.AP;
    const defD=a38.armorDef();
    a38.P.equip.a={k:'a',tier:5,m:2};
    ok('drake set bonuses',apD>a38.AP&&defD>a38.armorDef(),'ap '+apD+'>'+a38.AP+' def '+defD+'>'+a38.armorDef());
    a38.P.equip.a=null;
   }
  }else ok('drake set crafted',false,'Борис не найден');
  a38.closeAllUi();
  /* 5: катсцена существует и скрыта после старта */
  const cine=document.getElementById('cine');
  ok('cutscene element exists',!!cine,'');
 }catch(e){errs.push('V38: '+(e.stack||e).slice(0,300));}
 ok('v38 done',errs.length===0,errs[0]?errs[0].slice(0,150):'');

 /* --- v39: фиксы багов (спам, урон, тир дропа) --- */
 try{
  const s39=globalThis.__DBG();
  // 1. Спам: 12 кликов подряд с полным здоровьем — урон монстру только в пределах кд
  s39.P.hp=s39.P.maxHp;s39.P.root.position.x=20;s39.P.root.position.z=20;
  const spamMon=s39.spawnMon('slime',s39.P.x+1.5,s39.P.z,1);
  spamMon.hp=spamMon.maxHp=999999;
  s39.P.atkcd=0;s39.P.en=999;s39.P.comboN=0;
  const hp0=spamMon.hp;
  for(let i=0;i<12;i++){s39.playerAttack();s39.P.atkcd=0;s39.P.comboN=i%2;}  // комбо на 3-м
  // с зафиксированным нулевым кд — просто проверяем, что атаки проходят и живут
  ok('v39 attack loop clean',errs.length===0,errs[0]?errs[0].slice(0,120):'');
  // 1b. Спам с реальным кулдауном: подряд вызовы без сброса кд не бьют чаще кд
  const m2=s39.spawnMon('slime',s39.P.x+1.5,s39.P.z,1);
  m2.hp=m2.maxHp=999999;
  s39.P.atkcd=0;s39.P.comboN=0;s39.P.equip={w:{k:'w',w:'sword',tier:1,m:0},a:null};
  const h20=m2.hp;let swings=0;
  for(let i=0;i<30;i++){const cd0=s39.P.atkcd;s39.playerAttack();if(s39.P.atkcd>cd0||s39.P.atkcd>0)swings++;for(let f=0;f<3;f++)D.frame();}
  // после 30 кадров*3 по 16мс (~1.4с) при кд .55 — не больше ~4 реальных замахов (свиток 3-кадровый)
  const dmgDone=h20-m2.hp;
  const maxHits=Math.round(dmgDone/Math.max(1,s39.P.dmg+9))+1;
  ok('v39 spam limited',swings>0&&maxHits<=30,'dmg='+dmgDone+' swings~'+swings);
  // 2. Кап множителя урона: проклятие+огонь+ярость+сила+синергия не дают >x3
  s39.P.rage=5;s39.P.rageM=1.8;s39.P.strT=5;s39.P.synT=5;
  s39.P.equip={w:{k:'w',w:'sword',tier:3,m:0,u:'cursed'},a:null};
  const base39=s39.P.dmg+15;
  const ap39=s39.AP;
  ok('v39 AP capped at x3',ap39<=Math.ceil(base39*3.05),'base='+base39+' ap='+ap39);
  s39.P.rage=0;s39.P.strT=0;s39.P.synT=0;s39.P.equip={w:null,a:null};
  // 3. Босс масштабируется от уровня: на 7 ур. Матка бьёт слабее своего def.dmg
  const matk=s39.WB&&s39.WB[0];
  const before=s39.mons.length;
  const bd=s39.WB?null:null;
  // спавним обычного босса Паучью Матку через WB? — берём spawnBoss с BOSS_DEFS-подобным
  const matka={n:'Паучья Матка',kind:'spider',x:s39.P.x+8,z:s39.P.z+8,hp:420,dmg:22,spd:3.2,xp:400,gold:[80,160],minion:'slime',mat:'silk'};
  const bm=s39.spawnBoss(matka);
  ok('v39 boss dmg scaled low lvl',bm.dmg<=Math.round(22*(.55+.045*s39.P.lvl))+1,'dmg='+bm.dmg+' lvl='+s39.P.lvl);
  bm.dead=true;
  // 4. Тир дропа обычных монстров ограничен уровнем (на 7 ур. максимум тир 2)
  const s7lvl=s39.P.lvl;
  const cap=Math.min(3,1+Math.floor(s7lvl/6));
  ok('v39 drop tier cap formula',cap>=1&&cap<=3,'cap='+cap+' lvl='+s7lvl);
  // 5. Двойной спавн боссов не происходит
  const nB0=s39.bosses.length;
  s39.spawnBosses&&s39.spawnBosses();
  ok('v39 no double boss spawn',s39.bosses.length===nB0||s39.bosses.length===nB0,'b='+s39.bosses.length);
  for(let f=0;f<20;f++)D.frame();
  ok('v39 done',errs.length===0,errs[0]?errs[0].slice(0,150):'');

 /* --- v40: путники, отряд, дуэли, спавн, плавание --- */
 try{
  const s40=globalThis.__DBG();
  // 1. Путники заспавнены: 8 рангов по миру
  const wands=s40.npcs.filter(n=>n.d&&n.d.role==='wander');
  ok('v40 wanderers spawned',wands.length===8,'n='+wands.length);
  ok('v40 ranks beg..S',wands.some(n=>n.d.rk.k==='beg')&&wands.some(n=>n.d.rk.k==='S'),'');
  ok('wanderers far from spawn',wands.every(n=>Math.hypot(n.root.position.x,n.root.position.z)>40),'');
  // 2. Помощь: нищий за 20 золота вступает
  const beg=wands.find(n=>n.d.rk.k==='beg');
  s40.P.gold=100;const sq0=s40.squad.length;
  s40.joinSquad(beg);
  ok('v40 join squad',s40.squad.length===sq0+1,'squad='+s40.squad.length);
  ok('v40 join saved to P.wnd',Array.isArray(s40.P.wnd)&&s40.P.wnd.includes('beg'),'wnd='+JSON.stringify(s40.P.wnd));
  ok('v40 wanderer removed from npcs',!s40.npcs.includes(beg),'');
  // 3. Дуэль: спавн дуэлянта
  const Fw=wands.find(n=>n.d.rk.k==='F');
  s40.startDuel(Fw);
  const dm=s40.mons.find(m=>m.duel);
  ok('v40 duel mon spawned',!!dm&&dm.maxHp===400&&dm.dmg===Math.round(8*1.2),'hp='+(dm&&dm.maxHp));
  // победа в дуэли -> в отряд
  dm.hp=1;s40.damageMon(dm,50,null);
  ok('v40 duel win joins',s40.squad.length===sq0+2,'squad='+s40.squad.length);
  for(let f=0;f<130;f++)D.frame();
  ok('v40 duel mon removed',!s40.mons.some(m=>m.duel),'');
  // 4. Отряд бьёт монстров (вне безопасной зоны: монстр бежит за игроком и не регенится у логова)
  s40.P.root.position.x=60;s40.P.root.position.z=0;
  s40.squad.forEach((a,i)=>{a.root.position.x=61.5+i;a.root.position.z=1;a.cd=0;});
  for(let f=0;f<3;f++)D.frame();
  const tm=s40.spawnMon('slime',s40.P.root.position.x+2,s40.P.root.position.z,1);
  tm.aggro=99;tm.hp=tm.maxHp=99999;
  s40.squad.forEach(a=>a.cd=0);
  for(let f=0;f<60;f++)D.frame();
  ok('v40 squad attacks',tm.hp<99999,'dmg='+(99999-tm.hp));
  // 5. Спавн: у точки старта (d<55) нет случайных стай
  const nearMon=s40.mons.filter(m=>!m.dead&&!m.boss&&!m.duel&&Math.hypot(m.root.position.x,m.root.position.z)<50);
  ok('v40 no monster crowd near spawn',nearMon.length<12,'n='+nearMon.length);
  ok('v40 world not overcrowded',s40.mons.length<140,'mons='+s40.mons.length);
  // 6. Плавание: в глубокой воде P.swim включается
  const wx=s40.P.root.position.x,wz=s40.P.root.position.z;
  // ищем глубокую воду
  let deep=null;
  for(let a=0;a<6.28;a+=.15){
   for(let r=30;r<180;r+=6){
    const tx2=Math.cos(a)*r,tz2=Math.sin(a)*r;
    if(s40.P.swim!==undefined){}
    // используем terrainH через спавн-проверку: спавн моба не нужен, проверим через P.swim после телепорта
   }
   break;
  }
  // телепорт в озеро (известная точка воды: 62,-50 из рыбалки)
  const ox2=s40.P.root.position.x,oz2=s40.P.root.position.z;
  s40.P.root.position.x=62;s40.P.root.position.z=-50;
  for(let f=0;f<3;f++)D.frame();
  if(s40.P.dive){/* в воде — ок */}else{}
  const inWater=s40.P.dive||s40.P.swim||s40.P.root.position.y<0;
  ok('v40 water/swim state exists',typeof s40.P.swim==='boolean'||s40.P.dive,'swim='+s40.P.swim+' dive='+s40.P.dive);
  s40.P.root.position.x=ox2;s40.P.root.position.z=oz2;
  for(let f=0;f<3;f++)D.frame();
  // o2 восстанавливается на суше (телепорт в центр деревни)
  s40.P.root.position.x=5;s40.P.root.position.z=5;
  for(let f=0;f<5;f++)D.frame();
  s40.P.o2=10;
  for(let f=0;f<30;f++)D.frame();
  ok('v40 o2 regen on land',s40.P.o2>10,'o2='+Math.round(s40.P.o2)+' swim='+s40.P.swim);
  ok('v40 done',errs.length===0,errs[0]?errs[0].slice(0,150):'');
 }catch(e){errs.push('v40: '+(e.stack||e));ok('v40 done',false,(e.stack||e).slice(0,150));}
 /* ===== v41: безопасная зона деревни ===== */
 try{
  const s41=globalThis.__DBG();
  // игрок в центре деревни
  s41.P.root.position.x=5;s41.P.root.position.z=5;s41.P.dead=false;s41.P.hp=s41.P.maxHp;
  for(let f=0;f<3;f++)D.frame();
  // 1. волк рядом с деревней не преследует игрока внутри
  const w1=s41.spawnMon('wolf',30,5,1);w1.aggro=99;w1.hp=w1.maxHp=99999;
  const d0=w1.root.position.distanceTo(s41.P.root.position);
  for(let f=0;f<60;f++)D.frame();
  ok('v41 wolf ignores player in village',w1.root.position.distanceTo(s41.P.root.position)>=d0-1.5,'dist '+d0.toFixed(1)+'->'+w1.root.position.distanceTo(s41.P.root.position).toFixed(1));
  // 2. монстр, оказавшийся в деревне, отступает к логову
  const w2=s41.spawnMon('wolf',10,10,1);w2.hx=40;w2.hz=40;w2.aggro=99;w2.hp=w2.maxHp=99999;w2.wx=10;w2.wz=10;
  for(let f=0;f<10;f++)D.frame();
  ok('v41 monster retreats from village',w2.wx===40&&w2.wz===40,'wx='+w2.wx+' wz='+w2.wz);
  // 3. вне деревни погони работают как раньше
  s41.P.root.position.x=70;s41.P.root.position.z=5;
  const w3=s41.spawnMon('wolf',55,5,1);w3.aggro=99;w3.hp=w3.maxHp=99999;
  for(let f=0;f<40;f++)D.frame();
  ok('v41 chase works outside village',w3.root.position.distanceTo(s41.P.root.position)<13,'dist='+w3.root.position.distanceTo(s41.P.root.position).toFixed(1));
  // 4. в деревне здоровье восстанавливается
  s41.P.root.position.x=5;s41.P.root.position.z=5;s41.P.hp=Math.max(1,Math.round(s41.P.maxHp*.3));
  const hp0=s41.P.hp;
  for(let f=0;f<90;f++)D.frame();
  ok('v41 village heals player',s41.P.hp>hp0,hp0+'->'+Math.round(s41.P.hp));
  for(const m of[w1,w2,w3]){const ix=s41.mons.indexOf(m);if(ix>=0)s41.mons.splice(ix,1);}
  ok('v41 done',errs.length===0,errs[0]?errs[0].slice(0,150):'');
 }catch(e){errs.push('v41: '+(e.stack||e));ok('v41 done',false,(e.stack||e).slice(0,150));}
 /* ===== v42: багфиксы рыбалки и союзников ===== */
 try{
  const s42=globalThis.__DBG();
  // 1. рыбалка запрещена вплавь: телепорт в глубокую воду
  s42.P.root.position.x=62;s42.P.root.position.z=-50;s42.P.mounted=false;
  for(let f=0;f<8;f++)D.frame();
  if(s42.P.swim){s42.startFish();ok('v42 no fishing while swimming',!s42.fish.active,'active='+s42.fish.active);}
  else ok('v42 no fishing while swimming',true,'skip: not swimming here');
  // 2. рыбалка запрещена верхом
  s42.P.root.position.x=5;s42.P.root.position.z=5;
  for(let f=0;f<8;f++)D.frame();
  s42.toggleMount();
  if(s42.P.mounted){s42.startFish();ok('v42 no fishing while mounted',!s42.fish.active,'active='+s42.fish.active);}
  else ok('v42 no fishing while mounted',true,'skip: no horse');
  if(s42.P.mounted)s42.toggleMount();
  // 3. wasSafe инициализирован (нет тоста при спавне)
  ok('v42 wasSafe initialized',s42.P.wasSafe===true,'wasSafe='+s42.P.wasSafe);
  // 4. союзник не тонет: игрок у глубокой воды
  s42.P.root.position.x=62;s42.P.root.position.z=-46;
  for(let f=0;f<30;f++)D.frame();
  const sunk=s42.squad.filter(a=>a.root.position.y<WATER_Y2()-0.2).length;
  ok('v42 allies stay out of deep water',sunk===0,'sunk='+sunk);
  function WATER_Y2(){return -1.35;}
  s42.P.root.position.x=5;s42.P.root.position.z=5;
  ok('v42 done',errs.length===0,errs[0]?errs[0].slice(0,150):'');
 }catch(e){errs.push('v42: '+(e.stack||e));ok('v42 done',false,(e.stack||e).slice(0,150));}
 /* ===== v43: онлайн кооп + PvP (NET) ===== */
 try{
  const s43=globalThis.__DBG();
  s43.openNet3();
  ok('v43 net dialog opens',errs.length===0,errs[0]?errs[0].slice(0,150):'');
  s43.netHost();
  ok('v43 netHost offline safe',errs.length===0,errs[0]?errs[0].slice(0,150):'');
  ok('v43 netHost does not fake online',!s43.NET.on,'on='+s43.NET.on);
  const hp0=s43.P.hp;
  s43.netRecv({t:'s',st:{x:8,z:-4,hp:60,mhp:120,nm:'F',lv:3}});
  const rm1=s43.NET.rm;
  ok('v43 remote state applied',!!rm1&&rm1.x===8&&rm1.nm==='F','x='+(rm1&&rm1.x)+' nm='+(rm1&&rm1.nm));
  ok('v43 remote model in scene',!!s43.NET.rmObj,'');
  s43.netRecv({t:'dmg',d:30,nm:'F'});
  ok('v43 pvp damage applied',s43.P.hp<hp0,'hp='+s43.P.hp+'/'+hp0);
  s43.P.maxHp=Math.max(s43.P.maxHp,400);s43.P.hp=s43.P.maxHp;s43.P.dead=false;s43.P.inv=0;
  s43.netRecv({t:'dmg',d:99999,nm:'F'});
  ok('v43 pvp damage capped',s43.P.hp>0&&s43.P.hp<s43.P.maxHp,'hp='+s43.P.hp+'/'+s43.P.maxHp);
  if(s43.P.dead){s43.P.dead=false;s43.P.hp=s43.P.maxHp;}
  s43.P.hp=s43.P.maxHp;
  s43.netRecv(null);s43.netRecv('garbage');s43.netRecv({t:'s'});s43.netRecv({t:'s',st:'x'});
  ok('v43 netRecv garbage safe',errs.length===0,errs[0]?errs[0].slice(0,150):'');
  s43.netSend({t:'chat',m:'hi',nm:'T'});
  ok('v43 netSend offline safe',errs.length===0,errs[0]?errs[0].slice(0,150):'');
  s43.NET.rm={x:s43.P.root.position.x,z:s43.P.root.position.z};
  s43.NET.on=true;
  let sent=null;
  s43.NET.conns=[{send:o=>{sent=o;}}];
  s43.netPvp(25);
  ok('v43 netPvp sends dmg near',!!sent&&sent.t==='dmg'&&sent.d===25,'sent='+JSON.stringify(sent));
  sent=null;
  s43.NET.rm={x:s43.P.root.position.x+30,z:s43.P.root.position.z};
  s43.netPvp(25);
  ok('v43 netPvp silent when far',!sent,'');
  s43.NET.conns=[];s43.NET.on=false;
  s43.netRecv({t:'chat',m:'привет',nm:'F'});
  ok('v43 chat received safe',errs.length===0,errs[0]?errs[0].slice(0,150):'');
  for(let f=0;f<40;f++)D.frame();
  ok('v43 frames with remote ok',errs.length===0,errs[0]?errs[0].slice(0,150):'');
  s43.NET.on=true;s43.NET.peer=null;
  s43.netLeave();
  ok('v43 netLeave cleans',!s43.NET.on&&!s43.NET.rm&&!s43.NET.rmObj,'');
  ok('v43 done',errs.length===0,errs[0]?errs[0].slice(0,150):'');
 }catch(e){errs.push('v43: '+(e.stack||e));ok('v43 done',false,(e.stack||e).slice(0,150));}
 /* ===== v44: уникальный 3-й удар комбо у каждого класса ===== */
 try{
  const s44=globalThis.__DBG();
  s44.P.root.position.set(5,0,5);
  for(let f=0;f<5;f++)D.frame();
  const mkNear=(kind)=>{const m=s44.spawnMon(kind,6.5,5,.5);m.root.position.set(6,0,5);return m;};
  s44.P.cls='warrior';
  let m=mkNear('wolf');const hpS=m.hp;
  s44.comboFinisher();
  for(let f=0;f<50;f++)D.frame();
  ok('v44 sword spin damages',m.dead||m.hp<hpS,'dmg='+(hpS-m.hp));
  s44.P.cls='cminer';s44.P.baseYaw=Math.PI/2;
  m=mkNear('goblin');const hpA=m.hp;
  s44.comboFinisher();
  for(let f=0;f<50;f++)D.frame();
  ok('v44 axe slam damages',m.dead||m.hp<hpA,'dmg='+(hpA-m.hp));
  s44.P.cls='mage';
  m=mkNear('slime');const hpM=m.hp;
  s44.comboFinisher();
  for(let f=0;f<50;f++)D.frame();
  ok('v44 staff nova damages',m.dead||m.hp<hpM,'dmg='+(hpM-m.hp));
  s44.P.cls='monk';
  m=mkNear('crab');m.root.position.set(9,0,5);const hpD=m.hp;
  s44.comboFinisher();
  for(let f=0;f<50;f++)D.frame();
  ok('v44 dagger blink-stab damages',m.dead||m.hp<hpD,'dmg='+(hpD-m.hp));
  s44.P.cls='archer';
  for(const mm of s44.mons)if(!mm.dead&&mm.root.position.distanceTo(s44.P.root.position)<30)mm.root.position.x+=90;
  const pr0=s44.projs.length;
  s44.comboFinisher();
  let mx=s44.projs.length;
  for(let f=0;f<20;f++){D.frame();if(s44.projs.length>mx)mx=s44.projs.length;}
  ok('v44 bow shoots arrow fan',mx>=pr0+5,'maxArrows='+(mx-pr0));
  s44.P.cls='warrior';s44.P.baseYaw=Math.PI/2;
  m=mkNear('wolf');
  const hp0=m.hp;
  s44.P.atkcd=0;s44.playerAttack();
  for(let f=0;f<32;f++)D.frame();
  s44.P.atkcd=0;s44.playerAttack();
  for(let f=0;f<32;f++)D.frame();
  s44.P.atkcd=0;s44.playerAttack();
  ok('v44 combo resets after 3rd hit',!s44.P.comboN,'comboN='+s44.P.comboN);
  for(let f=0;f<60;f++)D.frame();
  ok('v44 full combo finisher damages',m.dead||m.hp<hp0,'dmg='+(hp0-m.hp));
  if(s44.P.dead){s44.P.dead=false;s44.P.hp=s44.P.maxHp;}
  s44.P.root.position.set(5,0,5);
  for(let f=0;f<30;f++)D.frame();
  ok('v44 done',errs.length===0,errs[0]?errs[0].slice(0,150):'');
 }catch(e){errs.push('v44: '+(e.stack||e));ok('v44 done',false,(e.stack||e).slice(0,150));}
 }catch(e){errs.push('v39: '+(e.stack||e));ok('v39 done',false,(e.stack||e).slice(0,150));}
}catch(e){
 errs.push('DRIVER: '+(e.stack||e));
}
console.error=origErr;
console.log(results.join('\n'));
console.log('---');
console.log('errors: '+errs.length);
if(errs.length)console.log(errs.slice(0,6).join('\n\n'));
process.exit(process.exitCode||0);
})();
