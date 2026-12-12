// Each random draw keeps its original teaching objective, but places it in a
// longer sequence. The flight seed fixes the choices for Restart lesson.
import {AIRPORTS} from "./airports.js?v=f120f2b0ec";
const pick=list=>list[Math.floor(Math.random()*list.length)];
const check=(...keys)=>keys.map(k=>({label:k.split("|")[0],any:k.split("|"),critical:true}));
const right={runway:"28R",runwayCritical:true};
const field={runway:"30",runwayCritical:true};
const landing={...right,keywords:check("cleared to land|cleared land")};

export function buildEncounter(anchor,cases,cs,weather,options) {
  const airport=AIRPORTS[anchor.airportId], key=anchor.id.slice(6);
  const run={steps:[],initialTraffic:[],altitudeOverride:{}};
  const who=cs.fullSpoken;
  let position;
  const push=(...steps)=>run.steps.push(...steps);
  function part(name,start=false) {
    const meta=cases.find(m=>m.id==="radio-"+name);
    const scene=meta.build(cs,weather,undefined,options);
    if(start) {
      run.startNode=position=scene.startNode;
      run.startFreq=scene.startFreq;
      run.initialTraffic=scene.initialTraffic;
    } else if(scene.initialTraffic.length) scene.steps[0].stageTraffic=scene.initialTraffic;
    Object.assign(run.altitudeOverride,scene.altitudeOverride);
    push(...scene.steps);
    return scene;
  }
  function move(prompt,label,path,wrong,lesson,trafficMoves) {
    const choices=[{label,path,correct:true,trafficMoves}];
    if(wrong) choices.push({label:wrong,lesson,correct:false,incursion:true});
    push({id:"move-"+run.steps.length,kind:"taxi",prompt,choices,routeHint:[position,...path]});
    position=path.at(-1);
  }
  function call(freqKey,prompt,phrase,spec,other,instruction) {
    const station=airport.freqs[freqKey].label;
    const ctaf=freqKey==="ctaf";
    const initial=!instruction;
    const chunks=initial?[ctaf?"Squawk Field traffic":station,who,phrase,...(ctaf?["Squawk Field"]:[])]:[phrase,who];
    const id="exchange-"+run.steps.length;
    if(instruction)push({kind:"listen",freqKey,id:id+"-listen",prompt:"Listen for the next instruction from "+station+".",
      broadcast:{role:freqKey,speaker:station,text:who+", "+instruction+"."}});
    push({id,kind:initial?"transmit":"readback",freqKey,prompt,hint:chunks.join(", ")+".",
      evalSpec:{callsign:true,allowAbbrev:false,...(initial&&{facility:[ctaf?"Squawk Field":station],facilityCritical:true}),ctafClosing:ctaf,...spec},
      builder:chunks.map((chunk,i)=>({label:chunk===who?"Aircraft":chunk===phrase?"Message":i?"Closing":"Station",
        opts:chunk===phrase?[phrase,other]:[chunk]}))});
  }
  function report(leg,extra="") {
    call("ctaf","Announce "+leg+" Runway 30"+extra+".",leg+" Runway 30"+extra,
      {...field,keywords:check(leg,...(extra?["full stop"]:[]))},"departing the pattern");
  }
  function departField() {
    const local=key==="local" || (key!=="depart" && Math.random()<.5);
    part("ramp",true);
    move("Taxi via Alfa and complete the run-up.","Stop behind the hold line",["twy_a_w","twy_a_mid","twy_a_a3","twy_a_e","hs_30"],
      "Turn onto the runway","Check final and base before entering. A taxi announcement does not reserve the runway.",
      [{id:"visitor",path:["dw_30_ext","base_30","final_30","short_fin"],durationMs:5600}]);
    // Keep the same arrival in view and on frequency through landing.
    const arriving=run.initialTraffic[0];
    const identity=run.steps[0].broadcast.text.split(", ")[1];
    function sameTraffic(scene,node) {
      const listen=scene.steps[0];
      listen.stageTraffic=[{...arriving,nodeId:node}];
      listen.broadcast.speaker=arriving.label;
      listen.broadcast.role=arriving.role;
      listen.broadcast.text=listen.broadcast.text.replace(/traffic, [^,]+,/,"traffic, "+identity+",");
    }
    sameTraffic(part("wait"),"short_fin");
    move("A landing aircraft is crossing the threshold. What will you do?","Wait until it clears",[position],
      "Line up behind it","Stay behind the line until the landing traffic is clear.",
      [{id:"visitor",path:["rwy_30_td","rwy_30_mid","rwy_30_ex","clear_mid"],durationMs:4200}]);
    sameTraffic(part(local?"local":"depart"),"clear_mid");
    move("You have checked the approach and runway again.","Depart Runway 30",["rwy_30_lu","rwy_30_mid","upwind_30","cross_30",local?"dw_30":"dep_ne"]);
    if(local)report("right downwind");
  }
  function arriveField() {
    const far=key==="overfly" || (!["inbound","merge"].includes(key)&&Math.random()<.45);
    part(far?"overfly":"inbound",true);
    const clear=[{id:"visitor",path:[...(far?["dw_30_ext","base_30"]:[]),"final_30","short_fin","rwy_30_td","rwy_30_mid","rwy_30_ex","clear_mid"],durationMs:5100}];
    if(far){
      move("The pattern is at 1,000 ft. You have checked for higher traffic.","Cross midfield at 1,500 ft",["midfield_over"],
        "Descend into downwind","Keep above the traffic pattern until well clear of it.",clear);
      call("ctaf","Report crossing midfield at 1,500 ft for a teardrop to right downwind Runway 30.",
        "overflying midfield, 1,500, teardrop for right downwind Runway 30",{...field,altitude:1500,keywords:check("midfield","right downwind")},"right base Runway 30");
      move("Clear the pattern before descending.","Teardrop to the 45",["teardrop_out","entry_45"]);
    }else move("Approach the 45 at pattern altitude.","Descend to the entry",["entry_45"],null,null,clear);
    const merge=key==="merge"||(!["spacing","occupied"].includes(key)&&Math.random()<.5);
    if(merge)part("merge");
    move("You have visually confirmed adequate spacing.","Join right downwind",["dw_30"],null,null,
      merge?[{id:"visitor",path:["dw_30_ext","base_30","final_30"],durationMs:3800}]:null);
    if(merge)report("right downwind");
    else part("spacing");
    move("The traffic passes you on final. Allow space before turning.","Extend downwind",["dw_30_ext"],
      "Cut in ahead","Keep the arriving aircraft in sight and sequence behind it.",
      [{id:"visitor",path:[...(!merge?["final_30"]:[]),"short_fin","rwy_30_td","rwy_30_mid"],durationMs:4100}]);
    move("Check final and start your descent.","Fly right base",["base_30"]);
    report("right base");
    move("Scan final and check the runway.","Turn final",["final_30"]);
    report("final",", full stop");
    const go=key==="occupied"||(key!=="clear"&&Math.random()<.4);
    if(go){
      const prior=run.steps.findLast(s=>s.broadcast);
      const blocked=part("occupied").steps[0];
      blocked.stageTraffic=prior.stageTraffic.map(a=>({...a,nodeId:"rwy_30_mid"}));
      blocked.broadcast.speaker=prior.broadcast.speaker;
      blocked.broadcast.role=prior.broadcast.role;
      blocked.broadcast.text=prior.broadcast.text.split(", ").slice(0,2).join(", ")+", still on Runway 30, Squawk Field.";
      move("Continue the go-around and rejoin when safe.","Climb and rejoin right traffic",["low_30","upwind_30","cross_30","dw_30"],"Land behind the traffic","The runway is occupied.");
      report("right downwind");
    } else {
      move("You see the other aircraft turn off and clear the hold line. The runway is clear.","Land and exit on Alfa",["short_fin","rwy_30_td","rwy_30_a3","clear_a3"],null,null,
        [{id:"visitor",path:["rwy_30_ex","clear_mid","twy_a_mid","twy_a_w"],durationMs:1700}]);
      part("clear");
    }
  }
  function departTower() {
    if(key==="crossing"){
      part("crossing",true);
      move("You have a crossing instruction at Foxtrot. Where does it end?","Cross and clear at Foxtrot",["cross_28r","clear_f_s"],
        "Continue onto the far runway","The crossing instruction covers only the near runway.");
      call("ground","Read back the route and the far runway.","Runway 28L, taxi via Alfa Mike",
        {runway:"28L",runwayCritical:true,taxiways:["A","M"],taxiCritical:true},"cross Runway 28L","Runway 28L, taxi via Alfa Mike");
      move("Follow the route you copied.","Taxi and hold short",["twy_a_f","twy_a_c","twy_a_d","twy_a_m","hs_28l"]);
      call("tower","Switch to Tower and report ready at Mike for Runway 28L.","holding short Runway 28L at Mike, ready for departure",
        {holdShort:"28L",keywords:check("Ready for departure|ready|departure")},"holding short Runway 28R");
      call("tower","Read back your clearance.","Runway 28L, cleared for takeoff",
        {runway:"28L",runwayCritical:true,keywords:check("cleared for takeoff|cleared takeoff")},"line up and wait","Runway 28L, cleared for takeoff");
      move("Final and runway checked.","Depart on the far runway",["rwy_28l_lu","rwy_28l_md","upwind_28l"]);
      return;
    }
    const interruptions=["unfamiliar","intersection","give-way"];
    const stop=interruptions.includes(key)?key:pick([null,null,...interruptions]);
    part("taxi",true);
    move("Check the diagram before moving.","Join Bravo",["ramp_edge","twy_b_w"]);
    if(stop==="give-way")part(stop);
    else if(stop) {
      move("Continue on Bravo.","Stop at Foxtrot",["twy_b_f"]);
      part(stop);
    }
    if(stop)call("ground","The conflict is resolved. Read back the revised taxi instruction.","Runway 28R, taxi via Bravo Mike",
      {...right,taxiways:["B","M"],taxiCritical:true},"Runway 28R, cleared for takeoff","Runway 28R, taxi via Bravo Mike");
    move("Finish your checks and taxi to Mike.","Hold short at Mike",[...(position==="twy_b_w"?["twy_b_f"]:[]),"twy_b_c","twy_b_d","runup","twy_b_m","hs_28r"],
      "Enter the runway","Taxi instructions stop at the hold line.");
    if(key==="blocked"||(!["short","lineup"].includes(key)&&Math.random()<.35)){
      call("tower","Switch to Tower. Report ready at Mike for Runway 28R.","holding short Runway 28R at Mike, ready for departure",
        {holdShort:"28R",keywords:check("Ready for departure|ready|departure")},"lined up Runway 28R");
      part("blocked");
    }else part("short");
    const lineup=key==="lineup" || (key!=="straight" && Math.random()<.45);
    if(lineup){
      part("lineup");
      move("The landing traffic has cleared. What has Tower authorized?","Line up and wait",["rwy_28r_lu"],
        "Begin the takeoff roll","Wait for a separate takeoff clearance.");
    }
    part("straight").steps[0].prompt="Listen for a restriction on your departure turn.";
    move("Depart on the assigned heading.","Maintain runway heading",[...(lineup?[]:["rwy_28r_lu"]),"rwy_28r_md","upwind_28r"],"Turn immediately","Wait for Tower to issue the turn.");
  }
  function arriveTower() {
    const start=key==="continue"?pick(["base","searching"]):["base","searching","sighted","option"].includes(key)?key:pick(["base","searching","sighted"]);
    const first=part(start,true);
    const following=first.initialTraffic.length && (options?.contact || start)==="sighted";
    if(start==="option"){
      call("tower","You have decided on a full stop. Advise Tower before turning base.","right downwind Runway 28R, full stop",
        {...right,keywords:check("full stop")},"touch and go");
    } else if(!following){
      move("At your normal turn point, who is responsible for calling base?","Keep extending",["extend_28r"],"Turn base now","Tower said it would call the turn.",
        first.initialTraffic.length?[{id:"on-final",path:["final_28r","short_fin","rwy_28r_td","rwy_28r_md","rwy_28r_ex","clear_f"],durationMs:3800,removeOnDone:true}]:null);
      call("tower","Acknowledge the turn.","turning right base now",{keywords:check("right base")},"turning left base","turn right base now");
    }
    const delayed=!following && start!=="option";
    move("Check final before turning.","Fly right base to final",delayed
      ? ["wide_base","final_2mi"] : ["dw_ext","base_28r","final_28r"],null,null,
      following?[{id:"on-final",path:["final_28r","short_fin","rwy_28r_td","rwy_28r_md","rwy_28r_ex","clear_f"],durationMs:4500,removeOnDone:true}]:null);
    if(delayed){
      part("continue");
      position="final_28r";
    }
    if(key==="around"||(!["combined","transfer","parking"].includes(key)&&Math.random()<.33)){
      move("Monitor the runway as you descend.","Continue to short final",["short_fin"]);
      part("around");
      move("Fly the go-around before changing frequency.","Climb on runway heading",["go_around","upwind_28r"],"Continue to land","The go-around supersedes the landing clearance.");
      call("tower","Acknowledge the new pattern instruction.","making right traffic",{keywords:check("right traffic|right closed traffic")},"left traffic","make right traffic");
      move("When safe, return to the assigned pattern.","Rejoin right downwind",["crosswind","dw_mid"]);
    }else{
      move("You have landing clearance and verify the runway is clear.","Land and clear on Foxtrot",["short_fin","rwy_28r_td","rwy_28r_md","rwy_28r_ex","clear_f"]);
      if(key==="combined"||(!["transfer","parking"].includes(key)&&Math.random()<.35))part("combined");
      else {part("transfer");part("parking").steps[0].prompt="Switch to Ground. Report clear of Runway 28R on Foxtrot and request taxi to the FBO.";}
      move("Follow the assigned route to parking.","Taxi via Bravo",["twy_b_f","twy_b_w","ramp_edge","ramp"]);
    }
  }
  function arrivalBoundary() {
    part(key,true);
    if(key==="entry-ksqm"){
      move("Enter the assigned pattern.","Join right downwind",["dw_entry","dw_mid"]);
      call("tower","Make the requested midfield report.","midfield right downwind Runway 28R",{...right,keywords:check("midfield","right downwind")},"right base Runway 28R");
      call("tower","Read back the landing clearance.","Runway 28R, cleared to land",landing,"Runway 28L, cleared to land","Runway 28R, cleared to land");
      move("Follow the clearance and verify the runway is clear.","Land and exit",["dw_ext","base_28r","final_28r","short_fin","rwy_28r_td","rwy_28r_md","rwy_28r_ex","clear_f"]);
    } else if(key==="vector"){
      const vector=run.steps.splice(0);
      call("approach","You’re receiving flight following and can’t find the reported traffic. Respond accurately.",
        "negative contact",{trafficReport:"unseen"},
        "traffic in sight","traffic twelve o’clock two miles same altitude");
      push(...vector);
      call("approach","Traffic is no longer a factor. Acknowledge the end of vectors.",
        "resuming own navigation",{keywords:check("own navigation|own nav")},"holding position","traffic no factor, resume own navigation");
      call("approach","Acknowledge both the transponder and frequency instructions.",
        "squawk VFR, frequency change approved",{keywords:check("vfr|1200","frequency change|change approved")},"remaining this frequency",
        "radar service terminated, squawk VFR, frequency change approved");
    } else {
      const bravo=airport.id==="KSQI";
      move("What can you do with the last instruction?","Remain clear of the airspace",[position],"Enter the airspace","The restriction applies even when ATC uses your callsign.");
      const clearance=bravo?"cleared into Bravo airspace, proceed direct":"proceed direct";
      call("approach","Traffic has moved on. Read back the new authorization.",clearance,
        {keywords:check("direct",...(bravo?["cleared into bravo|cleared into the bravo|cleared into class bravo"]:[]))},
        "remaining outside",clearance);
      call("approach","Copy the handoff and read back the frequency.","tower one one eight point one",
        {freq:"118.1"},"ground one two one point seven","contact "+(bravo?"International ":"")+"tower one one eight point one");
      const ft=run.altitudeOverride.outside,alt=ft.toLocaleString("en-US");
      call("tower","Switch to Tower. Report 12 miles east at "+alt+" ft for a full stop.",
        "twelve miles east, "+alt+", inbound full stop",{altitude:ft,keywords:check("12 miles east","full stop|to land|landing")},"inbound");
      call("tower","Read back your pattern entry and reporting point.","right downwind Runway 28R, report midfield",
        {...right,keywords:check("right downwind","midfield")},"left downwind Runway 28L","enter right downwind Runway 28R, report midfield");
      move("Join the assigned pattern at 1,000 feet.","Join right downwind",["dw_entry","dw_mid"]);
      call("tower","Make the requested midfield report.","midfield right downwind Runway 28R",{...right,keywords:check("midfield","right downwind")},"right base Runway 28R");
    }
  }
  if(airport.id==="KSQF") (["ramp","wait","local","depart"].includes(key)?departField:arriveField)();
  else if(key.startsWith("entry-")||key==="vector")arrivalBoundary();
  else if(["taxi","unfamiliar","give-way","intersection","crossing","short","blocked","lineup","straight"].includes(key))departTower();
  else arriveTower();
  return run;
}
