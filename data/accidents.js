// Accident-lesson library (#/accidents). Each case is a real NTSB final report, retold generically and respectfully:
// no names, no registration numbers, no airports, only the year, the state and the airplane type. Facts come from the
// report's analysis; "cause" is the NTSB's probable cause quoted word for word. Lesson links ("at") are lesson/page ids;
// each listed page shows a "Learn from a real accident" link back here.
const R = (m) => `https://data.ntsb.gov/carol-repgen/api/Aviation/ReportMain/GenerateNewestReport/${m}/pdf`;
export const ACCIDENTS = [
  { id: "fuel", pattern: "Fuel exhaustion", title: "The gauges said three-quarters", ntsb: "ERA12CA036", url: R(82095), year: 2011, state: "Georgia", type: "Cessna 172F", hurt: "1 serious injury, 1 minor",
    story: [
      "Before a 2 hour 15 minute cross-country flight, the private pilot figured he had 3.5 hours of usable fuel at about 8 gallons per hour. During the preflight the fuel gauges read about three-quarters, which he took to mean 20 to 30 gallons.",
      "On the climbout an engine cowling door came open, so he landed, taxied in, secured it and took off again.",
      "About 6 miles from the destination, in a gradual descent, the engine lost all power. The airplane came down into trees in a residential area.",
      "The fuel tanks were intact, and recovery crews drained only 1.5 gallons. The engine showed nothing that would have stopped it running. The pilot believed the airplane held 42 gallons; its owner's manual listed 39, of which 36 were usable." ],
    cause: "The pilot's inadequate preflight planning, which resulted in a total loss of engine power due to fuel exhaustion.",
    breaks: [
      "Know your airplane's usable fuel from its POH, not from memory or another airplane of the same model.",
      "Check the quantity in the tanks with your own eyes or a calibrated dipstick. Fuel gauges are only required to be accurate when they read empty, so verify any other reading (PHAK chapter 7).",
      "An extra takeoff, a return or a headwind spends fuel. When the plan changes, redo the fuel math before you go again.",
      "Plan to land with at least 30 minutes of fuel left in day VFR and 45 at night (14 CFR 91.151), and land early for fuel when the numbers get thin." ],
    src: "NTSB ERA12CA036 final report; 14 CFR 91.103, 91.151; PHAK (FAA-H-8083-25C) chapter 7, Fuel Systems",
    at: ["gl2/fuel", "rg3/fuel", "gl14/calc", "gl14/plan", "rg3/pre"] },
  { id: "carbice", pattern: "Carburetor ice", title: "A long taxi on a humid morning", ntsb: "WPR24LA154", url: R(194273), year: 2024, state: "California", type: "Cessna 172G", hurt: "no injuries",
    story: [
      "The private pilot was practicing takeoffs and landings. After three, he taxied back toward his hangar, then decided to fly one more pattern and taxied back out to the run-up area.",
      "The run-up looked normal: both the magneto check and the carburetor heat check gave the expected RPM drop.",
      "As the airplane lifted off and began to climb, the engine lost all power. Too low to turn back, the pilot landed straight ahead in a field, and the tail struck a barbed-wire fence.",
      "The weather was conducive to serious carburetor icing at cruise power. Investigators found the ice most likely formed during the long, low-power taxi. The engine later ran normally on a test stand." ],
    cause: "The pilot's inadequate use of carburetor heat, which resulted in a total loss of engine power shortly after takeoff due to fuel starvation as a result of carburetor ice.",
    breaks: [
      "Carburetor ice can form in outside air as warm as 100 °F, with humidity as low as 50 percent,, and low power settings are the most vulnerable (PHAK chapter 7).",
      "On a humid day, use carburetor heat as your POH directs, and clear the engine just before takeoff after a long idle or taxi.",
      "If the engine quits right after takeoff, land ahead. Choosing a field straight ahead, as this pilot did, is what the AFH teaches (chapter 18)." ],
    src: "NTSB WPR24LA154 final report; PHAK (FAA-H-8083-25C) chapter 7, Carburetor Icing; AFH (FAA-H-8083-3C) chapter 18, Emergency Procedures",
    at: ["gl2/engine", "em1/to", "gl9/eft", "em1/restart"] },
  { id: "imc", pattern: "VFR into IMC", title: "“The clouds will clear up”", ntsb: "CEN22FA058", url: R(104344), year: 2021, state: "Arkansas", type: "Cessna 182L", hurt: "1 fatality",
    story: [
      "Two airplanes, each flown by a pilot without an instrument rating, left together on a cross-country flight. The pilot of the second airplane later described the weather at departure as already marginal: he could see the ground below, but not ahead.",
      "About 20 minutes into the flight, before reaching the alternate airport they had picked, both airplanes were in instrument meteorological conditions. Talking on the radio, they chose not to divert, because the lead pilot thought the clouds would clear.",
      "The second pilot then saw on his tablet that the lead airplane's track had turned sharply. He couldn't raise it on the radio, and moments later his own terrain warning made him climb at full power.",
      "The lead airplane hit the ground at high speed. Investigators concluded that its pilot most likely became spatially disoriented and lost control." ],
    cause: "The noninstrument rated pilot's improper decision to continue visual flight rules flight into instrument meteorological conditions, which resulted in spatial disorientation and a subsequent impact with terrain.",
    breaks: [
      "Set personal minimums on the ground and name your divert point before takeoff, so the decision is already made when the weather drops (PHAK chapter 2).",
      "Hoping it will get better is continuation bias, a trap that catches experienced pilots too. The alternate you planned is the way out.",
      "Without outside references, your inner ear will lie within seconds (PHAK chapter 17). Trust the attitude indicator and make a slow 180° turn back to where it was clear.",
      "Ask ATC for help early. Declaring an emergency costs nothing compared with the alternative (AIM 6-1-2)." ],
    src: "NTSB CEN22FA058 final report; PHAK (FAA-H-8083-25C) chapters 2 and 17; AIM 6-1-2; 14 CFR 91.155",
    at: ["gl17/sd", "fl11/t180", "gl16/pit", "gl9/imc", "gl16/decide"] },
  { id: "breakup", pattern: "No briefing, then cloud", title: "Lost in the fog after a quick look at the weather", ntsb: "NYC06FA215", url: R(64452), year: 2006, state: "Virginia", type: "Cessna 150G", hurt: "2 fatalities",
    story: [
      "The private pilot did not get a weather briefing from flight service or an online briefing service. A relative recalled that he had looked at the weather and thought it looked fine above 2,500 feet. AIRMETs for IFR conditions and mountain obscuration were in effect.",
      "Shortly after departing on a VFR cross-country flight, he called ATC for flight following, then asked about the cloud ceiling, then asked for a vector. He told the controller they were lost in fog and that he could no longer tell the airplane's attitude.",
      "Low clouds and rain covered the area. Witnesses heard a loud sound and saw the wings come down separately: the airplane had broken up in flight. The wings had failed upward, from overload, with no sign of an earlier defect." ],
    cause: "The pilot's failure to maintain aircraft control during climb, which resulted in exceeding the design stress limits of the airplane, and an in-flight breakup. Factors associated with the accident were the pilot's continued visual flight rules flight into instrument meteorological conditions, and his spatial disorientation.",
    breaks: [
      "Before any flight away from the airport you must know the weather reports and forecasts (14 CFR 91.103). A full briefing would have shown the AIRMETs.",
      "An AIRMET for IFR conditions or mountain obscuration is a strong hint that a VFR pilot shouldn't go.",
      "In a nose-low unusual attitude, reduce power first, level the wings, then raise the nose gently. Pulling while banked tightens the spiral and can overload the airplane (AFH chapter 5).",
      "Asking ATC for help was right. Asking before entering the cloud is better." ],
    src: "NTSB NYC06FA215 final report; 14 CFR 91.103; AWH (FAA-H-8083-28A), AIRMETs; AFH (FAA-H-8083-3C) chapter 5; PHAK chapter 17",
    at: ["gl8/brief", "gl8/adv", "fl11/ua", "gl17/sd"] },
  { id: "basefinal", pattern: "Stall in the base-to-final turn", title: "Overshooting the turn to final", ntsb: "WPR19FA209", url: R(99999), year: 2019, state: "Montana", type: "Cessna 182", hurt: "2 fatalities",
    story: [
      "The private pilot planned to land on a dirt road next to a farm he had visited before but had never flown into.",
      "A witness watched the airplane pass overhead and turn to parallel the road, then begin the turn back toward it, a base-to-final turn.",
      "The airplane flew past the road, entered a sharp turn and descended into the ground. Examination found nothing wrong with the airplane." ],
    cause: "The pilot's exceedance of the airplane's critical angle of attack while maneuvering to land, which resulted in an accelerated aerodynamic stall and subsequent loss of control.",
    breaks: [
      "Bank raises the stall speed, and pulling harder raises the angle of attack. A wing can stall at any airspeed (PHAK chapter 5).",
      "If you overshoot final, never tighten the turn with rudder or back pressure. That skidding turn is the classic setup for a spin (AFH chapter 5).",
      "Go around and set up again. A go-around is always available; a stall at pattern altitude usually leaves no room to recover.",
      "An unfamiliar off-airport strip removes the cues you rely on. Plan a wide, stable pattern and fly it." ],
    src: "NTSB WPR19FA209 final report; PHAK (FAA-H-8083-25C) chapter 5; AFH (FAA-H-8083-3C) chapter 5, Maintaining Aircraft Control",
    at: ["gl3/load", "fl10/other", "fl3/spin", "fl4/dec", "fl10/poweroff"] },
  { id: "goaround", pattern: "Loss of control on the go-around", title: "A bounce, a go-around, and a turn too soon", ntsb: "WPR21LA080", url: R(102502), year: 2020, state: "California", type: "Cessna 172", hurt: "1 serious injury",
    story: [
      "A student pilot flew three full-stop landings with an instructor, then two more solo.",
      "On the third solo landing the airplane touched down hard, bounced and began to porpoise. The student started a go-around in a shallow climb.",
      "About midfield the airplane leveled off, turned left and entered a nose-down dive into the ground. The investigation found no flight-control problem and couldn't confirm a loss of engine power." ],
    cause: "The student pilot's failure to maintain aircraft control during an attempted go-around, which resulted in an exceedance of the airplane's critical angle of attack, aerodynamic stall, and subsequent impact with terrain.",
    breaks: [
      "After a hard bounce or a porpoise, go around: full power, right rudder, pitch for climb, then raise the flaps in stages as your POH directs (AFH chapter 9).",
      "Climb straight ahead to a safe altitude before you turn. A climbing turn at low airspeed is how the departure stall happens.",
      "Practice go-arounds with your CFI until they're automatic, so the decision and the flying come without thought." ],
    src: "NTSB WPR21LA080 final report; AFH (FAA-H-8083-3C) chapter 9, Go-Arounds and Rejected Landings; ACS PA.IV.N",
    at: ["fl4/exec", "fl8/stab", "fl10/poweron", "fl4/dec"] },
  { id: "da", pattern: "High density altitude", title: "A takeoff that should have been stopped", ntsb: "DEN90LA006", url: R(17856), year: 1989, state: "New Mexico", type: "Beech A36", hurt: "1 minor injury",
    story: [
      "The runway was 5,000 feet of asphalt with calm wind, and the density altitude was 8,800 feet.",
      "During the run-up the engine detonated, so the pilot enriched the mixture. Two takeoff attempts were stopped when the airplane didn't reach takeoff speed, and on the second the throttle wasn't fully forward.",
      "On the third attempt the airplane reached about 65 indicated as the end of the runway came up. The pilot pulled it off, the stall warning sounded, and it settled back, hitting the ground and rolling through grass.",
      "The airplane's takeoff chart predicted a takeoff distance of about 2,000 feet." ],
    cause: "Failure of the pilot to abort the takeoff, when she failed to attain sufficient speed within the appropriate takeoff distance. A factor related to the accident was: high density altitude.",
    breaks: [
      "Work out density altitude and takeoff distance from your POH charts before you taxi (PHAK chapter 11). High, hot and humid all make it worse.",
      "Lean for best power on the run-up at a high-elevation airport, as your POH directs. Too rich a mixture costs power.",
      "Pick an abort point before you roll. A common rule of thumb (not an FAA rule): if you don't have about 70% of liftoff speed by the halfway point, stop.",
      "If the airplane isn't accelerating normally, the runway won't get longer. Abort while you still can." ],
    src: "NTSB DEN90LA006 final report; PHAK (FAA-H-8083-25C) chapter 11, Aircraft Performance; AFH (FAA-H-8083-3C) chapter 6",
    at: ["wx4/da", "wx4/eff", "gl5/da", "gl5/perf"] },
];
export const ACC_AT = {}; for (const a of ACCIDENTS) for (const x of a.at) (ACC_AT[x] ||= []).push(a);
