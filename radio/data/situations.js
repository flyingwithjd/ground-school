import {buildEncounter} from "./encounters.js?v=f120f2b0ec";
// Short radio exchanges, in teaching order. All distances, positions and runway
// references use the same airport frame as the full flights (runwayPlan).
import {AIRPORTS} from "./airports.js?v=f120f2b0ec";
const traffic=[
  ["Bonanza eight eight Bravo","Bonanza 88B","bonanza","traffic2"],
  ["Skyhawk five zero niner Kilo","Skyhawk 509K","c172","traffic3"],
  ["Cherokee four one two Mike","Cherokee 412M","lowwing","traffic1"]
];
const pick=list=>list[Math.floor(Math.random()*list.length)];
const kw=(...items)=>items.map(item=>{
  const any=item.split("|");
  return {label:any[0],any,critical:true};
});
const rampPosition={
  label:"Starting position (FBO ramp)",any:["ramp","fbo","f b o","parking"],critical:true,
  hint:"Say where you’re parked after your callsign. In this exercise, you’re at the FBO ramp."
};
const rwy={runway:"28R",runwayCritical:true};
const takeoff="cleared for takeoff|cleared takeoff";
const go="going around|go around";
const wait="hold position|holding position|holding here";
const remain="remain outside|remaining outside|stay outside|staying outside|will remain outside";
const cases=[];
function situation(id,title,airportId,startNode,freqKey,script) {
  cases.push({id:"radio-"+id,title,airportId,situation:true,order:cases.length+1,
    badge:AIRPORTS[airportId].freqs[freqKey].short,build(cs,w,realism,{contact}={}) {
      const ap=AIRPORTS[airportId], freq=ap.freqs[freqKey], field=freqKey==="ctaf";
      const call=cs.fullSpoken;
      const steps=[],initialTraffic=[],altitudeOverride={};
      function listen(prompt,text,actor) {
        const role=actor?.[3]||freqKey;
        const broadcast={role,speaker:actor?.[1]||freq.label,text:actor?text:call+", "+text+"."};
        if(actor) broadcast.trafficId="visitor";
        steps.push({kind:"listen",freqKey,prompt,broadcast,nextLabel:"Your call →"});
      }
      function hear(node,phrase,prompt) {
        const actor=pick(traffic.filter(a=>a[1]!==cs.displayFull));
        initialTraffic.push({id:"visitor",nodeId:node,model:actor[2],role:actor[3],label:actor[1]});
        listen(prompt,`Squawk Field traffic, ${actor[0]}, ${phrase}, Squawk Field.`,actor);
      }
      function say(prompt,phrase,distractor,spec={},reply) {
        const readback=!field && steps.length>0;
        const chunks=field?["Squawk Field traffic",call,phrase,"Squawk Field"]:
          readback?[phrase,call]:[freq.label,call,phrase];
        const builder=chunks.map(part=>part===phrase?{label:readback?"Readback":"Message",opts:[part,distractor]}:
          part===call?{label:"Aircraft",opts:[call,cs.abbrevSpoken===call?"November five five Echo":cs.abbrevSpoken]}:
          {label:part==="Squawk Field"?"Close":"Station",opts:[part]});
        const step={kind:readback?"readback":"transmit",freqKey,prompt,hint:chunks.join(", ")+".",builder,
          evalSpec:{callsign:true,allowAbbrev:false,...(!readback && {facility:[field?"Squawk Field":freq.label],facilityCritical:true}),
            ...(field && {ctafClosing:true,runway:"30",runwayCritical:true}),...spec}};
        if(reply) step.atcReply={role:freqKey,speaker:freq.label,text:call+", "+reply+"."};
        steps.push(step);
        return step;
      }
      function level(values) {
        const ft=pick(values);
        altitudeOverride[startNode]=ft;
        return {ft,alt:ft.toLocaleString("en-US")};
      }
      if(id==="sighted" || id==="searching") {
        const actor=id==="searching"?traffic[2]:traffic[0];
        initialTraffic.push({id:"on-final",nodeId:"final_2mi",model:actor[2],role:actor[3],label:actor[1]});
      }
      script({hear,listen,say,level,info:w.atisWord,contact});
      steps.forEach((step,i)=>step.id=id+"-"+i);
      return {startNode,startFreq:freq.freq,initialTraffic,altitudeOverride,steps};
    }});
}
const field=(id,title,node,fn)=>situation(id,title,"KSQF",node,"ctaf",fn);
const tower=(id,title,node,fn)=>situation(id,title,"KSQR",node,"tower",fn);
const ground=(id,title,node,fn)=>situation(id,title,"KSQR",node,"ground",fn);

// AIM 4-1-9, AC 90-66C. CTAF reports describe intentions, never grant permission.
field("ramp","Around a blind hangar","ramp",({hear,say})=>{
  hear("dw_30","right downwind Runway 30","You’re at the FBO. Listen before taxiing.");
  say("The taxiway is clear. Announce where you’re starting and which runway you’ll taxi to.",
    "FBO ramp, taxiing to Runway 30","ready for departure",{keywords:[rampPosition,...kw("taxiing|taxi")]});
});
field("wait","Traffic on short final","hs_30",({hear,say})=>{
  hear("short_fin","short final Runway 30","You’re ready to depart. Listen before the hold line.");
  say("Reassure the landing pilot you’ll stay behind the line at Runway 30.",
    "holding short Runway 30","taking Runway 30",{runway:null,holdShort:"30"});
});
for(const closed of [false,true]) field(closed?"local":"depart",closed?"Staying in the pattern":"Leaving the area","hs_30",({hear,say})=>{
  hear("clear_mid","clear of Runway 30 on Alfa","You’re holding short. Listen for the arrival to clear.");
  const intent=closed?"right closed traffic":"departure to the north";
  say("You’ve checked both ways. Final, base and Runway 30 are clear. Announce taking it for "+intent+".",
    "taking Runway 30, "+intent,"holding short Runway 30",
    {keywords:kw("taking|departing|entering|rolling",closed?"right closed traffic|right traffic|right pattern":"north|northbound")});
});
field("inbound","Joining from the pattern side","inbound_ne",({hear,say,level})=>{
  const {ft,alt}=level([2500,3000,3500,4200,4500]);
  hear("base_30","right base Runway 30","Weather checked. Listen for the runway in use.");
  say(`You’re 10 miles northeast at ${alt} ft. Announce your plan to join right downwind Runway 30.`,
    `ten miles northeast, ${alt}, inbound right downwind Runway 30`,"inbound for the active",
    {altitude:ft,keywords:kw("10 miles northeast","right downwind")});
});
field("overfly","Arriving from the far side","inbound_sw",({hear,say,level})=>{
  const {ft,alt}=level([3000,3500,4200,4500]);
  hear("dw_30","right downwind Runway 30","You’re on the opposite side of the field. Check the pattern.");
  say(`Eight miles southwest at ${alt} ft. Announce an overflight of midfield above the pattern for right downwind Runway 30.`,
    `eight miles southwest, ${alt}, crossing midfield above the pattern, right downwind Runway 30`,"straight in Runway 30",
    {altitude:ft,keywords:kw("8 miles southwest","midfield|overhead|overfly","right downwind")});
});
field("spacing","A faster arrival","dw_30",({hear,say})=>{
  hear("final_3mi","three mile straight in Runway 30, full stop","You’re abeam the numbers. Locate the arrival before turning.");
  say("You have the straight-in traffic in sight. Announce extending right downwind Runway 30 to follow.",
    "right downwind Runway 30, extending to follow","turning right base Runway 30",{keywords:kw("right downwind","extend|extending|follow|following")});
});
field("merge","Two joining downwind","entry_45",({hear,say})=>{
  hear("dw_30","right downwind Runway 30","You’re still outside the pattern on the 45. Spot the conflicting traffic.");
  say("You see the traffic. Announce you’ll stay outside the pattern and follow it onto right downwind Runway 30.",
    "staying outside the pattern, will follow on right downwind Runway 30","turning base Runway 30",{keywords:kw("right downwind","outside|remain clear|staying clear","follow|following|behind")});
});
field("occupied","Runway still occupied","final_30",({hear,say})=>{
  hear("rwy_30_mid","still on Runway 30","You’re on final. Listen for the aircraft ahead.");
  say("The runway is occupied and you’re going around on Runway 30. Fly first. When able, announce the go-around and identify yourself.",
    "going around Runway 30","landing Runway 30",{ctafGoAround:true,keywords:kw(go)});
});
field("clear","Tail past the line","clear_mid",({hear,say})=>{
  hear("final_3mi","three mile straight in Runway 30, full stop","You’ve turned onto Alfa. Check where the entire aircraft is.");
  say("Your tail has passed the hold line. Report clear of Runway 30 on Alfa.",
    "clear of Runway 30 on Alfa","still on Runway 30",{keywords:kw("clear|cleared|vacated","alfa|alpha")});
});

// AIM 4-3-18. Give the actual instruction after a request, including amendments.
ground("taxi","Taxi from the FBO","ramp",({say,info})=>{
  say(`You’re on the FBO ramp with information ${info}. Tell Ground where you are and request taxi.`,
    `FBO ramp, with information ${info}, request taxi`,"ready for departure",
    {atis:true,keywords:[
      {...rampPosition,hint:"Tell Ground where you’re parked. Add “at the FBO ramp” after your callsign."},
      {label:"Taxi request",any:["taxi"],critical:true,hint:"Tell Ground what you want to do. Ask to taxi from your parking spot."}
    ]},"Runway 28R, taxi via Bravo, Mike");
  say("Read back the assigned runway and taxi route in order.","Runway 28R, taxi via Bravo Mike","Runway 28L, taxi via Mike Bravo",
    {...rwy,taxiways:["B","M"],taxiCritical:true});
});
ground("unfamiliar","Lost on the taxi diagram","twy_b_f",({say})=>{
  say("Stopped at Bravo and Foxtrot, uncertain of the route. Tell Ground where you are and ask for progressive taxi.",
    "at Bravo and Foxtrot, request progressive taxi","taxiing to the ramp",{keywords:kw("bravo","foxtrot","progressive|directions|taxi instructions")},"hold position");
  say("Confirm you’ll stay put while Ground checks.","holding position","continuing taxi",{keywords:kw(wait)});
});
ground("give-way","An unexpected stop","twy_b_w",({listen,say})=>{
  listen("You’re on Bravo, taxiing for departure. Ground has a change.","hold position, give way to the fuel truck");
  say("Acknowledge the stop and the vehicle you’ll wait for.","holding position, giving way to the fuel truck","continuing taxi",{keywords:kw(wait,"truck|vehicle")});
});
ground("crossing","Across the near parallel","hs_28r_f",({listen,say})=>{
  listen("You’re at Foxtrot bound for the far runway. Listen for crossing authority.","hold short Runway 28R");
  say("Read back the restriction. Stay behind the line.","hold short Runway 28R","cross Runway 28R",{holdShort:"28R"},"cross Runway 28R at Foxtrot");
  say("The controller has amended the instruction. Read back the crossing and intersection.",
    "cross Runway 28R at Foxtrot","hold short Runway 28R",{crossRunway:"28R",crossAt:"F"});
});
ground("intersection","Full length needed","twy_b_f",({listen,say})=>{
  listen("Your performance calculation requires the full runway.","can you accept an intersection departure at Foxtrot");
  say("Decline the intersection and request the full runway.","unable, request full length","affirmative",{keywords:kw("unable|negative|cannot","full length|full runway")});
});
tower("short","Departure delayed","hs_28r",({say})=>{
  say("At Mike, ready to depart. Call Tower holding short of Runway 28R.",
    "holding short Runway 28R at Mike, ready for departure","lined up Runway 28R",{holdShort:"28R",keywords:kw("Ready for departure|ready|departure")},"hold short Runway 28R, landing traffic");
  say("Read back the hold instruction with the parallel designator.","hold short Runway 28R","cleared for takeoff Runway 28R",{holdShort:"28R"});
});
tower("lineup","One clearance at a time","hs_28r",({listen,say})=>{
  listen("At the full-length hold line. What exactly has Tower authorized?","Runway 28R, line up and wait");
  say("Read back the runway and instruction. You have no takeoff clearance.",
    "Runway 28R, line up and wait","Runway 28R, cleared for takeoff",{...rwy,keywords:kw("line up and wait|line up wait"),forbid:["takeoff","take off","departing"]});
});
tower("straight","Your turn is delayed","hs_28r",({listen,say})=>{
  listen("You requested a right turn after departure. Listen for an amendment.","Runway 28R, cleared for takeoff, fly runway heading, I will call your turn");
  say("Read back the clearance and initial heading instruction.","Runway 28R, cleared for takeoff, fly runway heading","turning right after departure",
    {...rwy,keywords:kw(takeoff,"runway heading"),forbid:["turning right","turning left"]});
});
tower("blocked","A blocked transmission","hs_28r",({listen,say})=>{
  listen("You’re holding short. A second transmission covers the end of Tower’s call.","Runway 28R");
  say("You missed the instruction. Ask for a repeat.","say again","cleared for takeoff Runway 28R",{requestRepeat:true,keywords:kw("say again|repeat|missed|blocked")},"hold short Runway 28R");
  say("Now read back the complete restriction.","hold short Runway 28R","cross Runway 28R",{holdShort:"28R"});
});
tower("option","Another circuit","dw_mid",({say})=>{
  say("Established on right downwind Runway 28R. Tower asked for a midfield report. Request the option.",
    "midfield right downwind Runway 28R, request the option","full stop",{...rwy,keywords:kw("right downwind","option")},"Runway 28R, cleared for the option");
  say("Read back the option clearance.","Runway 28R, cleared for the option","Runway 28L, cleared to land",
    {...rwy,keywords:kw("cleared for the option|cleared option|cleared for option")});
});
tower("base","Wait for the base call","dw_mid",({listen,say})=>{
  listen("You’re on right downwind. Listen for a sequencing instruction.","extend downwind, I will call your base");
  say("Acknowledge the extension and who will call the turn.","extending downwind, you’ll call my base","turning base now",
    {keywords:kw("extend|extending","base"),forbid:["turning base"]});
});
// The example shows one possible report. The pilot's report drives sequencing.
for(const exampleSeen of [false,true]) tower(exampleSeen?"sighted":"searching",exampleSeen?"Bonanza on final":"Cherokee on final","dw_mid",({listen,say,contact})=>{
  listen("You’re on downwind. Tower points out traffic on final.","traffic on a two mile final, report in sight");
  const prompt="Look for the aircraft on two-mile final. Report whether you can see it. A map symbol alone doesn’t count.";
  if(contact ? contact==="sighted" : exampleSeen) {
    say(prompt,"traffic in sight","traffic no factor",{trafficReport:"sequence"},
      "follow that traffic, number two, Runway 28R, cleared to land");
    say("Read back the sequence, runway and landing clearance.","number two, Runway 28R, cleared to land","number one, Runway 28L",
      {...rwy,keywords:kw("number two|number 2|following|follow","cleared to land|cleared land")});
  } else {
    say(prompt,"negative contact","traffic no factor",{trafficReport:"sequence"},
      "extend downwind, I will call your base");
    say("Acknowledge the spacing instruction.","extending downwind, you’ll call my base","turning base now",{keywords:kw("extend|extending","base")});
  }
});
tower("continue","Still waiting to land","final_2mi",({listen,say})=>{
  listen("Two-mile final. Listen for what Tower authorizes.","Runway 28R, continue");
  const continuing=say("Acknowledge the runway and continue the approach. You still need landing clearance.",
    "continuing Runway 28R","cleared to land Runway 28R",{...rwy,keywords:kw("continue|continuing"),forbid:["cleared","landing"]},
    "Runway 28R, cleared to land");
  continuing.replyPath=["final_28r"];
  say("One mile final. Read back the landing clearance.","Runway 28R, cleared to land","Runway 28L, cleared to land",{...rwy,keywords:kw("cleared to land|cleared land")});
});
tower("around","A late change on final","final_28r",({listen,say})=>{
  listen("You were cleared to land. An aircraft is slow to exit.","go around, fly runway heading");
  say("Fly first. When able, acknowledge both parts of the instruction.","going around, runway heading","continuing to land",
    {keywords:kw(go,"runway heading"),forbid:["cleared to land","continuing to land"]});
});
tower("transfer","Leaving the runway","clear_f",({listen,say})=>{
  listen("You’ve fully cleared on Foxtrot. Listen for a frequency change.","contact ground one two one point seven");
  say("Read back the frequency before switching.","ground one two one point seven","ground one two one point niner",{freq:"121.7"});
});
tower("combined","Tower is working Ground","clear_f",({listen,say})=>{
  listen("Clear on Foxtrot with the FBO in sight. Listen for the frequency instruction.","taxi to the FBO via Bravo, stay with me");
  say("Confirm the taxi route and that you’ll stay on Tower.","FBO via Bravo, staying with you","switching to ground",
    {taxiways:["B"],taxiCritical:true,keywords:kw("staying|stay|remaining|remain|this frequency"),forbid:["switching","contact ground"]});
});
ground("parking","Back to parking","clear_f",({say})=>{
  say("You’re clear of Runway 28R on Foxtrot. Request taxi to the FBO.",
    "clear of Runway 28R on Foxtrot, request taxi to the FBO","holding short Runway 28L",
    {...rwy,keywords:kw("clear|vacated","foxtrot","taxi","fbo|parking")},"taxi to the FBO via Bravo");
  say("Read back the route to parking.","FBO via Bravo","FBO via Charlie",{taxiways:["B"],taxiCritical:true,keywords:kw("fbo|parking")});
});
for(const [id,name,station] of [["KSQM","Delta","tower"],["KSQR","Charlie","approach"],["KSQI","Bravo","approach"]]) {
  const bravo=id==="KSQI";
  situation("entry-"+id.toLowerCase(),name+" arrival",id,"outside",station,({say,info,level})=>{
    const {ft,alt}=level([2500,3000,3500,4500]);
    const airport=AIRPORTS[id].name;
    const request=bravo?"request Bravo clearance, full stop":"inbound full stop";
    say(`Outside Class ${name}, 12 miles east at ${alt} ft with ${info}. Contact ${AIRPORTS[id].freqs[station].label} for a full stop at ${airport}.${bravo?" Request Bravo entry.":""}`,
      `twelve miles east, ${alt}, with information ${info}, ${request}`, "inbound with the weather",
      {atis:true,altitude:ft,keywords:kw("12 miles east","full stop|to land|landing",...(bravo?["bravo|class b"]:[]))},
      bravo?"remain outside Bravo airspace":id==="KSQM"?"enter right downwind Runway 28R, report midfield":"remain outside Charlie airspace");
    if(id==="KSQM") say("Read back the assigned pattern entry and report point.",
      "right downwind Runway 28R, report midfield","left downwind Runway 28L",{...rwy,keywords:kw("right downwind","midfield")});
    else say("They used your callsign, but also gave a restriction. Acknowledge it.",
      "remaining outside "+name+" airspace","cleared into "+name,{keywords:kw(remain,name+"|class "+name[0]),forbid:["cleared","entering"]});
  });
}
situation("vector","A vector for traffic","KSQR","outside","approach",({listen,say,level})=>{
  const {alt,ft}=level([2500,3000,3500,4500]);
  const newAlt=ft+500;
  const height=newAlt.toLocaleString("en-US");
  const heading=pick(["zero niner zero","one eight zero","two seven zero","three six zero"]);
  listen(`You’re at ${alt} ft receiving flight following. Conditions permit the change. Copy both numbers.`,
    `fly heading ${heading}, climb and maintain ${height}`);
  say("Read back the heading and assigned altitude.",`heading ${heading}, climbing to ${height}`,"continuing on course",
    {altitude:newAlt,heading:{"zero niner zero":"090","one eight zero":"180","two seven zero":"270","three six zero":"360"}[heading]});
});
export const situations=cases;

// A shuffle bag prevents repeats until each topic has appeared, even across reloads.
export function drawSituation(store) {
  const seen=new Set(store.situationHistory);
  let pool=cases.filter(m=>!seen.has(m.id));
  if(!pool.length) {
    pool=cases.filter(m=>m.id!==store.situationHistory.at(-1));
    seen.clear();
  }
  const meta=pick(pool);
  store.situationHistory=[...seen,meta.id];
  return {...meta,isRandom:true,randomScope:"situation",build:(cs,w,realism,opts)=>buildEncounter(meta,cases,cs,w,opts)};
}
