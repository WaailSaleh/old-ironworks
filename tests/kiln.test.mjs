import assert from "node:assert/strict";
import test from "node:test";
import { createGame, readSave } from "../src/rules.js";
import { storey, packFloor, ride } from "../src/storeys.js";
import { newJourney, showPlaces, openPlace, keepPlace } from "../src/journey.js";
import { read } from "./data.mjs";

const kiln = read("levels/kiln"), metrics = read("metrics"), material = read("materials/carbon"), setup = read("game");
const [story,trial] = ["kiln_story","kiln_trial"].map(id=>setup.test_rooms.find(r=>r.level===id));
function load(plan=story, floor=0, save=null) {
  const levelData = storey(kiln,save ?? {floor},plan,plan.level);
  return createGame({levelData,material,metrics,materials:setup.materials,save});
}
function wait(g, n=32) { for(let i=0;i<n;i++)g.step(1/60); }
function chat(g,id) {
  if(id)assert.equal(g.state.talk?.scene.id,"kiln."+id);
  while(g.state.talk)g.talkOn(g.lineNow().choices?0:null);
  wait(g);
}
function walk(g,x,z) {
  const p=g.state.player;
  for(let i=0;i<550 && g.state.mode==="play";i++) {
    const d=Math.hypot(p.x-x,p.z-z);
    if(d<.065)return;
    g.step(1/60,{x:(x-p.x)/d,z:(z-p.z)/d});
  }
  assert.notEqual(g.state.mode,"play","stuck at "+[p.x,p.z]+" heading to "+[x,z]);
}
function study(g,id) {
  assert.ok(g.openStudy());assert.equal(g.state.study.layer.power,id);
  for(const t of ["strike","heat","look"])g.runTest(t);
  g.startQuiz();
  while(g.state.study.phase==="quiz"){g.answer(g.state.study.question.right);g.next();}
  g.closeStudy();wait(g,48);
}
const cast = (g,id)=>g.usePower(id,g.autoAim(id));
const reload=(g,plan=trial)=>load(plan,0,readSave(JSON.stringify(packFloor(g.level,null,g.toSave())),plan.level));
const firing=()=>{const g=load(trial,1);wait(g);chat(g,"below");return g;};

test("walk from the rim to Mina, study nine facts, revisit both floors and pour once",()=>{
  let g=load(),save;
  function lift(to){
    assert.equal(g.atLift()?.to,to);
    save=ride(kiln,packFloor(g.level,save,g.toSave()),to);
    g=load(story,to,readSave(JSON.stringify(save),story.level));wait(g);
  }
  wait(g);chat(g,"ash");walk(g,5.5,9.5);study(g,"mark");walk(g,8.9,9.5);
  assert.equal(cast(g,"mark").does,"mark");walk(g,14.5,9.5);study(g,"press");
  walk(g,14.5,12.4);chat(g,"token");assert.equal(cast(g,"mark").does,"back");
  wait(g,50);walk(g,9.2,3.72);walk(g,18.5,3.72);walk(g,18.5,9.5);walk(g,20.5,9.5);
  assert.equal(cast(g,"press").does,"split");wait(g);chat(g,"cold");
  walk(g,24.65,9.5);walk(g,24.65,7);chat(g,"board");walk(g,24.65,9.5);walk(g,31.5,9.5);
  lift(1);chat(g,"below");lift(0);assert.ok(g.cellAt(27.5,9.5).broken);lift(1);
  walk(g,7.5,10.5);study(g,"burn");
  walk(g,9.4,10.5);walk(g,9.4,4.7);walk(g,12.4,4.7);chat(g,"north");
  walk(g,9.4,4.7);walk(g,9.4,16.5);walk(g,12.4,16.5);chat(g,"south");chat(g,"shelter");
  walk(g,9.4,16.5);walk(g,9.4,4.7);walk(g,23.5,4.7);walk(g,23.5,10.5);
  assert.equal(cast(g,"burn").does,"burn");wait(g,42);assert.equal(cast(g,"bubble").does,"pocket");
  walk(g,23.5,7.4);wait(g,100);assert.ok(g.cellAt(25.5,10.5).broken);
  walk(g,23.5,10.5);walk(g,30.5,10.5);chat(g,"take");
  assert.ok(g.state.enemies[0].alive);
  walk(g,34.5,10.5);
  for(const id of ["fit","pour","return"]) {g=reload(g,story);chat(g,id);}
  walk(g,34.5,10.5);assert.equal(g.state.mode,"won");assert.equal(g.state.stats.firstTry,9);
  assert.equal(g.state.stats.falls,0);assert.equal(g.state.unlocked.length,12);
  const back=reload(g,story);assert.ok(back.state.seen.includes("kiln.return"));
  assert.deepEqual(back.state.coals,[]);assert.ok(back.cellAt(25.5,10.5).broken);
});

for(const touch of [false,true]) test("pitcher commits once, then opens for Press and the sword, touch "+touch,()=>{
  const g=firing(), p=g.state.player,e=g.state.enemies[0];g.lighten(touch);
  assert.equal(g.state.unlocked.length,18);
  walk(g,18.1,10.5);assert.equal(e.phase,"track");
  const hp=e.hp;g.swing(g.swingAim());assert.equal(e.hp,hp);
  assert.equal(cast(g,"press").why,"mask");
  for(let i=0;i<92 && e.phase==='track';i++) wait(g,1);assert.equal(e.phase,"flight");
  const aim={...e.target};
  const back=reload(g);assert.equal(back.state.enemies[0].phase,"sleep");assert.ok(!back.state.enemies[0].target);
  walk(g,18.1,12.4);assert.deepEqual(e.target,aim);
  wait(g,40);assert.equal(e.phase,"recover");assert.equal(p.hearts,4);
  walk(g,18.1,10.5);assert.equal(cast(g,"press").does,"uncover");assert.equal(e.phase,"stagger");
  assert.equal(e.hp,hp-metrics.pitcher.damage);
  for(let i=0;i<4 && e.alive;i++){g.swing(g.swingAim());wait(g,32);}
  assert.equal(e.alive,false);assert.equal(reload(g).state.enemies[0].alive,false);
});
test("standing in a single landing costs one heart, and leaving the lane stops future throws",()=>{
  const g=firing(),p=g.state.player;
  walk(g,16.5,10.5);wait(g,114);assert.equal(p.hearts,3);
  wait(g,30);walk(g,9,10.5);wait(g,230);
  assert.equal(p.hearts,3);assert.equal(g.state.enemies[0].phase,"sleep");
});

test("an unmarked Burst over the hollow cannot open the diamond lesson",()=>{
  const g=load();wait(g);chat(g,"ash");walk(g,9.65,9.5); Object.assign(g.state.player,{x:9.65,z:9.5});
  assert.equal(cast(g,"burst")?.does,"burst");let passed=false;
  for(let i=0;i<90;i++){
    g.step(1/60,{x:1,z:0,jump:true});
    if(Math.hypot(14.5-g.state.player.x,8.5-g.state.player.z)<metrics.study_reach)passed=true;
    assert.notEqual(g.state.near?.layer.power,"press");
    assert.equal(g.openStudy(g.level.studies.find(s=>s.layer.power==="press")),false);
  }
  assert.ok(passed);
});


test("a baited shot leaves a glow, but only the pocket makes it blaze",()=>{
  const g=firing();
  walk(g,16.5,10.5);
  g.usePower("burn",{x:16.5,z:10.5});
  wait(g,31);
  assert.equal(g.state.enemies[0].phase,"flight");
  walk(g,16.5,8.55);wait(g,20);
  const coal=g.state.coals[0];
  assert.ok(coal.glow>0 && !coal.hot);assert.equal(g.state.player.hearts,4);
  assert.equal(cast(g,"bubble").does,"pocket");wait(g,24);
  assert.ok(coal.hot>0);
});

test("one free Block, no stack and no inventory charge on either landing",()=>{
  for(const i of [0,1]) {
    const g=load(trial,i); wait(g);chat(g);
    const spot={x:4.5,z:g.state.player.z}, before={...g.state.inventory};
    assert.equal(g.usePower("block",spot).does,"block");wait(g,48);
    assert.equal(g.usePower("block",spot).does,"lower");wait(g);
    assert.deepEqual(g.state.inventory,before);assert.deepEqual(g.state.blocks,[]);
  }
});

test("a full bag cannot block the filter, and the dialogue remembers the drum in either order",()=>{
  for(const drum of [true,false]){
    const g=firing(),p=g.state.player;
    if(drum)g.state.seen.push("winding_house.return");
    g.state.inventory.iron=metrics.carry;
    Object.assign(p,{x:30.5,z:10.5});wait(g);chat(g,"take");
    walk(g,34.5,10.5);chat(g,"fit");chat(g,"pour");
    assert.equal(g.state.inventory.iron,metrics.carry);
    const after=reload(g);
    while(after.state.talk.line<3)after.talkOn();
    assert.equal(after.lineNow().text.includes("drum is in place"),drum);
    chat(after,"return");
    if(drum)continue;
    const house=read("levels/winding_house"), roof=storey(house,{floor:2},null,house.id);
    const returnTrip=createGame({levelData:roof,metrics,material:read("materials/copper"),
      carried:{seen:["winding_house.handover", ...after.state.seen]}});
    Object.assign(returnTrip.state.player,{x:31.85,z:9.5});
    returnTrip.state.seen.push(...roof.scenes.filter(s=>s.when==="arrive").map(s=>s.id));
    wait(returnTrip);
    assert.equal(returnTrip.state.talk?.scene.id,"winding_house.return");
    for(let i=0;i<3;i++)returnTrip.talkOn();
    assert.match(returnTrip.lineNow().text,/filter/);
  }
});

test("old trips gain the kiln at the promise, keep their inventory, and show Mina and the smith their finds",()=>{
  const map=read("map"), base=newJourney(map.start);
  base.carried.inventory.iron=4;
  base.places.bell_yard={done:true};
  const trip=showPlaces(base,map);
  assert.ok(trip.known.includes("kiln") && trip.known.includes("winding"));
  const g=firing();g.state.inventory.iron=4;
  g.state.seen.push("kiln.bunk","kiln.fit","kiln.pour","kiln.return","bell_yard.promise","bell_yard.gift");
  g.state.mode="won";
  const saved=keepPlace(trip,{...g.toSave(),level:"kiln"},map);
  const yard=createGame({levelData:read("levels/bell_yard"),metrics,materials:setup.materials,...openPlace(saved,"bell_yard")});
  assert.equal(yard.state.inventory.iron,4);
  for(const [x,id] of [[4.5,"print"],[14.6,"star"]]) {
    Object.assign(yard.state.player,{x,z:5.5});wait(yard);
    assert.equal(yard.state.talk?.scene.id,"bell_yard."+id);
    chat(yard);
  }
  for(const kind of ["filterKit","starCup","handPrint"]){
    assert.ok(yard.state.seen.includes(yard.level.props.find(p=>p.kind===kind).appears));
  }
});

