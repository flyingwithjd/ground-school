import {createRequire} from "node:module";
import assert from "node:assert/strict";
const {chromium}=createRequire(import.meta.url)("playwright-core");
const b=await chromium.launch({executablePath:process.env.CHROME_PATH || (process.platform==="darwin"?"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome":"/usr/bin/google-chrome"),args:["--enable-unsafe-swiftshader"]});
try {
  const p=await b.newPage({viewport:{width:1440,height:850}});
  const errors=[];
  p.on("pageerror",e=>errors.push(e.message));
  p.setDefaultTimeout(30000);
  await p.addInitScript(()=>{
    localStorage.setItem("sqs.access","1");
    localStorage.setItem("sqs.radio.v1",JSON.stringify({tail:"N575Y",natural:false,inputMode:"type",runways:{field:21,tower:11}}));
    speechSynthesis.speak=u=>{u.onstart?.();setTimeout(()=>u.onend?.(),100)};
  });
  const flight=async id=>{
    await p.goto("http://127.0.0.1:8765/radio/?flight="+id);
    await p.waitForSelector("#fs-canvas canvas");
  };
  const send=async text=>{
    await p.fill("#fs-type-in",text);
    await p.click("#fs-type-form button");
  };
  const telemetry=()=>p.locator("#fs-gps-telem").textContent();
  await flight("radio-continue");
  assert.match(await telemetry(),/2.0 NM · FINAL.*650 FT/);
  await p.click("#fs-listen-next");
  await send("cleared to land Runway 11 right Skyhawk 575 Yankee");
  await p.waitForFunction(()=>window.__rd.state.attempts.at(-1)?.passed===false);
  assert.equal(await p.evaluate(()=>window.__rd.state.nodeId),"final_2mi");
  await send("continuing Runway 11 right Skyhawk 575 Yankee");
  await p.waitForFunction(()=>window.__rd.scene.getState().animProgress>.18);
  const during=await p.evaluate(()=>{
    const {scene,state}=window.__rd;
    return [state.lastAtc.text,scene.getState().y,!!scene.getSpeakerFocus()];
  });
  assert.match(during[0],/continue/i);
  assert.ok(during[1]>350/22 && during[1]<650/22);
  assert.equal(during[2],false);
  await p.waitForFunction(()=>window.__rd.step.id==="continue-2");
  assert.equal(await p.evaluate(()=>window.__rd.state.nodeId),"final_28r");
  assert.match(await telemetry(),/1.0 NM · FINAL.*350 FT/);
  assert.match(await p.evaluate(()=>window.__rd.state.lastAtc.text),/cleared to land/i);
  assert.equal(await p.evaluate(()=>!!window.__rd.scene.getSpeakerFocus()),false);
  for(const [width,height] of [[1024,768],[390,844]]){
    await p.setViewportSize({width,height});
    await p.waitForTimeout(400);
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    assert.ok((await p.locator("#fs-canvas canvas").boundingBox()).width>300);
  }
  await flight("sqf-busy-saturday");
  await p.evaluate(()=>{speechSynthesis.speak=u=>{u.onstart?.();setTimeout(()=>u.onend?.(),5000)}});
  await p.click('.fs-freq[data-fkey="ctaf"]');
  await p.click("#fs-listen-replay");
  await p.waitForFunction(()=>window.__rd.scene.getSpeakerFocus()?.type==="traffic");
  assert.match(await p.evaluate(()=>window.__rd.scene.getSpeakerFocus().label),/Bonanza 44B/);
  assert.deepEqual(errors,[]);
  console.log("Continue, readback, descent, clearance, responsive view and speaker focus passed.");
} finally {await b.close()}
