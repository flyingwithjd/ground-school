import assert from "node:assert/strict";
import {buildCallsign} from "../radio/js/callsign.js";
import {createSpeechRecognizer,evaluateTransmission,interpretTransmission} from "../radio/js/evaluator.js";
import {speechHints,matchRadioPhrases} from "../radio/js/radio-lexicon.js";
import {createAirport,randomWeather} from "../radio/data/airports.js";
import {situations} from "../radio/data/situations.js";
import {runwayPlan} from "../radio/data/runways.js";

const callsign=buildCallsign("N575Y"),airport=createAirport("KSQR",{tower:30});
const weather=randomWeather("KSQR",airport);
const ctx={voice:true,callsign,airport,weather};
const run=runwayPlan("KSQR",{tower:30}).scenario(situations.find(m=>m.id==="radio-continue").build(callsign,weather));
const spec=run.steps.at(-1).evalSpec;
const raw="clear DeLand Runway 30 right Skyhawk 575 Yankee";
const match=interpretTransmission(raw,spec,ctx);
assert.equal(match,"cleared to land Runway 30 right Skyhawk 575 Yankee");
assert.ok(evaluateTransmission(raw,spec,ctx).perfect);
assert.ok(!evaluateTransmission(raw,spec,{...ctx,voice:false}).passed);
assert.ok(!evaluateTransmission(raw,run.steps[1].evalSpec,ctx).passed);
for(const phrase of ["clear da land","cleared DeLand","clear 2 land","cleared two land","claire to land","clear to lend","cleared to lan","clear-to-land"]){
  assert.ok(evaluateTransmission(raw.replace("clear DeLand",phrase),spec,ctx).perfect,phrase);
}
for(const phrase of ["clear of","cleared for takeoff","to land","not clear DeLand","go around clear DeLand","clear DeLand cleared for takeoff","never clear DeLand","cancel clear deland","uncleared to land","unable clear DeLand","line up in weight","go around","clear for the auction","clear"]){
  assert.ok(!evaluateTransmission(raw.replace("clear DeLand",phrase),spec,{...ctx,alternatives:[match]}).passed,phrase);
}
for(const bad of [raw.replace("right","left"),raw.replace("30","31"),raw.replace("575","573"),raw.replace("right","")]){
  assert.ok(!evaluateTransmission(bad,spec,{...ctx,alternatives:[match]}).passed,bad);
}
for(const [a,b] of [["clear for take off","cleared for takeoff"],["lineup and weight","line up and wait"],
 ["whole short","hold short"],["traffic insight","traffic in sight"],["negative contract","negative contact"],
 ["cleared to land N 575","cleared to land N 575"],["traffic not in sight","traffic not in sight"]]){
  assert.equal(matchRadioPhrases(a,ctx),b);
}
assert.equal(matchRadioPhrases("cleared tu lant",ctx),"cleared tu lant");
assert.equal(matchRadioPhrases("cleared tu lant",{...ctx,alternatives:[match]}),"cleared to land");
assert.equal(matchRadioPhrases("clear DeLand",{airport:createAirport("KSQF")}),"clear DeLand");
const hints=speechHints(airport,callsign);
assert.ok(hints.includes("cleared to land")&&hints.includes("go around")&&hints.includes(callsign.fullSpoken));
assert.ok(!hints.some(h=>h.includes("30 right")));
assert.equal(interpretTransmission("quack field traffic",{},ctx),"quack field traffic");
const field={voice:true,airport:createAirport("KSQF")};
for(const name of ["Boulder Field","Bakersfield","Lake Field","Clark Field","Midfield","Quack Tower"]){
  const text=name+" traffic, Skyhawk, "+name;
  assert.equal(interpretTransmission(text,{ctafClosing:true},field),text);
}
const middle="Skyhawk passing Quack Field northbound";
assert.equal(interpretTransmission(middle,{ctafClosing:true},field),middle);
const sessions=[];
globalThis.window={SpeechRecognitionPhrase:class{},SpeechRecognition:class{
  phrases=[];
  start(){sessions.push(this)}
}};
const mic=createSpeechRecognizer();
let ends=0;
mic.start({hints,onEnd:()=>ends++});
assert.ok(sessions[0].phrases.length);
sessions[0].onerror({error:"phrases-not-supported"});
sessions[0].onend();
assert.equal(ends,0);
assert.equal(sessions[1].phrases.length,0);
sessions[1].onend();
assert.equal(ends,1);
console.log("Aviation vocabulary, alternate hypotheses, negations and incorrect readbacks passed");
