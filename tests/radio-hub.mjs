import {createRequire} from "module";
import assert from "node:assert/strict";
const {chromium}=createRequire(import.meta.url)("playwright-core");
const b=await chromium.launch({executablePath:process.env.CHROME_PATH || (process.platform==="darwin"?"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome":"/usr/bin/google-chrome"),args:["--enable-unsafe-swiftshader"]});
import {situations} from "../radio/data/situations.js";
const home="http://127.0.0.1:8765/radio/";
try {
 const p=await b.newPage();
 const errors=[];
 p.on("pageerror",e=>{errors.push(e);console.error(e)});
 p.setDefaultTimeout(5500);
 await p.addInitScript(()=>{
   localStorage.setItem("sqs.access","1");
   if(!localStorage.getItem("sqs.radio.v1")) localStorage.setItem("sqs.radio.v1",JSON.stringify({natural:false,tail:"N831FW",inputMode:"type",light:true,runways:{field:21,tower:35}}));
   speechSynthesis.speak=u=>{u.onstart?.();setTimeout(()=>u.onend?.(),10)};
   Object.defineProperty(navigator,"clipboard",{value:{writeText:async text=>{window.copied=text}}});
 });
 for(const width of [1366,768,390,320]) {
   await p.setViewportSize({width,height:width<700?844:960});
   await p.goto(home);
   await p.waitForSelector("#random-situation");
   await p.evaluate(()=>document.fonts.ready);
   assert.match(await p.textContent("#rwy-summary"),/Non-towered 21\/3Towered 35L\/17R · 35R\/17L/);
   const share=p.locator("[data-share]").first();
   await p.waitForTimeout(400);
   await p.screenshot({path:"/tmp/hub"+width+".png"});
   await p.locator(".rd-flight-row").first().screenshot({path:"/tmp/row"+width+".png"});
   await share.click();
   const url=home+"?flight=sqf-pattern-first";
   assert.equal(await p.evaluate(()=>window.copied),url);
   await share.focus();
   await p.keyboard.press("Enter");
   assert.ok(await p.locator("#random-situation").isVisible());
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   await p.click("[data-tab='7']");
   assert.equal(await p.locator(".rd-case:visible").count(),situations.length);
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 }
 await p.goto(home+"?flight=sqf-pattern-first");
 await p.waitForSelector("#fs-exit");
 await p.click("#fs-exit");
 await p.click("#random-situation");
 await p.waitForSelector("#fs-dock");
 const first=await p.evaluate(()=>window.__rd.meta.id);
 const finish=async()=>{
   for(let k=0;k<32;k++) {
     if(await p.locator(".rd-debrief").count())break;
     const step=await p.evaluate(()=>window.__rd.step);
     if(step.freqKey && !await p.locator('[data-fkey="'+step.freqKey+'"].on').count())await p.click('[data-fkey="'+step.freqKey+'"]');
     if(step.kind==="taxi")await p.locator(".fs-taxi-btn").filter({hasText:step.choices.find(c=>c.correct).label}).first().click();
     else if(step.kind==="listen")await p.click("#fs-listen-next");
     else {
       await p.click("#fs-hint-btn");
       await p.click("#hear-example");
       await p.fill("#fs-type-in",step.hint);
       await p.click("#fs-type-form button");
       if(await p.locator("#fs-continue-btn").count())await p.click("#fs-continue-btn");
     }
     await p.waitForFunction(id=>document.querySelector(".rd-debrief")||window.__rd.step?.id!==id,step.id);
   }
   await p.waitForSelector(".rd-debrief");
   assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem("sqs.radio.v1")).resume.id),"sqf-pattern-first");
 };
 assert.ok(await p.evaluate(()=>window.__rd.run.steps.filter(s=>s.evalSpec).length>=3));
 await finish();
 await p.click("#rd-next-rand");
 assert.notEqual(await p.evaluate(()=>window.__rd.meta.id),first);
 await p.click("#fs-exit");
 await p.click("[data-tab='7']");
 await p.click("[data-situation='radio-blocked']");
 await finish();
 await p.click("#rd-next-m");
 assert.equal(await p.evaluate(()=>window.__rd.meta.id),"radio-option");
 assert.deepEqual(errors,[]);
 console.log("Share by keyboard and tap, runway labels, random and ordered practice, resume passed");
} finally {await b.close()}
