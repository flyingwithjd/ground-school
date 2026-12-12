import {createRequire} from "module";
import assert from "node:assert/strict";
const {chromium}=createRequire(import.meta.url)("playwright-core");
const b=await chromium.launch({executablePath:process.env.CHROME_PATH || (process.platform==="darwin"?"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome":"/usr/bin/google-chrome"),args:["--enable-unsafe-swiftshader"]});
try {
  for(const width of [320,768,1366]){
    const p=await b.newPage({viewport:{width,height:850}});
    p.setDefaultTimeout(6000);
    const errors=[];
    p.on("pageerror",e=>{errors.push(e);console.error(e)});
    await p.addInitScript(()=>{
      localStorage.setItem("sqs.access","1");
      if (!localStorage.getItem("sqs.radio.v1")) localStorage.setItem("sqs.radio.v1",JSON.stringify({tail:"N831FW",inputMode:"type",light:innerWidth<1000}));
      speechSynthesis.speak=u=>{u.onstart?.();setTimeout(()=>u.onend?.(),10)};
    });
    await p.goto("http://127.0.0.1:8765/radio/");
    await p.click(".rd-runways summary");
    await p.click("#random-field");
    assert.notEqual(await p.inputValue("#runway-field"),"30");
    await p.click("#random-tower");
    assert.notEqual(await p.inputValue("#runway-tower"),"28");
    await p.click("#runway-reset");
    assert.equal(await p.inputValue("#runway-field"),"30");
    await p.press("#runway-tower","End");
    for(const id of ["tower","field"]) {
      await p.press("#runway-"+id,"End");
      assert.match(await p.getAttribute("#rwy-map svg","aria-label"),/360 degrees/);
      assert.ok(await p.locator(".rd-heading-arrow").evaluate(el=>Math.abs(el.getCTM().c)<.001 && el.getCTM().d>0));
    }
    await p.locator(".rd-runways").screenshot({path:"/tmp/north-"+width+".png"});
    await p.fill("#runway-field","2");
    assert.equal(await p.innerText("#summary-field"),"2/20");
    await p.fill("#runway-field","9");
    assert.match(await p.innerText("#rwy-bearing"),/090°/);
    assert.equal(await p.innerText("#ends-field"),"9 / 27");
    assert.equal(await p.innerText("#ends-tower"),"36L/18R · 36R/18L");
    await p.locator(".rd-runways").screenshot({path:"/tmp/rd-runways-"+width+".png"});
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await p.reload();
    await p.click("[data-mission=sqf-pattern-first]");
    await p.waitForSelector("#fs-dock");
    assert.match(await p.textContent("#fs-gps-telem"),/1,000 FT/);
    assert.equal(await p.evaluate(()=>window.__rd.step.evalSpec.runway),"9");
    await p.fill("#fs-type-in","Squawk Field traffic Skyhawk 831FW right downwind runway niner Squawk Field");
    await p.click("#fs-type-form button");
    assert.match(await p.innerText(".fs-fb"),/Excellent/);
    await p.click("#fs-exit");
    await p.click(".rd-runways summary");
    await p.fill("#runway-field","17");
    await p.click("#launch");
    await p.waitForSelector("#fs-dock");
    assert.equal(await p.evaluate(()=>window.__rd.airport.activeRunway),"9");
    await p.click("#fs-exit");
    await p.click("[data-mission=sqr-cold-dep]");
    await p.waitForSelector("#fs-dock");
    assert.match(await p.textContent("#fs-gps-telem"),/\b0 FT/);
    assert.match(await p.evaluate(()=>window.__rd.step.broadcast.tts),/three six right and three six left/);
    assert.deepEqual(errors,[]);
    console.log(width,"runway controls and resume passed");
    await p.close();
  }
} finally {await b.close()}
