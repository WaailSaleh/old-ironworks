// Real touch slots, both lift directions, the filter and two independent preview saves.
import assert from "node:assert/strict";
import { openGame } from "../tools/browser.mjs";

for (const [width,height] of [[390,780],[568,320]]) {
  const {page,load,tick,close,problems} = await openGame({
    width,height,phone:true,level:"kiln_trial",dist:process.argv.includes("--dist")
  });
  page.setDefaultTimeout(18000);
  const tap = async s => { await page.locator(s).tap(); await tick(5,true); };
  const floor = async n => {
    await page.waitForFunction(i=>window.game.level.building?.floor===i && window.game.cover===null,n);
    await page.evaluate(()=>window.game.pause()); await tick(12,true);
  };
  const talk = async id => {
    assert.equal(await page.evaluate(()=>window.game.state.talk?.scene.id),"kiln."+id);
    await page.evaluate(()=>{
      const g=window.game;
      while(g.state.talk) g.act.talk(g.lineNow().choices?0:null);
    });
    await tick(38,true);
  };
  const walk = async (...path) => {
    await page.evaluate(points=>{
      const g=window.game,p=g.state.player;
      for(const [x,z] of points) for(let i=0; i<600 && g.state.mode==="play";i++){
        const d=Math.hypot(p.x-x,p.z-z); if(d<.065)break;
        g.step(1/60,{x:(x-p.x)/d,z:(z-p.z)/d});
      }
    },path);
    await tick(42,true);
  };
  const power = async id => { await tap(".slot[data-power="+id+"]"); await tick(56,true); };
  try {
    await load(); await tap("#play"); await talk("ash");
    await tap(".all"); assert.equal(await page.locator(".sheet .cell").count(),18); await tap(".all");
    await walk([9,9.5],[9,3.72],[18.5,3.72],[18.5,9.5],[20.5,9.5]);
    await power("press"); await talk("cold");
    await walk([26.5,9.5],[26.5,4.15],[31.5,4.15],[31.5,9.5]);
    const files="**/data/**/*.json";
    await page.route(files,r=>r.fulfill({status:404,body:"Build replaced"}));
    await tap(".prompt"); await floor(1); await talk("below");
    await tap(".prompt"); await floor(0);
    assert.ok(await page.evaluate(()=>window.game.cellAt(22.5,9.5).broken));
    await tap(".prompt"); await floor(1); await page.unroute(files);
    await page.evaluate(()=>window.dispatchEvent(new Event("pagehide")));
    await load(); await tap("#play"); await floor(1);
    assert.equal(await page.evaluate(()=>window.game.state.unlocked.length),18);
    await walk([9.4,10.5],[9.4,4.7],[12.4,4.7]); await talk("north");
    await walk([9.4,4.7],[9.4,16.5],[12.4,16.5]); await talk("south"); await talk("shelter");
    await walk([9.4,16.5],[9.4,4.7],[23.5,4.7],[23.5,10.5]);
    await power("burn"); await power("bubble"); await tick(100,true);
    assert.ok(await page.evaluate(()=>window.game.cellAt(25.5,10.5).broken));
    await walk([30.5,10.5]); await talk("take");
    await walk([28.5,10.5],[28.5,15.45]); await power("lamp"); await walk([28.5,18],[31.7,18]); await talk("bunk");
    await walk([28.5,18],[28.5,10.5],[34.5,10.5]);
    await page.evaluate(()=>window.handoff=window.game.away.canvas);
    await talk("fit"); await talk("pour");
    assert.ok(await page.evaluate(()=>window.game.away?.canvas===window.handoff));
    assert.ok(await page.evaluate(()=>window.game.away?.place==="filter_star" && !!window.game.away.view));
    await talk("return"); await walk([34.5,10.5]);
    assert.equal(await page.evaluate(()=>window.game.state.mode),"won");
    assert.ok(await page.evaluate(()=>!localStorage.getItem("save/game") && !localStorage.getItem("save/kiln_story")));
    assert.deepEqual(problems,[]);
    console.log("PASSED: kiln",width,height);
  } catch(error) {
    console.error(problems,await page.evaluate(()=>({mode:game.state.mode,at:[game.state.player.x,game.state.player.z],
      floor:game.level.building.floor,talk:game.state.talk?.scene.id,row:game.row()})));
    throw error;
  } finally { await close(); }
}
