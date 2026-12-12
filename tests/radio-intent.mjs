import assert from "node:assert/strict";
import {buildCallsign,speakRunway} from "../radio/js/callsign.js";
import {normalizeAviationText,evaluateTransmission,interpretTransmission} from "../radio/js/evaluator.js";
import {repairPilotSpeech,repairManeuverLinks,matchRadioPhrases,speechHints} from "../radio/js/radio-lexicon.js";
import {MISSION_CATALOG} from "../radio/data/missions.js";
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

// Regression from a P1 midfield crossing. The decoder must never consult the
// assigned runway or altitude to choose "for a" over "four eight".
{
  const airport=createAirport("KSQF",{field:3}),weather=randomWeather("KSQF",airport);
  const overfly=situations.find(m=>m.id==="radio-overfly");
  const scene=buildEncounter(overfly,situations,callsign,weather,{});
  const spec=runwayPlan("KSQF",{field:3}).scenario(scene).steps.find(s=>s.evalSpec?.altitude===1500).evalSpec;
  const context={voice:true,airport,callsign,weather};
  const report=(alt,link)=>"squawk field traffic skyhawk five seven five yankee crossing midfield at "+alt+" "+link+" teardrop to right downwind runway three squawk field";
  const grade=text=>evaluateTransmission(text,spec,context);
  const standard="one thousand five hundred";
  for(const alt of [standard,"one five hundred","fifteen hundred","1,500"]){
    for(const link of ["four eight","for eight","four a","for a","for","four"]){
      const text=report(alt,link),decoded=interpretTransmission(text,spec,context);
      const article=link.includes(" ")?"for a":"for";
      assert.equal(decoded.toLowerCase(),report(alt,article));
      assert.equal(repairManeuverLinks(decoded),decoded);
      assert.ok(normalizeAviationText(decoded).digitText.includes("1500 "+article+" teardrop to right downwind runway 3"));
      const result=grade(text);
      assert.equal(result.score,100,text);
      assert.equal(result.polishTips.some(t=>t.includes(standard)),alt==="one five hundred" || alt==="fifteen hundred",text);
    }
  }
  const example=report(standard,"four eight");
  assert.equal(interpretTransmission(example,spec,{...context,voice:false}),example);
  assert.ok(!grade(report("one thousand six hundred","four eight")).passed);
  assert.ok(!grade(report("","four eight")).passed);
  assert.ok(!grade(example.replace("runway three","runway four")).passed);
  assert.ok(!grade(example.replace("right downwind","left downwind")).passed);
  assert.ok(!grade(example.replace("five seven five","four eight five")).passed);
  for(const maneuver of ["touch and go","full stop","low approach","right downwind","left base"]){
    const text="inbound at four thousand five hundred four eight "+maneuver;
    assert.equal(repairManeuverLinks(text),text.replace("four eight","for a"));
  }
  for(const text of ["runway one four eight miles out","skyhawk four eight yankee","heading zero four eight",
    "squawk one two four eight","one two four point four eight","inbound four eight miles northeast",
    "at four thousand eight hundred","midfield four eight hundred","runway four eight teardrop"]){
    assert.equal(repairManeuverLinks(text),text);
  }
}
console.log("P1 maneuver links, altitude coaching and protected number groups passed.");

// The same "cross" sound can be a clipped airborne leg or a ground instruction.
{
  const meta=MISSION_CATALOG.find(m=>m.id==="sqf-pattern-first");
  const run=meta.build(callsign,{},"guided",{intents:["tng"]});
  const words=(leg,rwy,intent)=>"squawk field traffic skyhawk five seven five yankee "+leg+" runway "+rwy+" "+intent+" squawk field";
  const staying="remaining in the pattern";
  const screenshot=words("right cross","two","remaining the pattern");
  assert.equal(repairPilotSpeech(screenshot),words("right crosswind","two",staying));
  for(let n=1;n<=36;n++){
    const ctx={voice:true,airport:createAirport("KSQF",{field:n}),callsign,airborneCTAF:true};
    const spec=runwayPlan("KSQF",{field:n}).scenario(run).steps.find(s=>s.id==="pf-tng-crosswind").evalSpec;
    const grade=(text,opts)=>evaluateTransmission(text,spec,{...ctx,...opts});
    const runway=speakRunway(n);
    for(const leg of ["right cross","turning right cross","right cross for","right crosswind","right cross win","right cross one"]){
      for(const stay of [staying,"remaining the pattern","remaining in pattern","staying the pattern","remaining the traffic pattern","closed traffic"]){
        const raw=words(leg,runway,stay);
        const result=grade(raw);
        assert.equal(result.score,100,raw+" "+result.summary);
        assert.equal(result.checklist.filter(c=>c.ok).length,6);
      }
    }
    const clipped=words("right cross",runway,"remaining the pattern");
    assert.equal(grade(clipped,{voice:false}).passed,false);
    assert.equal(grade(clipped,{airborneCTAF:false}).passed,false);
    assert.equal(grade(clipped.replace("five seven five","five eight five")).passed,false);
    assert.equal(grade(words("right cross",speakRunway(n%36+1),staying)).passed,false);
    for(const leg of ["cross","crossing","left cross","right downwind","right base","not right cross","not right crosswind"]){
      assert.equal(grade(words(leg,runway,staying)).passed,false,leg);
    }
    for(const stay of ["not remaining the pattern","not in the pattern","leaving the pattern","departing the traffic pattern"]){
      assert.equal(grade(words("right crosswind",runway,stay)).passed,false,stay);
    }
    assert.equal(grade(words("right crosswind",runway,"")).perfect,false);
  }
  const ground={voice:true,airport:createAirport("KSQR"),callsign,airborneCTAF:false};
  for(const raw of ["cross runway two","right cross runway two","runway two eight right cross runway two eight left",
    "taxi right cross runway two","hold short runway two right cross runway two left","turning right cross runway two at bravo"]){
    assert.equal(repairPilotSpeech(raw,false),raw);
    assert.doesNotMatch(matchRadioPhrases(raw,ground),/crosswind/i);
  }
  assert.equal(repairPilotSpeech("cross runway two",true),"cross runway two");
  assert.equal(repairPilotSpeech("runway two right cross runway three",true),"runway two right cross runway three");
  assert.equal(repairPilotSpeech("turning left cross runway two",true),"turning left crosswind runway two");
  const crossing="cross runway two eight right at foxtrot skyhawk five seven five yankee";
  const spec={callsign:true,crossRunway:"28R",crossAt:"F"};
  assert.ok(evaluateTransmission(crossing,spec,ground).perfect);
  assert.ok(!evaluateTransmission(crossing.replace("cross","right crosswind"),spec,ground).passed);
}
console.log("Crosswind and pattern intentions passed on all 36 runways with ground crossing checks.");
