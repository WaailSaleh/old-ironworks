import assert from "node:assert/strict";
import test from "node:test";
import {createGame,checkLevel,parseLevel,readSave} from "../src/rules.js";
import {storey,packFloor,ride} from "../src/storeys.js";
import {read} from "./data.mjs";

const house = read("levels/winding_house"), metrics = read("metrics"), material = read("materials/copper"), setup = read("game");
const trial = setup.test_rooms.find(r => r.level === "winding_trial"), story = setup.test_rooms.find(r => r.level === "winding_story");
const start = (plan, save = null) => createGame({levelData:plan, material, metrics, materials:setup.materials, save});
const floor = (i, preview = trial) => storey(house, {floor:i}, preview, preview?.level ?? house.id);
const wait = (g, n = 30) => { for (let i=0; i<n; i++) g.step(1/60); };
const chat = g => { while (g.state.talk) assert.ok(g.talkOn(g.lineNow().choices ? 0 : null)); };

test("the three storeys need their own lesson and each has a way out of every side room", () => {
  for (const [i,power] of ["conduct","wire","afterglow"].entries()) {
    for (const mode of [null,story,trial]) {
      const plan = floor(i,mode), result = checkLevel(parseLevel(plan,material),metrics);
      assert.equal(result.ok,true,plan.deck);
      assert.deepEqual(result.order, mode === trial ? [] : [power]);
    }
  }
});

test("the nine questions, both lifts and the hand winch work without side trips", () => {
  let save = null, g = start(floor(0,story));
  const walk = (x,z) => {
    const p = g.state.player;
    for (let i=0; i<600 && g.state.mode==="play"; i++) {
      const d = Math.hypot(p.x-x,p.z-z);
      if (d < .07) break;
      g.step(1/60,{x:(x-p.x)/d,z:(z-p.z)/d});
    }
  };
  const study = () => {
    assert.ok(g.openStudy());
    for (const t of ["strike","heat","look"]) g.runTest(t);
    g.startQuiz();
    while (g.state.study.phase==="quiz") { g.answer(g.state.study.question.right); g.next(); }
    g.closeStudy(); wait(g);
  };
  const lift = to => {
    assert.equal(g.atLift()?.to,to);
    save = ride(house,packFloor(g.level,save,g.toSave()),to);
    save = readSave(JSON.stringify(save),story.level);
    g = start(storey(house,save,story,story.level),save); wait(g,4); chat(g); wait(g,28);
  };
  wait(g); chat(g); walk(5.5,9.5); study(); walk(11.5,9.5);
  assert.equal(g.usePower("conduct",g.autoAim("conduct")).does,"conduct"); wait(g);
  walk(17.4,10.55); walk(30.6,10.55); walk(31.5,9.5); lift(1);
  lift(0); assert.ok(g.cellAt(16.5,9.5).broken); lift(1);
  walk(27.5,9.5); study(); walk(21.46,9.5);
  assert.equal(g.usePower("wire",g.autoAim("wire")).does,"wire"); wait(g,80);
  walk(3.5,9.5); lift(2); walk(6.5,9.5); study();
  walk(9.5,9.5); g.swing(g.swingAim()); assert.equal(g.state.player.glow.element,"spark"); wait(g,32);
  walk(16.45,9.5); g.swing(g.swingAim()); assert.ok(g.cellAt(17.5,9.5).broken); wait(g);
  for(const [x,id] of [[23.5,"nura"],[26.55,"handover"],[32.5,"return"]]) {
    walk(x,9.5); assert.equal(g.state.talk?.scene.id,"winding_house."+id); chat(g);
  }
  walk(32.5,9.5); assert.equal(g.state.mode,"won");
  assert.equal(g.state.stats.firstTry,9); assert.equal(g.state.stats.falls,0);
  assert.equal(g.state.unlocked.length,12);
  assert.equal(g.level.building.visits.length,12);
  assert.ok(g.level.building.visits.every(([id])=>!g.state.seen.includes(id)));
});

test("every power has a working target in the all-powers building", () => {
  const remaining = new Set(trial.powers); assert.equal(remaining.size,18);
  for(const i of [0,1,2]) {
    const plan=floor(i), g=start(plan), p=g.state.player;
    for(const c of g.level.cells) {
      if(g.solid(c)||c.kind==="pit")continue;
      Object.assign(p,{x:c.x,z:c.z,ground:g.top(c),air:false,swim:c.wet});
      for(const k of remaining) if(g.ready(k)) {
        const a=start(plan);
        Object.assign(a.state.player,{x:p.x,z:p.z,ground:p.ground,swim:p.swim});
        assert.ok(a.usePower(k,a.autoAim(k)),k); remaining.delete(k);
      }
    }
  }
  assert.deepEqual([...remaining],[]);
});

test("Sparkwing warns along the rail, powers the gear and leaves a safe opening on a miss", () => {
  const g=start(floor(0)); wait(g); chat(g);
  const e=g.state.enemies[0], p=g.state.player;
  Object.assign(p,{x:23.5,z:10.6}); const hp=p.hearts;
  wait(g,3); assert.equal(e.phase,"windup"); assert.equal(e.dir.x,-1);
  wait(g,80); assert.equal(e.phase,"charge");
  wait(g,65); assert.equal(e.phase,"recover"); assert.ok(e.t>1.5);
  assert.ok(g.cellAt(28.5,9.5).broken); assert.equal(p.hearts,hp);
  Object.assign(p,{x:19.5,z:10.5}); const before=e.hp;
  g.swing(g.swingAim()); assert.ok(e.hp<before);
});
test("direct floor links have separate saves and honour later lift rides", () => {
  for(const shortcut of trial.shortcuts) {
    const preview = {...trial,...shortcut};
    const open = save => start(storey(house,save,preview,preview.level),save);
    const g = open(null);
    assert.equal(g.level.building.floor,shortcut.floor);
    assert.equal(g.state.unlocked.length,18);
    const trip = ride(house,packFloor(g.level,null,g.toSave()),0);
    assert.equal(readSave(JSON.stringify(trip),trial.level),null);
    const dock = open(readSave(JSON.stringify(trip),preview.level));
    assert.equal(dock.level.building.floor,0);
    assert.ok(dock.closed());
    assert.equal(dock.state.player.x,dock.level.start.x,"return on the playable side of the locked gate");
    assert.deepEqual(dock.state.checkpoint,dock.level.start);
  }
});

test("Mark retrieves the tool roll and Nura recognises it after the lift and a reload", () => {
  let g = start(floor(1));
  const walk = (x,z) => {
    for(let i=0;i<600 && g.state.mode==="play";i++){
      const p=g.state.player, d=Math.hypot(p.x-x,p.z-z);
      if(d<.06) break;
      g.step(1/60,{x:(x-p.x)/d,z:(z-p.z)/d});
    }
  };
  wait(g); chat(g); walk(21.46,9.5);
  assert.ok(g.usePower("wire",g.autoAim("wire"))); wait(g,80);
  walk(5.5,9.5); walk(5.5,11.5);
  assert.ok(g.usePower("mark",g.autoAim("mark"))); wait(g);
  walk(5.5,15.5); wait(g,30);
  assert.equal(g.state.talk?.scene.id,"winding_house.roll"); chat(g); wait(g);
  assert.ok(g.usePower("mark",g.autoAim("mark"))); wait(g);
  assert.ok(g.state.player.z<12);
  walk(5.5,9.5); walk(3.5,9.5); assert.equal(g.atLift()?.to,2);
  const up = ride(house,packFloor(g.level,null,g.toSave()),2);
  g = start(floor(2),readSave(JSON.stringify(up),trial.level));
  wait(g); chat(g); walk(9.5,9.5); g.swing(g.swingAim()); wait(g,32);
  walk(16.45,9.5); g.swing(g.swingAim()); wait(g);
  walk(23.5,9.5); assert.equal(g.state.talk?.scene.id,"winding_house.nura"); chat(g);
  walk(23.8,8.5); wait(g); assert.equal(g.state.talk?.scene.id,"winding_house.tools"); chat(g);
  wait(g); assert.equal(g.state.talk,null);
});
