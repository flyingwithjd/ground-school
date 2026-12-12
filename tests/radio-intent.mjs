import assert from "node:assert/strict";
import {buildCallsign,speakRunway} from "../radio/js/callsign.js";
import {evaluateTransmission,interpretTransmission} from "../radio/js/evaluator.js";
import {matchRadioPhrases,speechHints} from "../radio/js/radio-lexicon.js";
import {buildEncounter} from "../radio/data/encounters.js";
import {situations} from "../radio/data/situations.js";
import {runwayPlan} from "../radio/data/runways.js";
import {createAirport,randomWeather} from "../radio/data/airports.js";

const callsign=buildCallsign("N575Y");
const anchor=situations.find(m=>m.id==="radio-merge");
const call=(leg,rwy)=>`Squawk Field traffic Skyhawk 575 Yankee ${leg} for runway ${rwy} Squawk Field`;
let tested=0;
for(let n=1;n<=36;n++){
  const airport=createAirport("KSQF",{field:n}),weather=randomWeather("KSQF",airport);
  const run=runwayPlan("KSQF",{field:n}).scenario(buildEncounter(anchor,situations,callsign,weather,{}));
  const spec=run.steps.find(s=>s.prompt===`Announce right downwind Runway ${n}.`).evalSpec;
  const ctx={voice:true,callsign,airport,weather};
  const grade=(raw,alternatives=[])=>evaluateTransmission(raw,spec,{...ctx,alternatives});
  const good=call("right downwind",n);
  for(const side of ["right","write","rite","right-hand"]){
    for(const leg of ["down one","down 1","downwon","down Juan","down wynn","down wayne","down-wind","down wind"]){
      for(const runway of [n,speakRunway(n)]){
        const raw=call(side+" "+leg,runway);
        assert.equal(grade(raw).score,100,raw);
        assert.match(interpretTransmission(raw,spec,ctx),/right downwind for runway/i,raw);
        tested++;
      }
    }
  }
  for(const leg of ["left down one","lift down 1","right cross one","right up one","right bass",
    "not right down one","not right downwind","right down","right one","down one","right down one thousand",
    "right down one mile","right down one and a half miles","left downwind right down one"]){
    const raw=call(leg,n);
    assert.ok(!grade(raw,[good]).passed,raw);
  }
  for(const wrong of [n%36+1,n+" right",n+" left",""]){
    const raw=call("right down one",wrong);
    assert.ok(!grade(raw,[good]).passed,raw);
  }
  assert.ok(!grade(good.replace("575","585"),[good]).passed);
  assert.ok(!evaluateTransmission(call("right down one",n),spec,{...ctx,voice:false}).passed);
  assert.ok(!grade(call("right town won",n)).passed);
  assert.ok(grade(call("right town won",n),[good]).perfect);
}
console.log(tested,"voice calls in the randomized downwind encounter passed, with wrong-side, number and leg checks.");

const airport=createAirport("KSQF",{field:23});
const ctx={voice:true,airport,callsign};
const hints=speechHints(airport,callsign);
for(const side of ["left","right"]){
  assert.ok(hints.includes(side+" downwind for runway"));
  assert.ok(hints.includes(side+" crosswind"));
  for(const [heard,expected] of [["down one","downwind"],["cross won","crosswind"],["up one","upwind"]]){
    assert.equal(matchRadioPhrases(side+" "+heard+" runway 23",ctx),side+" "+expected+" runway 23");
  }
}
for(const [raw,read] of [
  ["mid filled rite down one for run weigh to three","midfield right downwind for runway 23"],
  ["right hand base","right base"],["left-hand downwind","left downwind"],
  ["final runway one full stapp","final runway one full stop"],
  ["final runway 23 touch an go","final runway 23 touch and go"],
  ["right down one runway 23 left","right downwind runway 23 left"],
  ["turning right down one for runway one","turning right downwind for runway one"]
]){
  assert.equal(matchRadioPhrases(raw,ctx),read,raw);
}
for(const raw of ["cross one four","cross one","climbing up one thousand","up one mile",
  "right down one eight zero","right down one to five","right down 1.5 miles",
  "right downwind one","Skyhawk one seven two Sierra Papa","heading two three one",
  "hold short of runway one","traffic not in sight","right down one hundred"]){
  assert.equal(matchRadioPhrases(raw,{...ctx,alternatives:[call("right downwind",23)]}),raw,raw);
}
console.log("Pattern phrase interpretation, landing intentions, distances, headings and crossing instructions passed.");
