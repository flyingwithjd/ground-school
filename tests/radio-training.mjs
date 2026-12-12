import {createRequire} from "module";
import assert from "node:assert/strict";
const {chromium}=createRequire(import.meta.url)("playwright-core");
const b=await chromium.launch({executablePath:process.env.CHROME_PATH || (process.platform==="darwin"?"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome":"/usr/bin/google-chrome"),args:["--enable-unsafe-swiftshader"]});
try {
  for (const [width,height] of [[390,844],[1366,850],[768,1024],[844,390],[320,668]]) {
    const p=await b.newPage({viewport:{width,height}});
    const errors=[];
    p.on("pageerror",e=>{errors.push(e);console.error(e)});
    p.setDefaultTimeout(5500);
    await p.addInitScript(()=>{
      localStorage.setItem("sqs.access","1");
      localStorage.setItem("sqs.radio.v1", JSON.stringify({natural:false,tail:"N831FW",inputMode:"type",light:innerWidth!==1366}));
      speechSynthesis.speak=u=>{u.onstart?.();setTimeout(()=>u.onend?.(),10)};
    });
    await p.goto("http://127.0.0.1:8765/radio/");
    const click=s=>p.locator(s).first().click();
    const shot=async tag=>{await p.waitForTimeout(450);await p.screenshot({path:` /tmp/sqs-${width}-${tag}.png`.trim()})};
    await p.waitForSelector("[data-mission]");
    await shot("home");
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await click("[data-tab='3']");
    for (const key of ["identity","phonetic"]) {
      await click("[data-drill="+key+"]");
      if (key==="identity") assert.match(await p.innerText(".rd-drill h1"),/831FW/);
      await click(".rd-answer");
      await click("#next");
      await click("#rd-hub-btn");
      await click("[data-tab='3']");
    }
    await click("[data-drill='0']");
    await click(".rd-answer");
    await click("#next");
    await click("#rd-hub-btn");
    await click("#launch");
    await shot("flight");
    await p.fill("#fs-type-in","Skyhawk 831FW left base 30");
    await click("#fs-type-form button");
    await click("#fs-edit-heard");
    await p.fill("#fs-type-in","Squawkfield traffic Skyhawk 831FW right downwind 30 squat field");
    await click("#fs-type-form button");
    assert.equal(await p.evaluate(()=>window.__rd.state.attempts.length),1);
    await click("#fs-continue-btn");
    await click("#fs-exit");
    assert.match(await p.innerText("#launch"),/Resume/);
    await click("#launch");
    assert.equal(await p.evaluate(()=>window.__rd.state.stepIdx),1);
    await click("#fs-exit");
    await click("[data-tab='4']");
    await click("#single-list summary");
    await click("#single-list .rd-answer");
    await p.fill("#fs-type-in",await p.evaluate(()=>window.__rd.step.hint));
    await click("#fs-type-form button");
    await click("#fs-continue-btn");
    await p.waitForSelector(".rd-review");
    assert.equal(errors.length,0);
    console.log(width,"passed");
    await p.close();
  }
} finally {await b.close()}
