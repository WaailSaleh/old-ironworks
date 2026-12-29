// Real buttons, lift transitions and reloads. The scripted player walks between them.
import assert from "node:assert/strict";
import { openGame } from "../tools/browser.mjs";

for (const [width,height,phone] of [[390,780,true],[568,320,true],[1280,720,false]]) {
  const {page,load,tick,close,problems} = await openGame({width,height,phone,level:"winding_trial",dist:process.argv.includes("--dist")});
  page.setDefaultTimeout(15000);
  const tap = async s => { const b=page.locator(s); await (phone ? b.tap() : b.click()); await tick(5,true); };
  const landing = async floor => {
    await page.waitForFunction(f=>window.game.level.building?.floor===f && window.game.cover===null,floor);
    await page.evaluate(()=>window.game.pause()); await tick(6,true);
  };
  const talk = async () => { await page.evaluate(()=>{while(window.game.state.talk) window.game.act.talk(window.game.lineNow().choices?0:null);}); await tick(45,true); };
  const walk = async (x,z) => {
    await page.evaluate(([x,z])=>{
      const g=window.game, p=g.state.player;
      for(let i=0;i<600 && g.state.mode==="play";i++){
        const d=Math.hypot(p.x-x,p.z-z); if(d<.06)break;
        g.step(1/60,{x:(x-p.x)/d,z:(z-p.z)/d});
      }
    },[x,z]);
    await tick(48,true);
  };
  const power = async id => {
    await tap(".slot[data-power="+id+"]");
    if(!phone) await page.keyboard.press("KeyF");
    await tick(84,true);
  };
  const swing = async () => { if (phone) await tap(".swing"); else await page.keyboard.press("KeyV"); await tick(35,true); };
  try {
    await load(); await tap("#play"); await talk();
    await tap(".all"); assert.equal(await page.locator(".sheet .cell").count(),18); await tap(".all");
    await walk(11.5,9.5); await power("conduct");
    await walk(17.4,10.55); await walk(30.6,10.55); await walk(31.5,9.5);
    // Once the building is open, a lost connection or a replaced build must not strand the lift.
    const files = "**/data/**/*.json", gone = r => r.fulfill({ status: 404, body: "Build replaced" });
    await page.route(files, gone);
    await tap(".prompt"); await landing(1); await talk();
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem("save/winding_trial")).floor),1);
    await page.unroute(files, gone);
    await load(); await tap("#play"); await landing(1);
    await page.route(files, gone);
    await walk(21.46,9.5); await power("wire");
    assert.ok(await page.evaluate(()=>window.game.state.player.x<12));
    await walk(3.5,9.5); await tap(".prompt"); await landing(2); await talk();
    await walk(9.5,9.5); await swing(); await walk(16.45,9.5); await swing();
    assert.ok(await page.evaluate(()=>window.game.cellAt(17.5,9.5).broken));
    await walk(23.5,9.5); await talk(); await walk(26.55,9.5); await talk();
    await tap(".help"); assert.ok(await page.locator(".floor-plan").isVisible());
    await tap(".express button:nth-of-type(1)"); await landing(0);
    assert.ok(await page.evaluate(()=>window.game.cellAt(16.5,9.5).broken));
    await tap(".help");
    const hall = ".express button:nth-of-type(2)", box = await page.locator(hall).boundingBox();
    assert.ok(box && box.y>=0 && box.y+box.height<=height, "the floor 2 lift is visible without scrolling");
    await tap(hall); await landing(1);
    await tap(".help"); await tap(".express button:nth-of-type(3)"); await landing(2);
    await walk(32.5,9.5); assert.equal(await page.evaluate(()=>window.game.state.talk?.scene.place),"first_turn");
    await talk(); await walk(32.5,9.5); assert.equal(await page.evaluate(()=>window.game.state.mode),"won");
    assert.equal(await page.evaluate(()=>localStorage.getItem("save/game")),null);
    assert.deepEqual(problems,[]); console.log("PASSED: winding house",width,height);
  } finally { await close(); }
}
