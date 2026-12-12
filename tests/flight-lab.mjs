import {createRequire} from "node:module";
import assert from "node:assert/strict";
import {newCircuit, planCircuit, validCircuit, lessons} from "../js/core/circuit.js";
import {situations} from "../radio/data/situations.js";

assert(!validCircuit({...newCircuit(37)}));
assert(!validCircuit({...newCircuit(),phase:6}));
assert(!validCircuit({...newCircuit(),answers:[null,"0",null,null,null,null]}));
const variants = new Set();
for(let r=1;r<=36;r++) for(let seed=0;seed<128;seed++) {
  const lab = newCircuit(r,seed*973723);
  assert(validCircuit(lab));
  const plan = planCircuit(lab);
  assert.deepEqual(plan,planCircuit(JSON.parse(JSON.stringify(lab))));
  assert.equal(Math.abs(plan.other-r),18);
  assert.equal((plan.wind-plan.angle+360)%360, r*10%360);
  assert.equal(plan.steps.length,6);
  for(const step of plan.steps) {
    assert.equal(new Set(step.options).size,3);
    assert(step.options[step.correct]);
    if(step.radio) assert(situations.some(s=>s.id==="radio-"+step.radio && s.airportId==="KSQF"));
  }
  variants.add(plan.conflict+plan.fault);
}
assert.equal(variants.size,6);
console.log("4,608 repeatable circuits across 36 runway directions");

const {chromium}=createRequire(import.meta.url)("playwright-core");
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH || (process.platform==="darwin"?"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome":"/usr/bin/google-chrome"),args:["--enable-unsafe-swiftshader"]});
const home=process.env.BASE || "http://127.0.0.1:8765/";
try {
  for(const [width,height] of [[390,844],[1366,850],[768,1024],[320,568]]) {
    const p=await browser.newPage({viewport:{width,height},hasTouch:width<900,reducedMotion:width===320?"reduce":"no-preference"});
    const errors=[];
    p.on("pageerror",e=>errors.push(e.message));
    p.on("console",m=>{if(m.type()==="error" && m.text().includes("viz failed"))errors.push(m.text())});
    p.setDefaultTimeout(14000);
    await p.addInitScript(()=>{
      localStorage.setItem("sqs.access","1");
      if(!localStorage.getItem("sqs.radio.v1"))localStorage.setItem("sqs.radio.v1",JSON.stringify({runways:{field:30,tower:14},inputMode:"type",natural:false}));
      speechSynthesis.speak=u=>{u.onstart?.();setTimeout(()=>u.onend?.(),10)};
    });
    const read=()=>p.evaluate(()=>JSON.parse(localStorage.getItem("ppg.v1")).lab);
    const fits=async()=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),p.url()+" overflow at "+width);
    await p.goto(home+"#/");
    await p.locator('main a[href="#/flight"]').first().click();
    await p.selectOption("#lab-runway","36");
    const lab=await read(), plan=planCircuit(lab);
    assert.equal(lab.runway,36);
    for(let i=0;i<6;i++) {
      const step=plan.steps[i];
      assert.equal(await p.locator(".lab-task h2").innerText(),step.title);
      await fits();
      assert.deepEqual(await p.locator(".lab-options button").evaluateAll(btns=>btns.map(b=>b.lastChild.textContent)),step.options);
      if(width===1366 || width===390) {
        await p.click(".lab-practice summary");
        await p.waitForSelector("#lab-model .viz");
        await fits();
        await p.click(".lab-practice summary");
        await p.waitForSelector("#lab-model .viz",{state:"detached"});
      }
      const chosen=(step.correct+(i===1?1:0))%3;
      await p.click(`[data-option="${chosen}"]`);
      assert.equal(await p.locator(".lab-answer strong").textContent(),i===1?"Review this decision":"Correct");
      assert.equal((await read()).answers[i],chosen);
      if(i===1) {
        await p.reload();
        await p.waitForSelector(".lab-answer");
        await p.click('.lab-links a[href*="radio/"]');
        await p.waitForFunction(()=>window.__rd?.meta.fromLab);
        assert.deepEqual(await p.evaluate(()=>[window.__rd.meta.id,window.__rd.airport.defaultWind.dir]),["radio-wait",360]);
        await p.click("#fs-exit");
        await p.waitForSelector(".lab-answer");
        assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem("sqs.radio.v1")).runways.field),30);
        assert.equal((await read()).answers[1],chosen);
      }
      if(i===2 || width===1366) {
        await p.click(`.lab-links a[href="#/lesson/${lessons[i]}"]`);
        await p.click(`.sec a[href="#/flight/${i}"]`);
        await p.waitForSelector(".lab-answer");
      }
      await p.click("#lab-next");
    }
    assert.match(await p.locator(".lab-summary h2").textContent(),/5 of 6/);
    await fits();
    await p.click('.lab-summary [data-phase="1"]');
    assert.equal(await p.locator(".lab-options button:disabled").count(),3);
    await p.click("#lab-next");
    await p.click("#lab-again");
    assert.deepEqual((await read()).answers,Array(6).fill(null));
    assert.deepEqual(errors,[]);
    console.log(width,"decision flow, debrief, persistence, lesson and radio return OK");
    await p.close();
  }
} finally { await browser.close(); }
