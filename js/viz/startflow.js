// Flow trainer: one component for the cockpit flows and the walk-around. Each flow is a list of POH items grouped into a few
// phases; the control (or walk-around station) for each item lights blue in order, with a dashed arrow from the last one.
// Two modes in fixed positions:
//   Learn    step through: the control lights up and each item says why;
//   Practice tap the control for the next item (a miss names the phase, a second miss shows it).
// Every flow ends with "flow, then verify with the printed checklist" (AFH 1, AC 120-71B 5.1.2).
// Flows: start, bstart, runup, secure, walk, plus the in-flight normal-procedure set used on #/procedures
// (takeoff, climb, cruise, descent, preland, landing, goaround, afterland).
// Only the controls a flow uses are labeled and tappable; the rest of the panel is drawn faint for context.
// Static: draws only on a tap (no animation loop). Sources: C172S POH 4 (round-gauge and NAV III), AFH 1 and 2, PHAK 2.
import { frame, chips, row } from "./base.js?v=d7f60b7aa6";
import { zoomer } from "./zoom.js?v=d7f60b7aa6";
import { h, s, esc } from "../core/util.js?v=d7f60b7aa6";
import { rich } from "../core/rich.js?v=d7f60b7aa6";
import { DRILLS } from "./chairfly.js?v=d7f60b7aa6";
const T = (attrs, str) => { const e = s("text", attrs); e.textContent = str; return e; };
const LIGHTS = ["bcn", "land", "taxi", "nav", "strb"];
const MASTER = ["malt", "mbat"];
const AVN = (pn) => (pn === "g" ? ["bus1", "bus2"] : "avn");
// ---------- engine start (shared by GL1 Start and taxi and FW1 Before start) ----------
const WHY = {
  thr: "A crack of [[throttle]] gives just enough air to catch and idle low, not race.",
  cut: "[[Idle cutoff]] keeps fuel out of the cylinders until you're ready to prime.",
  prop: "Look all around, behind the airplane too. Just before you crank, you'll call \"Clear!\" out the window and wait for an answer.",
  mst: "The [[master switch]] powers the electrical system: the [[starter]], fuel pump and lights all need it.",
  bcn: "The [[beacon|Anticollision lights]] warns people nearby that a propeller is about to turn.",
  pon: "The [[auxiliary fuel pump]] pushes fuel to the [[fuel injection]] system for priming.",
  prime: "Primes the cylinders: rich until fuel flow is steady, about 3 to 5 seconds, then cutoff so it doesn't flood.",
  poff: "Priming is done. Once the engine runs, its own fuel pump takes over.",
  key: "Brakes held, one hand on the throttle. Release to BOTH the moment it fires: the [[starter]] isn't built to run long.",
  rich: "Fuel flows to the cylinders, so the engine keeps running. Set about 1,000 [[RPM]].",
  oil: "[[Oil pressure]] should rise toward the green within about 30 seconds. If it doesn't, shut down.",
  nav: "[[Position lights]] are required from sunset to sunrise; many pilots use them by day too.",
  avn: "Avionics come on only after the start, away from the starter's voltage spikes (POH caution).",
  rad: "Set your frequencies and listen to the [[ATIS]] before you taxi.",
  flp: "The flaps went down for the preflight walk-around. Bring them up for the taxi.",
  stby: "Proves the [[standby battery]] can run the [[PFD]] if main power fails: TEST for 10 seconds with the lamp on, then ARM.",
  eis: "Confirms the engine display and the standby battery work before the main battery comes on: no red X's, BUS E at least 24 volts.",
  amps: "The [[alternator]] is now charging: amps positive, and the LOW VOLTS [[annunciator]] gone.",
  // before starting engine
  pre: "The walk-around is finished and found nothing that grounds the airplane.",
  brief: "Seat belts (14 CFR 91.107), doors and exits, and when not to talk: busy moments like takeoff and landing.",
  seat: "A seat that slides back on takeoff pulls you away from the controls. Tug the belt to check the reel locks.",
  brk: "Press both pedals to feel for firm brakes, then set the parking brake so the airplane can't roll at start.",
  cb: "A popped [[circuit breaker]] points to an electrical fault: don't start until you know why.",
  elec: "Lights and other loads off, so the [[starter]] gets the battery's full power.",
  avoff: "POH caution: the avionics stay off during start to prevent possible damage.",
  fsel: "BOTH feeds the engine from both tanks ([[fuel selector]]).",
  fsh: "Pushed full in, the [[fuel shutoff valve]] is ON. Pulled out, the engine gets no fuel.",
  acb: "The avionics breakers are separate from the others; check them in too.",
};
const START = {
  r: [["thr", 0, "thr"], ["mix", 0, "cut"], ["prop", 0, "prop"], [["malt", "mbat"], 0, "mst"], ["bcn", 0, "bcn"], ["pump", 1, "pon"], ["mix", 1, "prime"], ["pump", 1, "poff"], ["key", 2, "key"], ["mix", 2, "rich"], ["oil", 2, "oil"], ["nav", 3, "nav"], ["avn", 3, "avn"], ["rad", 3, "rad"], ["flp", 3, "flp"]],
  g: [["thr", 0, "thr"], ["mix", 0, "cut"], ["stby", 0, "stby"], ["eng", 0, "eis"], ["prop", 0, "prop"], [["malt", "mbat"], 0, "mst"], ["bcn", 0, "bcn"], ["pump", 1, "pon"], ["mix", 1, "prime"], ["pump", 1, "poff"], ["key", 2, "key"], ["mix", 2, "rich"], ["oil", 2, "oil"], ["amm", 3, "amps"], ["nav", 3, "nav"], [["bus1", "bus2"], 3, "avn"]],
};
const BSTART = {
  r: [["ckl", "pre"], ["ckl", "brief"], ["seat", "seat"], ["brk", "brk"], ["cb", "cb"], [LIGHTS, "elec"], "AVN_PLACEHOLDER_AVOFF", ["fsel", "fsel"], ["fsh", "fsh"], ["cb", "acb"]],
  g: [["ckl", "pre"], ["ckl", "brief"], ["seat", "seat"], ["brk", "brk"], ["cb", "cb"], [LIGHTS, "elec"], "AVN_PLACEHOLDER_AVOFF", ["fsel", "fsel"], ["fsh", "fsh"]],
};
const linkIgn = (t) => String(t).replace(/\bIgnition switch\b/g, "[[Ignition switch]]");
const startSteps = (pn, shift) => START[pn].map(([c, p, w], k) => ({ c, p: p + shift, w: WHY[w], t: linkIgn((pn === "g" ? DRILLS.start.steps : DRILLS.start.r)[k]), prime: p === 1 }));
const bstartSteps = (pn) => BSTART[pn].map(([c, w], k) => ({ c, p: 0, w: WHY[w], t: (pn === "g" ? DRILLS.bstart.steps : DRILLS.bstart.r)[k], n: w === "elec" ? "the light switches" : null }));
const ST = (c, p, t, w, n) => ({ c, p, t, w, n });
const START_NOTE = (pn) => (pn === "g" ? "Items are from the Cessna 172S NAV III (G1000) POH, which adds the standby battery and bus checks before power-up." : "Items are from the round-gauge Cessna 172S POH: an ignition switch and one avionics master, no standby battery.") + ` ${esc(DRILLS.start.note)}`;

const TAKEOFF_NOTE = `<b>A short takeoff flow, then the printed checklist.</b> Speeds are from the Cessna 172S POH for study. Rotate, climb and flap speeds on your airplane may differ. `;
const CLIMB_NOTE = `<b>Enroute climb is a short three-item flow.</b> Speeds and mixture advice are from the Cessna 172S POH for study. `;
const CRUISE_NOTE = `<b>Set power, trim, then lean.</b> Use the power and leaning method in your airplane's POH. `;
const DESC_NOTE = `<b>Start down, then set the airplane up for the airport.</b> Flap speeds are from the Cessna 172S POH for study. `;
const PRELAND_NOTE = `<b>The before-landing flow, before you turn final.</b> Do it early enough that you can still go around if something is out of place. `;
const LAND_NOTE = `<b>A stable approach, then a main-wheel touchdown.</b> Speeds are from the Cessna 172S POH for study. Your CFI will refine the sight picture. `;
const GO_NOTE = `<b>Power, flaps, pitch — in that order.</b> A go-around is a normal procedure, not an emergency. Talk it through with your CFI. `;
const AFTER_NOTE = `<b>Clear the runway first, then flaps up.</b> The 172S POH after-landing list is one item; the AFH adds when to do it. `;
const LEARN = `<b>Learn it, then practice it.</b> Each item lights its control in the order your hand moves, with a one-line reason: knowing why makes a procedure easier to remember (the FAA's Aviation Instructor's Handbook). Say each item out loud and touch the control; saying and touching makes a missed item less likely ([[PHAK]] 2). <b>Flow, then verify:</b> once the flow is solid, do it from memory, then read the printed checklist to confirm every item ([[AFH]] 1). Until then, read each item and do it. `;
const FLOWS = {
  start: { cap: "Engine start flow", title: (pn) => "Starting engine · " + (pn === "g" ? "G1000" : "round gauges"), ph: ["Set up", "Prime", "Start", "After start"], warm: true, panels: true,
    steps: (pn) => startSteps(pn, 0),
    text: (pn) => LEARN + `Before you crank: brakes held, a hand on the throttle, "Clear!" out the window ([[AFH]] 2). ` + START_NOTE(pn),
    src: (pn) => `C172S POH 4${pn === "g" ? " (NAV III)" : ""} · AFH 1, 2 · PHAK 2 · AIH 3 · AC 120-71B` },
  bstart: { cap: "Before start and start flow", title: (pn) => "Before start + start · " + (pn === "g" ? "G1000" : "round gauges"), ph: ["Cockpit", "Set up", "Prime", "Start", "After"], phFull: ["Before start", "Set up", "Prime", "Start", "After start"], warm: true, panels: true,
    steps: (pn) => [...bstartSteps(pn), ...startSteps(pn, 1)],
    text: (pn) => LEARN + `Cockpit is the POH's Before Starting Engine list; the other four phases are Starting Engine, the same flow as in Start and taxi. Before you crank: brakes held, a hand on the throttle, "Clear!" out the window ([[AFH]] 2). ` + START_NOTE(pn),
    src: (pn) => `C172S POH 4${pn === "g" ? " (NAV III)" : ""} · AFH 1, 2 · PHAK 2 · AIH 3 · AC 120-71B · 14 CFR 91.107` },
  runup: { cap: "Before takeoff flow", title: (pn) => "Run-up · " + (pn === "g" ? "G1000" : "round gauges"), ph: ["Cabin", "Instruments", "Run-up", "Ready"], panels: true,
    steps: (pn) => (pn === "g" ? [
      ST("brk", 0, "Parking brake: SET", "Holds the airplane for the [[run-up]]. Still look outside between items in case it creeps (AFH 2)."),
      ST("seat", 0, "Seat backs, seats and seat belts: UPRIGHT and SECURE", "Seat backs upright and every belt fastened for takeoff."),
      ST("door", 0, "Cabin doors: CLOSED and LOCKED", "A door that pops open on takeoff is loud and distracting. If it happens, fly the airplane first."),
      ST("yoke", 0, "Flight controls: FREE and CORRECT", "Full travel every way, and each surface moves the right way. It also catches a forgotten [[control lock]]."),
      ST("inst", 1, "Flight instruments (PFD): CHECK, no red X's", "A red X on the [[PFD]] means a sensor or display has failed."),
      ST("alt", 1, "Altimeters (PFD and standby): SET; standby instruments: CHECK", "Both [[altimeters|altimeter]] set to the local setting should read close to field elevation."),
      ST("fuelq", 1, "Fuel quantity: CHECK", "The gauges should match what you saw in the tanks. The POH advises against flying with both in the yellow band."),
      ST("mix", 1, "Mixture: RICH", "Full rich for the run-up and takeoff at most airports; your POH covers leaning at high elevation."),
      ST("fsel", 1, "Fuel selector: SET BOTH", "Take off and land with the [[fuel selector]] on BOTH."),
      ST("trim", 1, "Elevator trim: SET FOR TAKEOFF", "Mis-set trim can make the nose rise sharply or feel heavy at liftoff."),
      ST("thr", 2, "Throttle: 1800 RPM", "The POH's run-up power: enough load to test the [[magnetos]] and engine."),
      ST("key", 2, "[[Ignition switch]] ([[magnetos]]): CHECK (175 RPM max drop, 50 RPM difference)", "R, BOTH, L, BOTH: the engine must run smoothly on each magneto alone, within the POH limits."),
      ST("eng", 2, "VAC, engine indicators, ammeters and voltmeters: CHECK", "Vacuum in range for the standby gyro, engine readings in the green, both batteries charging."),
      ST("ann", 2, "Annunciators: CHECK, none shown", "The G1000 shows [[annunciators|annunciator]] on the PFD. None should be showing before takeoff."),
      ST("thr", 2, "Throttle: CHECK IDLE, then 1000 RPM or LESS", "A smooth idle shows the engine won't quit when you pull power to land."),
      ST("thr", 2, "Throttle friction lock: ADJUST", "Snug enough that the throttle stays put on takeoff, loose enough to move."),
      ST(["inst", "mfd"], 3, "COM, NAV, flight plan, XPDR and CDI source: SET", "Frequencies, flight plan and [[transponder]] set, and the [[CDI]] on the right source so the needle means what you think.", "the PFD and MFD"),
      ST("flp", 3, "Wing flaps: UP to 10° (10° preferred)", "Up to 10° for a normal takeoff; the POH prefers 10°."),
      ST("door", 3, "Cabin windows: CLOSED and LOCKED", "Windows shut before the takeoff roll."),
      ST("strb", 3, "STROBE lights: ON", "[[Strobes|strobe lights]] make you easier to see on the runway and in the air."),
      ST("brk", 3, "Brakes: RELEASE", "Ready to taxi to the runway. Brief the takeoff out loud first (AFH 2)."),
    ] : [
      ST("brk", 0, "Parking brake: SET", "Holds the airplane for the [[run-up]]. Still look outside between items in case it creeps (AFH 2)."),
      ST("seat", 0, "Seat backs, seats and seat belts: UPRIGHT and SECURE", "Seat backs upright and every belt fastened for takeoff."),
      ST("door", 0, "Cabin doors: CLOSED and LOCKED", "A door that pops open on takeoff is loud and distracting. If it happens, fly the airplane first."),
      ST("yoke", 0, "Flight controls: FREE and CORRECT", "Full travel every way, and each surface moves the right way. It also catches a forgotten [[control lock]]."),
      ST(["alt", "hdg"], 1, "Flight instruments: CHECK and SET", "[[Altimeter|altimeter]] set to the local setting, close to field elevation; heading indicator matched to the compass.", "the altimeter and the heading indicator"),
      ST("fuelq", 1, "Fuel quantity: CHECK", "The gauges should match what you saw in the tanks."),
      ST("mix", 1, "Mixture: RICH", "Full rich for the run-up and takeoff at most airports; your POH covers leaning at high elevation."),
      ST("fsel", 1, "Fuel selector: RECHECK BOTH", "Take off and land with the [[fuel selector]] on BOTH."),
      ST("thr", 2, "Throttle: 1800 RPM", "The POH's run-up power: enough load to test the [[magnetos]] and engine."),
      ST("key", 2, "[[Ignition switch]] ([[magnetos]]): CHECK (150 RPM max drop, 50 RPM difference)", "R, BOTH, L, BOTH: the engine must run smoothly on each magneto alone, within the POH limits."),
      ST("eng", 2, "Vacuum gage, engine instruments and ammeter: CHECK", "[[Suction|suction gauge]] in the green for the gyros, engine readings in the green, the [[ammeter]] showing a charge."),
      ST("ann", 2, "Annunciator panel: none lit", "A lit [[annunciator]] (low fuel, oil pressure, vacuum or volts) needs attention before takeoff."),
      ST("thr", 2, "Throttle: CHECK IDLE, then 1000 RPM or LESS", "A smooth idle shows the engine won't quit when you pull power to land."),
      ST("thr", 2, "Throttle friction lock: ADJUST", "Snug enough that the throttle stays put on takeoff, loose enough to move."),
      ST("strb", 3, "Strobe lights: AS DESIRED", "[[Strobes|strobe lights]] make you easier to see on the runway and in the air."),
      ST("rad", 3, "Radios and avionics: SET", "Tower or CTAF frequency, [[transponder]] and navigation set before you roll."),
      ST("trim", 3, "Elevator trim: SET for takeoff", "Mis-set trim can make the nose rise sharply or feel heavy at liftoff."),
      ST("flp", 3, "Wing flaps: SET for takeoff (0° to 10°)", "0° to 10° for a normal takeoff, per the POH."),
      ST("brk", 3, "Brakes: RELEASE", "Ready to taxi to the runway. Brief the takeoff out loud first (AFH 2)."),
    ]),
    text: (pn) => LEARN + `Do it in the [[run-up]] area, nose as nearly into the wind as you can, and look outside between items in case the brakes slip ([[AFH]] 2). ` + (pn === "g" ? "Items are from the Cessna 172S NAV III (G1000) POH. Autopilot, flight director, ALT SEL and 12-volt items are left out, and a few are combined." : "Items are from the round-gauge Cessna 172S POH. \"If installed\" items (autopilot, electric trim, NAV/GPS switch) are left out, and the magneto and engine checks at 1800 RPM are grouped."),
    src: (pn) => `C172S POH 4 Before Takeoff${pn === "g" ? " (NAV III)" : ""} · AFH 1, 2 · PHAK 2 · AC 120-71B` },
  secure: { cap: "Securing flow", title: (pn) => "Shutdown and securing · " + (pn === "g" ? "G1000" : "round gauges"), ph: ["Shut down", "Power off", "Secure"], panels: true,
    steps: (pn) => (pn === "g" ? [
      ST("brk", 0, "Parking brake: SET", "Holds the airplane while you shut down and get out."),
      ST("thr", 0, "Throttle: IDLE", "Pulled full out, so the engine is at its slowest before you stop it."),
      ST(LIGHTS, 0, "Electrical equipment: OFF", "Lights and other loads off, so nothing is left on to drain the battery.", "the light switches"),
      ST(["bus1", "bus2"], 0, "AVIONICS (BUS 1 and 2): OFF", "Avionics off before the engine and power go off."),
      ST("mix", 0, "Mixture: IDLE CUTOFF", "Cutting off the fuel stops the engine cleanly, with no fuel left to fire."),
      ST("key", 1, "[[Ignition switch]]: OFF", "With the [[magnetos]] off the engine can't fire if the prop is moved. Still treat every prop as live (POH)."),
      ST(MASTER, 1, "MASTER (ALT and BAT): OFF", "The [[master switch]] off saves the main battery."),
      ST("stby", 1, "STBY BATT: OFF", "The [[standby battery]] has its own switch. Left on, it drains."),
      ST("yoke", 2, "Control lock: INSTALL", "Locks the [[ailerons|Ailerons]] and [[elevator|Elevator]] so wind can't slam them against their stops ([[control lock]])."),
      ST("fsel", 2, "Fuel selector: LEFT or RIGHT", "Prevents fuel crossfeeding between the tanks while parked (POH)."),
    ] : [
      ST("brk", 0, "Parking brake: SET", "Holds the airplane while you shut down and get out."),
      ST(LIGHTS, 0, "Electrical equipment: OFF", "Lights and other loads off, so nothing is left on to drain the battery.", "the light switches"),
      ST("avn", 0, "Avionics master: OFF", "Avionics off before the engine and power go off."),
      ST("mix", 0, "Mixture: IDLE CUTOFF", "Cutting off the fuel stops the engine cleanly, with no fuel left to fire."),
      ST("key", 1, "[[Ignition switch]]: OFF", "With the [[magnetos]] off the engine can't fire if the prop is moved. Still treat every prop as live (POH)."),
      ST(MASTER, 1, "Master switch: OFF", "The [[master switch]] off saves the battery."),
      ST("yoke", 2, "Control lock: INSTALL", "Locks the [[ailerons|Ailerons]] and [[elevator|Elevator]] so wind can't slam them against their stops ([[control lock]])."),
      ST("fsel", 2, "Fuel selector: LEFT or RIGHT", "Prevents fuel crossfeeding between the tanks while parked (POH)."),
    ]),
    text: (pn) => LEARN + `Then outside: [[tiedowns|tiedown]] (chains snug but not taut, ropes cinched), pitot cover, cowl plugs and gust locks ([[AFH]] 2). ` + (pn === "g" ? "Items are from the Cessna 172S NAV III (G1000) POH, which adds throttle idle and the standby battery." : "Items are from the round-gauge Cessna 172S POH: an ignition switch and one avionics master, no standby battery."),
    src: (pn) => `C172S POH 4 Securing Airplane${pn === "g" ? " (NAV III)" : ""} · AFH 1, 2 · PHAK 2 · AC 120-71B` },
  walk: { cap: "Walk-around flow", title: () => "Preflight inspection · 8 stations", ph: ["Cabin", "Tail", "R wing", "Nose", "L wing"], phFull: ["Cabin", "Empennage", "Right wing", "Nose", "Left wing"], walk: true,
    steps: () => [
      { c: "s1", p: 0, t: "Cabin", k: "Pitot cover off · POH and weight and balance aboard · control lock off · ignition off · master on: fuel gauges, flaps down, [[pitot heat]] warm · master off · trim set", w: "Setting up inside first means the flaps are down to inspect and you know what fuel the gauges show." },
      { c: "s2", p: 1, t: "Empennage", k: "Gust lock and tail tie-down off · [[elevator|Elevator]] and [[rudder|Rudder]] free and secure · [[trim tab]] secure · antennas", w: "A loose hinge or a forgotten tie-down at the tail can't be fixed once you're rolling." },
      { c: "s3", p: 2, t: "Right wing trailing edge", k: "[[Aileron|Ailerons]] free and secure · [[Flap|flaps]] secure, in good condition", w: "With the flaps down you can see their tracks and hinges." },
      { c: "s4", p: 2, t: "Right wing", k: "Tie-down off · main tire · drain the [[fuel sumps|fuel sump]] · fuel level by eye · cap secure, vent clear", w: "Sampling catches water, dirt and the wrong grade: [[100LL]] is blue. Gauges can be wrong, so look in the tank." },
      { c: "s5", p: 3, t: "Nose", k: "Fuel strainer drain · oil 5 quarts minimum, cap secure · cooling inlets clear · prop and [[spinner]] free of nicks · air filter · nose [[strut]] and tire · left [[static port]] clear", w: "Below 5 quarts of oil is a no-go (POH); a nick in the prop can grow into a crack." },
      { c: "s6", p: 4, t: "Left wing", k: "Fuel level by eye · cap secure, vent clear · drain the fuel sumps · main tire", w: "Same as the right side: the fuel you planned on is really there, and free of water." },
      { c: "s7", p: 4, t: "Left wing leading edge", k: "[[Fuel vent|fuel vent]] clear · [[stall warning]] opening clear · tie-down off · landing light", w: "A blocked fuel vent can starve the engine; the stall warning opening feeds the stall horn." },
      { c: "s8", p: 4, t: "Left wing trailing edge", k: "Aileron free and secure · flap secure, in good condition", w: "Last station. Before you get in, one more look: tie-downs, chocks and covers all off." },
    ],
    text: () => `<b>Walk the same path every time.</b> The C172S POH goes counterclockwise from the cabin: tail, right wing, nose, left wing. Each station lights in order with its key checks and why. Practice hides the numbers. Start looking as you walk up: drips, puddles, and whether the airplane sits level ([[AFH]] 2). <b>Flow, then verify:</b> the stations here carry the key checks only, so do the walk-around with the printed POH checklist in hand and read every item ([[AFH]] 1). The 3D walk-around below shows what good and bad findings look like. `,
    src: () => "C172S POH 4 Preflight Inspection · AFH 1, 2 · PHAK 2 · AC 120-71B" },
  takeoff: { cap: "Normal takeoff flow", title: () => "Normal takeoff", ph: ["Set", "Roll", "Climb out"], panels: true,
    steps: () => [
      ST("flp", 0, "Wing flaps: 0° to 10°", "The 172S prefers 10° for a normal takeoff. Confirm the setting you planned."),
      ST("thr", 1, "Throttle: FULL OPEN", "Smoothly to the stop. Check that you have full power and the engine instruments are in the green before you commit."),
      ST("mix", 1, "Mixture: RICH (lean above 3,000 ft for max RPM)", "Full rich at most airports. At high elevation, lean just enough to get maximum RPM."),
      ST("yoke", 1, "Lift the nose wheel at 55 KIAS", "A smooth rotation at the POH speed. Don't yank it off."),
      ST("asi", 2, "Climb at 70–80 KIAS", "A little faster than best-rate after liftoff gives you a better view over the nose and cools the engine."),
      ST("flp", 2, "Wing flaps: RETRACT", "Once you're climbing and accelerating, flaps come up. Retract them before you pick up too much speed."),
    ],
    text: () => TAKEOFF_NOTE,
    src: () => "C172S POH 4 Normal Takeoff · AFH 5" },
  climb: { cap: "Enroute climb flow", title: () => "Enroute climb", ph: ["Speed", "Power"], panels: true,
    steps: () => [
      ST("asi", 0, "Airspeed: 70–85 KIAS", "A cruise climb, faster than best-rate, improves cooling and forward visibility."),
      ST("thr", 1, "Throttle: FULL OPEN", "Leave it full in the climb unless your POH or CFI says otherwise."),
      ST("mix", 1, "Mixture: RICH (lean above 3,000 ft for max RPM)", "Full rich down low. Above 3,000 feet, lean to maximum RPM so the engine doesn't run too rich."),
    ],
    text: () => CLIMB_NOTE,
    src: () => "C172S POH 4 Enroute Climb · AFH 3" },
  cruise: { cap: "Cruise flow", title: () => "Cruise", ph: ["Power", "Trim", "Mixture"], panels: true,
    steps: () => [
      ST("thr", 0, "Power: 2,100–2,700 RPM (no more than 75% recommended)", "Set cruise power from the POH performance table. More than 75% wears the engine and uses more fuel."),
      ST("trim", 1, "Elevator trim: ADJUST", "Trim off the pressure so you can fly hands-off and watch outside."),
      ST("mix", 2, "Mixture: LEAN", "Lean for the cruise power you set. The POH and your CFI will show you how on your airplane."),
    ],
    text: () => CRUISE_NOTE,
    src: () => "C172S POH 4 Cruise · AFH 3" },
  descent: { cap: "Descent flow", title: () => "Descent", ph: ["Power", "Setup", "Config"], panels: true,
    steps: () => [
      ST("thr", 0, "Power: AS DESIRED", "Reduce power to start down. Pitch for the airspeed you want."),
      ST("mix", 0, "Mixture: ADJUST (full rich for idle power)", "Enrichen as you descend so the engine runs smoothly. Full rich before idle power."),
      ST("alt", 1, "Altimeter: SET", "The local setting, so pattern altitude and minimums are correct."),
      ST("rad", 1, "Radios and navigation: SET", "Frequencies, the airport and any approach or visual references you planned."),
      ST("fsel", 2, "Fuel selector: BOTH", "Take off and land on BOTH. Set it now, before the pattern gets busy."),
      ST("flp", 2, "Wing flaps: AS DESIRED (0–10° below 110 KIAS, 10–30° below 85 KIAS)", "Don't exceed the flap speed for the setting you want."),
    ],
    text: () => DESC_NOTE,
    src: () => "C172S POH 4 Descent · AFH 8, 9" },
  preland: { cap: "Before landing flow", title: () => "Before landing", ph: ["Cabin", "Engine", "Ready"], panels: true,
    steps: (pn) => [
      ST("seat", 0, "Seat backs: MOST UPRIGHT; seats and belts: SECURE", "Upright seats and locked belts for landing, you and your passengers."),
      ST("fsel", 1, "Fuel selector: BOTH", "Land with the [[fuel selector]] on BOTH."),
      ST("mix", 1, "Mixture: RICH", "Full rich for the go-around you might need."),
      ST(["land", "taxi"], 2, "Landing and taxi lights: ON", "The 172S before-landing item is both on (POH 4). In the pattern or enroute, the POH recommends the taxi light only, to save the landing light."),
      ST(AVN(pn), 2, "Autopilot: OFF (if installed)", "Hand-fly the landing. If you have an autopilot, it comes off before short final (POH 4)."),
    ],
    text: () => PRELAND_NOTE,
    src: () => "C172S POH 4 Before Landing · AFH 8, 9" },
  landing: { cap: "Normal landing flow", title: () => "Normal landing", ph: ["Approach", "Touchdown", "Roll"], panels: true,
    steps: () => [
      ST("asi", 0, "Airspeed: 65–75 KIAS with flaps up", "A stable approach starts with the right speed before you add more flaps."),
      ST("flp", 0, "Wing flaps: AS DESIRED (0–10° below 110 KIAS, 10–30° below 85 KIAS)", "Add flaps in stages. Don't exceed the speed for the next setting."),
      ST("asi", 0, "Airspeed: 60–70 KIAS with flaps down", "On final with flaps down, slow to the POH approach band."),
      ST("yoke", 1, "Touchdown: main wheels first", "Hold it off until the mains settle. Don't drop it on the nosewheel."),
      ST("yoke", 2, "Landing roll: lower the nose wheel gently", "Once the mains are down, ease the nose on. Don't force it."),
      ST("brk", 2, "Braking: MINIMUM REQUIRED", "On a normal landing, use only as much brake as you need to turn off comfortably."),
    ],
    text: () => LAND_NOTE,
    src: () => "C172S POH 4 Normal Landing · AFH 8, 9" },
  goaround: { cap: "Go-around flow", title: () => "Balked landing (go-around)", ph: ["Power", "Climb"], panels: true,
    steps: () => [
      ST("thr", 0, "Throttle: FULL OPEN", "Power first. The airplane is slow and dirty; it needs power immediately."),
      ST("flp", 0, "Wing flaps: RETRACT TO 20°", "Take some flap out right after full power so you can climb, but not all at once."),
      ST("asi", 1, "Climb speed: 60 KIAS", "Pitch for 60 until you're climbing away."),
      ST("flp", 1, "Wing flaps: 10° until obstacles are clear, then retract after 65 KIAS", "Once you're safe and accelerating, the rest of the flaps come up."),
    ],
    text: () => GO_NOTE,
    src: () => "C172S POH 4 Balked Landing · AFH 8" },
  afterland: { cap: "After landing flow", title: () => "After landing", ph: ["Clear", "Flaps"], panels: true,
    steps: () => [
      ST("brk", 0, "Clear the runway and stop", "Don't start the after-landing items until you're past the holding-position markings and stopped ([[AFH]] 2)."),
      ST("flp", 1, "Wing flaps: UP", "The 172S after-landing checklist is short: flaps up. Positively identify the flap switch before you move it ([[AFH]] 2)."),
    ],
    text: () => AFTER_NOTE,
    src: () => "C172S POH 4 After Landing · AFH 2" },
};
// ---------- panel controls (viewBox 360 wide). Panel row labels on two lines (176 / 188), floor row on 254 / 266 ----------
const CT = {
  prop: { x: 180, y: 13, l: "PROP AREA", side: 1, n: "the propeller area" }, ckl: { x: 21, y: 12, l: "CHECKLIST", side: 1, n: "the checklist" },
  ann: { x: 38, y: 20, l: "ANNUNCIATORS", top: 1, n: "the annunciator panel", hmin: 14 },
  eng: { x: 38, y: 71, l: "ENGINE", ly: 124, n: "the engine gauges" }, inst: { x: 135, y: 72, l: "INSTRUMENTS", ly: 124, n: "the flight instruments" },
  asi: { x: 95, y: 52, l: "AIRSPEED", ly: 124, n: "the airspeed indicator" }, att: { x: 135, y: 52, l: "ATTITUDE", ly: 124, n: "the attitude indicator" },
  alt: { x: 175, y: 52, l: "ALTIMETER", ly: 124, n: "the altimeter" }, tc: { x: 95, y: 92, l: "TURN COORD", ly: 124, n: "the turn coordinator" },
  hdg: { x: 135, y: 92, l: "HEADING", ly: 124, n: "the heading indicator" }, vsi: { x: 175, y: 92, l: "VSI", ly: 124, n: "the vertical speed indicator" },
  tach: { x: 38, y: 43, l: "TACH", ly: 124, n: "the tachometer" }, oil: { x: 38, y: 61, l: "OIL PRESS", ly: 124, n: "the oil pressure gauge" },
  fuelq: { x: 38, y: 79, l: "FUEL QTY", ly: 124, n: "the fuel quantity gauges" }, amm: { x: 38, y: 97, l: "AMMETER", ly: 124, n: "the ammeter" },
  rad: { x: 250, y: 73, l: "RADIOS", ly: 124, n: "the radios" }, mfd: { x: 285, y: 75, l: "MFD", in: 1, n: "the MFD" },
  key: { x: 22, y: 152, l: "IGNITION", ly: 176, n: "the ignition switch" },
  malt: { x: 46, y: 152, l: "ALT", ly: 188, n: "the ALT half of the master switch" }, mbat: { x: 64, y: 152, l: "BAT", ly: 188, n: "the BAT half of the master switch" },
  stby: { x: 82, y: 152, l: "STBY BATT", ly: 176, n: "the STBY BATT switch" }, pump: { x: 108, y: 152, l: "FUEL PUMP", ly: 188, n: "the fuel pump switch" },
  bcn: { x: 130, y: 152, l: "BEACON", ly: 176, n: "the beacon switch" },
  land: { x: 148, y: 152, l: "LAND", ly: 188, n: "the landing light switch" }, taxi: { x: 174, y: 152, l: "TAXI", ly: 188, n: "the taxi light switch" },
  nav: { x: 188, y: 152, l: "NAV", ly: 176, n: "the nav light switch" }, strb: { x: 207, y: 152, l: "STROBE", ly: 188, n: "the strobe switch" },
  avn: { x: 233, y: 152, l: "AVIONICS", ly: 176, n: "the avionics master switch" },
  bus1: { x: 216, y: 152, l: "BUS 1", ly: 176, n: "avionics bus 1" }, bus2: { x: 252, y: 152, l: "BUS 2", ly: 176, n: "avionics bus 2" },
  thr: { x: 262, y: 152, l: "THROTTLE", ly: 188, n: "the throttle" },
  mix: { x: 296, y: 152, l: "MIXTURE", ly: 176, n: "the mixture" }, flp: { x: 336, y: 147, l: "FLAPS", ly: 188, n: "the flap lever" },
  door: { x: 16, y: 222, l: "DOOR", ly: 254, n: "the door", floor: 1 }, seat: { x: 50, y: 222, l: "SEAT", ly: 266, n: "the seat and belts", floor: 1 },
  brk: { x: 86, y: 224, l: "BRAKES", ly: 254, n: "the brakes", floor: 1 }, yoke: { x: 128, y: 220, l: "YOKE", ly: 266, n: "the yoke", floor: 1 },
  trim: { x: 168, y: 222, l: "TRIM", ly: 254, n: "the trim wheel", floor: 1 }, fsel: { x: 204, y: 222, l: "FUEL SEL", ly: 266, n: "the fuel selector", floor: 1 },
  fsh: { x: 240, y: 222, l: "SHUTOFF", ly: 254, n: "the fuel shutoff valve", floor: 1 }, cb: { x: 300, y: 222, l: "BREAKERS", ly: 266, n: "the circuit breakers", floor: 1 },
};
const BASE = ["prop", "eng", "inst", "key", "malt", "mbat", "stby", "pump", "bcn", "land", "taxi", "nav", "strb", "avn", "bus1", "bus2", "thr", "mix", "flp", "rad", "mfd"];
const FLOOR = ["door", "seat", "brk", "yoke", "trim", "fsel", "fsh", "cb"];
// walk-around stations on a top-down outline (viewBox 360 x 216), nose up
const STN = {
  s1: { x: 180, y: 108, l: "CABIN", lx: 180, ly: 132 }, s2: { x: 180, y: 199, l: "TAIL", lx: 234, ly: 202, a: "start" },
  s3: { x: 292, y: 96, l: "R TRAILING EDGE", lx: 292, ly: 117 }, s4: { x: 232, y: 79, l: "R WING", lx: 232, ly: 58 },
  s5: { x: 180, y: 36, l: "NOSE", lx: 198, ly: 40, a: "start" }, s6: { x: 128, y: 79, l: "L WING", lx: 128, ly: 58 },
  s7: { x: 64, y: 64, l: "L LEADING EDGE", lx: 64, ly: 49 }, s8: { x: 64, y: 96, l: "L TRAILING EDGE", lx: 64, ly: 117 },
};
const ids = (c) => (Array.isArray(c) ? c : [c]);
const plain = (s) => String(s || "").replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, "$1");
const INST_PARTS = { r: ["asi", "att", "alt", "tc", "hdg", "vsi"], g: ["asi", "att", "alt", "hdg", "vsi"] };
const ENG_PARTS = ["tach", "oil", "fuelq", "amm"];
let panel = (() => { try { return localStorage.getItem("sqs.panel") === "g" ? "g" : "r"; } catch (e) { return "r"; } })();
export function mount(host, opts = {}) {
  const FL = FLOWS[opts.flow] || FLOWS.start, PH = FL.ph, PHF = FL.phFull || FL.ph;
  let mode = "learn", warm = false, i = 0, tries = 0, firstOk = 0, missed = [], t0 = 0, done = false;
  const F = frame(host, { cls: "capin startflow ctrl-top" + (FL.walk ? " sf-walkflow" : ""), corners: {} }); F.root.insertBefore(F.ctrl, F.stage);
  const wrap = h("div", { class: "sf-wrap" }); F.stage.append(wrap);
  const phases = h("div", { class: "sf-phases" + (PH.length > 4 ? " n5" : "") }); phases.style.gridTemplateColumns = `repeat(${PH.length}, 1fr)`;
  const pn = () => (FL.panels ? panel : "r");
  const allSteps = (p) => FL.steps(p);
  const floor = !FL.walk && ["r", "g"].some((p) => allSteps(p).some((x) => ids(x.c).some((c) => CT[c].floor)));
  const VH = FL.walk ? 216 : floor ? 272 : 196;
  const svg = s("svg", { viewBox: `0 0 360 ${VH}`, class: "sf-panel", role: "group", "aria-label": FL.walk ? "Top-down outline of a Cessna 172 with the walk-around stations" : "Simplified Cessna 172S instrument panel" });
  const sw = h("div", { class: "sf-sw" }); sw.append(svg);
  const card = h("div", { class: "sf-card", "aria-live": "polite" }); const btns = h("div", { class: "sf-btns" }); wrap.append(phases, sw, card, btns);
  // Phones: a "Zoom in" group (own row) fills the picture with one area; the same button or the "Full view" pill zooms back out. Opens at full view.
  const Z = zoomer(svg, `0 0 360 ${VH}`), back = h("button", { type: "button", class: "zoom-back", "aria-label": "Zoom out to the full view" }, "Full view"); sw.append(back);
  const mqP = window.matchMedia("(max-width: 600px)"); let zk = null, zChips = null; const zr = row(F.ctrl, "Zoom in"); zr.classList.add("sf-zoom");
  const AREAS = (P) => FL.walk ? [["nose", "Nose", [180, 50, 190]], ["lw", "Left wing", [95, 85, 190]], ["rw", "Right wing", [265, 85, 190]], ["cab", "Cabin", [180, 115, 190]], ["tail", "Tail", [180, 180, 190]]]
    : P === "g" ? [["eng", "Engine gauges", [215, 80, 170]], ["pfd", "Flight display", [122, 80, 170]], ["mfd", "MFD", [280, 80, 170]], ["swl", "Switches left", [100, 168, 200]], ["swr", "Switches right", [260, 168, 200]]].concat(floor ? [["fll", "Floor left", [100, 238, 200]], ["flr", "Floor right", [260, 238, 200]]] : [])
    : [["eng", "Engine gauges", [60, 82, 170]], ["inst", "Flight instruments", [135, 82, 170]], ["rad", "Radios", [250, 82, 170]], ["swl", "Switches left", [100, 168, 200]], ["swr", "Switches right", [260, 168, 200]]].concat(floor ? [["fll", "Floor left", [100, 238, 200]], ["flr", "Floor right", [260, 238, 200]]] : []);
  const zoomShow = (k) => { zk = k; zChips && zChips.set(k); back.classList.toggle("show", !!k); if (!k) { Z.reset(); return; } const a = AREAS(pn()).find((x) => x[0] === k); a && Z.to(a[2]); };
  const buildZoom = () => { zr.querySelector(".chips")?.remove(); zChips = chips(zr, AREAS(pn()).map((a) => [a[0], a[1]]), null, (k) => zoomShow(k && k !== zk ? k : null), { label: "Zoom in", toggle: true }); };
  back.addEventListener("click", () => zoomShow(null));
  const mqz = () => { if (!mqP.matches && zk) zoomShow(null); }; mqP.addEventListener("change", mqz); F.on(() => mqP.removeEventListener("change", mqz));
  const list = () => allSteps(pn()).filter((x) => !(warm && x.prime));
  const expand = (c) => {
    const P = pn(), inst = INST_PARTS[P], eng = ENG_PARTS;
    return ids(c).flatMap((id) => (id === "inst" ? inst : id === "eng" ? eng : [id]));
  };
  const pos = (id) => (FL.walk ? STN[id] : CT[id]);
  const nameOf = (it) => it.n || ids(it.c).map((c) => (G[c] ? G[c].getAttribute("aria-label") : (FL.walk ? STN[c].l.toLowerCase() : CT[c].n))).join(" or ");
  const G = {};   // control id -> <g>
  function hook(g, id) { g.setAttribute("data-id", id);
    g.addEventListener("click", () => tap(id)); g.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); tap(id); } }); G[id] = g; }
  // Hit targets follow the visible body (and the label, if it is unambiguous), never the
  // group's bbox. Including the label in getBBox made short words like STROBE sit under a
  // later, wider neighbor such as AVIONICS. Padding is split at the midpoint of each gap.
  function boxOf(els) { let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
    for (const el of els) { const b = el.getBBox(); x1 = Math.min(x1, b.x); y1 = Math.min(y1, b.y); x2 = Math.max(x2, b.x + b.width); y2 = Math.max(y2, b.y + b.height); }
    return isFinite(x1) ? { x: x1, y: y1, w: x2 - x1, h: y2 - y1 } : null; }
  const ov = (a, b) => a.x + a.w > b.x + 0.05 && b.x + b.w > a.x + 0.05 && a.y + a.h > b.y + 0.05 && b.y + b.h > a.y + 0.05;
  const gap = (a, b, xy) => { const s = xy === "x" ? "w" : "h", a0 = a[xy], a1 = a[xy] + a[s], b0 = b[xy], b1 = b[xy] + b[s];
    return a1 <= b0 ? { mid: (a1 + b0) / 2, g: b0 - a1 } : b1 <= a0 ? { mid: (b1 + a0) / 2, g: a0 - b1 } : { mid: (a0 + a1 + b0 + b1) / 4, g: Math.max(a0, b0) - Math.min(a1, b1) }; };
  function shrink(A, r, xy, m, aLow, past) {
    const s = xy === "x" ? "w" : "h", end = A[xy] + A[s];
    const edge = past ? m : (aLow ? Math.max(m, r[xy] + r[s]) : Math.min(m, r[xy]));
    if (aLow) A[s] = Math.max(0.01, Math.min(end, edge) - A[xy]);
    else { A[xy] = Math.min(Math.max(A[xy], edge), end - 0.01); A[s] = Math.max(0.01, end - A[xy]); }
  }
  const inside = (outer, inner) => { const ox = Math.min(outer.x + outer.w, inner.x + inner.w) - Math.max(outer.x, inner.x), oy = Math.min(outer.y + outer.h, inner.y + inner.h) - Math.max(outer.y, inner.y); const ia = inner.w * inner.h; return ia > 1 && ox > 0 && oy > 0 && ox * oy > 0.6 * ia; };
  function clipOne(A, aR, B, bR) {
    if (!ov(A, B)) return;
    if (inside(aR, bR)) {   // A is the larger body; yield the strip the smaller control occupies (G1000 MFD vs engine column)
      const l = bR.x - aR.x, rgt = aR.x + aR.w - (bR.x + bR.w), t = bR.y - aR.y, bo = aR.y + aR.h - (bR.y + bR.h);
      const edge = Math.min(l, rgt, t, bo);
      if (edge === l) shrink(A, aR, "x", Math.max(bR.x + bR.w, B.x + B.w), false, true);
      else if (edge === rgt) shrink(A, aR, "x", Math.min(bR.x, B.x), true, true);
      else if (edge === t) shrink(A, aR, "y", Math.max(bR.y + bR.h, B.y + B.h), false, true);
      else shrink(A, aR, "y", Math.min(bR.y, B.y), true, true);
      return;
    }
    const gx = gap(aR, bR, "x"), gy = gap(aR, bR, "y"), aLowX = aR.x + aR.w / 2 <= bR.x + bR.w / 2, aLowY = aR.y + aR.h / 2 <= bR.y + bR.h / 2;
    if (gx.g >= gy.g) shrink(A, aR, "x", gx.mid, aLowX, false); else shrink(A, aR, "y", gy.mid, aLowY, false);
  }
  function placeHits() {
    const items = [];
    for (const id of Object.keys(G)) {
      const g = G[id];
      g.querySelectorAll(".sf-hit").forEach((el) => el.remove());
      const body = boxOf([...g.querySelectorAll(".sf-body")]);
      if (!body) continue;
      const pad = 8, cx = body.x + body.w / 2, cy = body.y + body.h / 2;
      const hw = Math.max(28, body.w + pad * 2), hh = Math.max((pos(id) || {}).hmin || 32, body.h + pad * 2);
      const labs = [...g.querySelectorAll(".sf-lab")].map((el) => {
        const b = el.getBBox();
        return { ref: { x: b.x, y: b.y, w: b.width, h: b.height }, hit: { x: b.x - 3, y: b.y - 3, w: b.width + 6, h: b.height + 6 } };
      }).filter((x) => x.ref.w > 0.2 && x.ref.h > 0.2);
      items.push({ g, body, bodyHit: { x: cx - hw / 2, y: cy - hh / 2, w: hw, h: hh }, labs });
    }
    const refs = (it) => [it.body, ...it.labs.map((L) => L.ref)];
    const hits = (it) => [it.bodyHit, ...it.labs.map((L) => L.hit)];
    for (let pass = 0; pass < 3; pass++) for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
      const A = items[i], B = items[j];
      const aHits = hits(A), bHits = hits(B), aRefs = refs(A), bRefs = refs(B);
      for (let ai = 0; ai < aHits.length; ai++) for (let bi = 0; bi < bHits.length; bi++) {
        clipOne(aHits[ai], aRefs[ai], bHits[bi], bRefs[bi]);
        clipOne(bHits[bi], bRefs[bi], aHits[ai], aRefs[ai]);
      }
    }
    for (const it of items) {
      it.g.prepend(s("rect", { x: it.bodyHit.x, y: it.bodyHit.y, width: it.bodyHit.w, height: it.bodyHit.h, class: "sf-hit" }));
      for (const L of it.labs) {
        const c = { x: L.ref.x + L.ref.w / 2, y: L.ref.y + L.ref.h / 2 };
        if (L.hit.w < 2 || L.hit.h < 2 || c.x < L.hit.x || c.x > L.hit.x + L.hit.w || c.y < L.hit.y || c.y > L.hit.y + L.hit.h) continue;
        it.g.prepend(s("rect", { x: L.hit.x, y: L.hit.y, width: L.hit.w, height: L.hit.h, class: "sf-hit" }));
      }
    }
  }
  function drawWalk() { const add = (el) => (svg.append(el), el);
    add(s("rect", { x: 18, y: 66, width: 324, height: 26, rx: 4, class: "sf-air" }));                       // wing
    for (const [x1, x2] of [[30, 100], [100, 162], [198, 260], [260, 330]]) add(s("line", { x1, y1: 85, x2, y2: 85, class: "sf-faint" }));
    for (const x of [100, 260]) add(s("line", { x1: x, y1: 85, x2: x, y2: 92, class: "sf-faint" }));
    add(s("path", { d: "M136,192 L224,192 L222,206 L138,206 Z", class: "sf-air" })); add(s("line", { x1: 140, y1: 200, x2: 220, y2: 200, class: "sf-faint" }));   // stabilizer, elevator
    for (const x of [148, 204]) add(s("rect", { x, y: 104, width: 8, height: 14, rx: 2, class: "sf-air" }));          // main wheels
    add(s("path", { d: "M172,22 Q180,16 188,22 L196,48 L198,128 L186,206 L174,206 L162,128 L164,48 Z", class: "sf-air" }));   // fuselage
    add(s("rect", { x: 178, y: 168, width: 4, height: 40, rx: 1, class: "sf-air" }));                                  // fin
    add(s("line", { x1: 156, y1: 16, x2: 204, y2: 16, class: "sf-edge" }));                                             // propeller
    for (const id of Object.keys(STN)) { const c = STN[id], n = id.slice(1), g = s("g", { class: "sf-c", tabindex: "0", role: "button", "aria-label": "the " + c.l.toLowerCase().replace(/^r /, "right ").replace(/^l /, "left ") + " station" });
      g.append(s("circle", { cx: c.x, cy: c.y, r: 9, class: "sf-body" }), T({ x: c.x, y: c.y + 3, class: "sf-num" }, n), T(Object.assign({ x: c.lx, y: c.ly, class: "sf-lab" }, c.a ? { style: "text-anchor:" + c.a } : {}), c.l));
      svg.append(g); hook(g, id); } }
  function drawPanel() { const P = pn(), add = (el) => (svg.append(el), el), used = new Set(list().flatMap((x) => ids(x.c)));
    const ln = (x1, y1, x2, y2, c = "sf-faint") => add(s("line", { x1, y1, x2, y2, class: c }));
    const rc = (x, y, w, hh, c = "sf-faint", rx = 3) => s("rect", { x, y, width: w, height: hh, rx, class: c });
    ln(4, 26, 356, 26, "sf-edge");   // glareshield
    if (floor) { ln(4, 198, 356, 198, "sf-faint"); }
    if (P === "g") { add(rc(182, 40, 16, 70)); }   // audio panel
    CT.eng.x = P === "g" ? 220 : 38; CT.inst.x = P === "g" ? 122 : 135; CT.inst.y = P === "g" ? 75 : 72;
    CT.inst.l = P === "g" ? "PFD" : "INSTRUMENTS"; CT.inst.in = P === "g" ? 1 : 0; CT.inst.ly = P === "g" ? 0 : 124; CT.key.l = "IGNITION"; CT.key.n = "the ignition switch";
    CT.ann.top = P !== "g"; CT.ann.x = P === "g" ? 122 : 38; CT.ann.y = P === "g" ? 38 : 20; CT.ann.ly = P === "g" ? 28 : 0;
    if (P === "g") {
      Object.assign(CT.asi, { x: 79, y: 69 }); Object.assign(CT.att, { x: 119, y: 70 }); Object.assign(CT.alt, { x: 159, y: 65 });
      Object.assign(CT.hdg, { x: 122, y: 106 }); Object.assign(CT.vsi, { x: 169, y: 66 });
      Object.assign(CT.tach, { x: 220, y: 46 }); Object.assign(CT.oil, { x: 220, y: 64 }); Object.assign(CT.fuelq, { x: 220, y: 82 }); Object.assign(CT.amm, { x: 220, y: 100 });
    } else {
      Object.assign(CT.asi, { x: 95, y: 52 }); Object.assign(CT.att, { x: 135, y: 52 }); Object.assign(CT.alt, { x: 175, y: 52 });
      Object.assign(CT.tc, { x: 95, y: 92 }); Object.assign(CT.hdg, { x: 135, y: 92 }); Object.assign(CT.vsi, { x: 175, y: 92 });
      Object.assign(CT.tach, { x: 38, y: 43 }); Object.assign(CT.oil, { x: 38, y: 61 }); Object.assign(CT.fuelq, { x: 38, y: 79 }); Object.assign(CT.amm, { x: 38, y: 97 });
    }
    const D = {
      prop: (g) => g.append(s("ellipse", { cx: 180, cy: 13, rx: 44, ry: 6, class: "sf-body" }), s("circle", { cx: 180, cy: 13, r: 3, class: "sf-body" })),
      ckl: (g) => g.append(s("rect", { x: 14, y: 2, width: 14, height: 12, rx: 2, class: "sf-body" }), s("line", { x1: 17, y1: 6, x2: 25, y2: 6, class: "sf-mark" }), s("line", { x1: 17, y1: 10, x2: 25, y2: 10, class: "sf-mark" })),
      ann: (g) => g.append(P === "g" ? s("rect", { x: 78, y: 34, width: 88, height: 8, rx: 1, class: "sf-body" }) : s("rect", { x: 14, y: 16, width: 48, height: 7, rx: 1, class: "sf-body" })),
      inst: (g) => { if (P === "g") g.append(s("rect", { x: 70, y: 34, width: 104, height: 82, rx: 3, class: "sf-body" })); else for (const [x, y] of [[95, 52], [135, 52], [175, 52], [95, 92], [135, 92], [175, 92]]) g.append(s("circle", { cx: x, cy: y, r: 16, class: "sf-body" })); },
      mfd: (g) => g.append(s("rect", { x: 206, y: 34, width: 112, height: 82, rx: 3, class: "sf-body" })),
      eng: (g) => { if (P === "g") g.append(s("rect", { x: 208, y: 38, width: 24, height: 74, rx: 2, class: "sf-body" }), ...[50, 64, 78, 92].map((y) => s("line", { x1: 212, y1: y, x2: 228, y2: y, class: "sf-mark" })));
        else g.append(...[36, 54, 72, 90].map((y) => s("rect", { x: 14, y, width: 48, height: 14, rx: 3, class: "sf-body" }))); },
      asi: (g) => g.append(P === "g" ? s("rect", { x: 72, y: 42, width: 14, height: 54, rx: 1, class: "sf-body" }) : s("circle", { cx: 95, cy: 52, r: 16, class: "sf-body" })),
      att: (g) => g.append(P === "g" ? s("rect", { x: 88, y: 44, width: 62, height: 52, rx: 2, class: "sf-body" }) : s("circle", { cx: 135, cy: 52, r: 16, class: "sf-body" })),
      alt: (g) => g.append(P === "g" ? s("rect", { x: 152, y: 42, width: 14, height: 46, rx: 1, class: "sf-body" }) : s("circle", { cx: 175, cy: 52, r: 16, class: "sf-body" })),
      tc: (g) => g.append(s("circle", { cx: 95, cy: 92, r: 16, class: "sf-body" })),
      hdg: (g) => g.append(P === "g" ? s("rect", { x: 88, y: 100, width: 68, height: 12, rx: 1, class: "sf-body" }) : s("circle", { cx: 135, cy: 92, r: 16, class: "sf-body" })),
      vsi: (g) => g.append(P === "g" ? s("rect", { x: 166, y: 48, width: 6, height: 36, rx: 1, class: "sf-body" }) : s("circle", { cx: 175, cy: 92, r: 16, class: "sf-body" })),
      tach: (g) => g.append(P === "g" ? s("rect", { x: 208, y: 38, width: 24, height: 16, rx: 1, class: "sf-body" }) : s("rect", { x: 14, y: 36, width: 48, height: 14, rx: 3, class: "sf-body" })),
      oil: (g) => g.append(P === "g" ? s("rect", { x: 208, y: 56, width: 24, height: 14, rx: 1, class: "sf-body" }) : s("rect", { x: 14, y: 54, width: 48, height: 14, rx: 3, class: "sf-body" })),
      fuelq: (g) => g.append(P === "g" ? s("rect", { x: 208, y: 72, width: 24, height: 14, rx: 1, class: "sf-body" }) : s("rect", { x: 14, y: 72, width: 48, height: 14, rx: 3, class: "sf-body" })),
      amm: (g) => g.append(P === "g" ? s("rect", { x: 208, y: 88, width: 24, height: 16, rx: 1, class: "sf-body" }) : s("rect", { x: 14, y: 90, width: 48, height: 14, rx: 3, class: "sf-body" })),
      rad: (g) => g.append(...[34, 54, 74, 94].map((y) => s("rect", { x: 220, y, width: 60, height: 16, rx: 2, class: "sf-body" }))),
      key: (g) => g.append(s("circle", { cx: 22, cy: 152, r: 10, class: "sf-body" }), s("line", { x1: 22, y1: 146, x2: 22, y2: 158, class: "sf-mark" })),
      malt: (g) => g.append(s("rect", { x: 46, y: 141, width: 8, height: 22, rx: 2, class: "sf-body" })), mbat: (g) => g.append(s("rect", { x: 56, y: 141, width: 8, height: 22, rx: 2, class: "sf-body" })),
      stby: (g) => g.append(s("rect", { x: 77, y: 142, width: 10, height: 20, rx: 2, class: "sf-body" })),
      pump: (g) => g.append(s("rect", { x: 103, y: 142, width: 10, height: 20, rx: 2, class: "sf-body" })),
      bcn: (g) => g.append(s("rect", { x: 125, y: 142, width: 10, height: 20, rx: 2, class: "sf-body" })),
      land: (g) => g.append(s("rect", { x: 145, y: 142, width: 10, height: 20, rx: 2, class: "sf-body" })), taxi: (g) => g.append(s("rect", { x: 164, y: 142, width: 10, height: 20, rx: 2, class: "sf-body" })),
      nav: (g) => g.append(s("rect", { x: 183, y: 142, width: 10, height: 20, rx: 2, class: "sf-body" })),
      strb: (g) => g.append(s("rect", { x: 202, y: 142, width: 10, height: 20, rx: 2, class: "sf-body" })),
      avn: (g) => g.append(s("rect", { x: 223, y: 141, width: 18, height: 22, rx: 2, class: "sf-body" })),
      bus1: (g) => g.append(s("rect", { x: 223, y: 141, width: 9, height: 22, rx: 2, class: "sf-body" })),
      bus2: (g) => g.append(s("rect", { x: 234, y: 141, width: 9, height: 22, rx: 2, class: "sf-body" })),
      thr: (g) => g.append(s("line", { x1: 262, y1: 132, x2: 262, y2: 144, class: "sf-mark" }), s("circle", { cx: 262, cy: 152, r: 8, class: "sf-body" })),
      mix: (g) => g.append(s("line", { x1: 296, y1: 132, x2: 296, y2: 144, class: "sf-mark" }), s("circle", { cx: 296, cy: 152, r: 8, class: "sf-body" }), s("circle", { cx: 296, cy: 152, r: 4, class: "sf-mark" })),
      flp: (g) => g.append(s("rect", { x: 332, y: 128, width: 8, height: 36, rx: 3, class: "sf-mark" }), s("rect", { x: 326, y: 128, width: 20, height: 8, rx: 2, class: "sf-body" })),
      door: (g) => g.append(s("rect", { x: 8, y: 206, width: 16, height: 32, rx: 3, class: "sf-body" }), s("line", { x1: 19, y1: 220, x2: 19, y2: 226, class: "sf-mark" })),
      seat: (g) => g.append(s("rect", { x: 42, y: 204, width: 16, height: 18, rx: 3, class: "sf-body" }), s("rect", { x: 40, y: 224, width: 20, height: 12, rx: 3, class: "sf-body" })),
      brk: (g) => g.append(s("rect", { x: 78, y: 214, width: 6, height: 22, rx: 2, class: "sf-body" }), s("rect", { x: 88, y: 214, width: 6, height: 22, rx: 2, class: "sf-body" })),
      yoke: (g) => g.append(s("path", { d: "M112,212 L112,226 Q112,230 116,230 L140,230 Q144,230 144,226 L144,212", class: "sf-body", style: "fill:none" }), s("rect", { x: 125, y: 222, width: 6, height: 14, rx: 1, class: "sf-body" })),
      trim: (g) => g.append(s("rect", { x: 163, y: 206, width: 10, height: 32, rx: 5, class: "sf-body" }), ...[214, 222, 230].map((y) => s("line", { x1: 165, y1: y, x2: 171, y2: y, class: "sf-mark" }))),
      fsel: (g) => g.append(s("circle", { cx: 204, cy: 222, r: 11, class: "sf-body" }), s("line", { x1: 204, y1: 213, x2: 204, y2: 231, class: "sf-mark" })),
      fsh: (g) => g.append(s("line", { x1: 240, y1: 214, x2: 240, y2: 230, class: "sf-mark" }), s("circle", { cx: 240, cy: 214, r: 6, class: "sf-body" })),
      cb: (g) => { for (let r = 0; r < 2; r++) for (let k = 0; k < 5; k++) g.append(s("circle", { cx: 284 + k * 8, cy: 216 + r * 12, r: 3, class: "sf-body" })); },
    };
    const has = (id) => !((P === "r" && (id === "stby" || id === "mfd" || id === "bus1" || id === "bus2")) || (P === "g" && (id === "rad" || id === "tc" || id === "avn")));
    const instP = INST_PARTS[P], engP = ENG_PARTS, practice = mode === "practice";
    const instSplit = practice || used.has("inst") || instP.some((k) => used.has(k));
    const engSplit = practice || used.has("eng") || engP.some((k) => used.has(k));
    const usedDraw = new Set(used);
    if (used.has("inst") || instSplit) instP.forEach((k) => { if (used.has("inst") || used.has(k) || practice) usedDraw.add(k); });
    if (used.has("eng") || engSplit) engP.forEach((k) => { if (used.has("eng") || used.has(k) || practice) usedDraw.add(k); });
    if (instSplit) { const g = s("g", { class: "sf-off" }); D.inst(g); svg.append(g); }
    if (engSplit) { const g = s("g", { class: "sf-off" }); D.eng(g); svg.append(g); }
    const skipGroup = (id) => (id === "inst" && instSplit) || (id === "eng" && engSplit);
    const order = ["prop", "ckl", "inst", "mfd", "eng", "ann", "rad", "asi", "att", "alt", "tc", "hdg", "vsi", "tach", "oil", "fuelq", "amm", "key", "malt", "mbat", "stby", "pump", "bcn", "land", "taxi", "nav", "strb", "avn", "bus1", "bus2", "thr", "mix", "flp", ...FLOOR];
    const isPart = (id) => instP.includes(id) || engP.includes(id);
    const tightTop = practice || instSplit;
    const partLab = (id) => (P === "g" ? {
      asi: { x: 79, y: 124, l: "AIRSPEED" }, att: { x: 122, y: 78, l: "ATTITUDE" }, alt: { x: 159, y: 124, l: "ALTIMETER" },
      hdg: { x: 122, y: 136, l: "HEADING" }, vsi: { x: 188, y: 124, l: "VSI" },
      tach: { x: 220, y: 46, l: "TACH" }, oil: { x: 220, y: 64, l: "OIL" }, fuelq: { x: 220, y: 82, l: "FUEL" }, amm: { x: 220, y: 100, l: "AMPS" },
    } : {
      asi: { x: 90, y: 32, l: "AIRSPEED" }, att: { x: 135, y: 32, l: "ATTITUDE" }, alt: { x: 184, y: 32, l: "ALTIMETER" },
      tc: { x: 108, y: 124, l: "TURN COORD", anchor: "end" }, hdg: { x: 140, y: 124, l: "HEADING" }, vsi: { x: 188, y: 124, l: "VSI" },
      tach: { x: 38, y: 43, l: "TACH" }, oil: { x: 38, y: 61, l: "OIL" }, fuelq: { x: 38, y: 79, l: "FUEL" }, amm: { x: 38, y: 97, l: "AMPS" },
    })[id];
    // Eyebrow labels: checklist sits to the right of its icon; ANNUN sits in the open
    // glare, never in the strip, under the icon, or on the G1000 PFD bezel.
    const topLab = (id) => (P === "g" ? {
      ckl: { x: 36, y: 10, l: "CHECKLIST", anchor: "start" }, ann: { x: 114, y: 22, l: "ANNUN" },
    } : {
      ckl: { x: 34, y: 10, l: "CHECKLIST", anchor: "start" }, ann: { x: 100, y: 10, l: "ANNUN", anchor: "start" },
    })[id];
    const addLab = (g, id, c, quiet) => {
      const cls = "sf-lab" + (quiet ? " sf-qlab" : "") + (isPart(id) ? " sf-ilab" : "");
      const pl = partLab(id) || topLab(id);
      if (pl) { g.append(T(Object.assign({ x: pl.x, y: pl.y, class: cls }, pl.anchor ? { style: "text-anchor:" + pl.anchor } : {}), pl.l)); return; }
      if (c.in) g.append(T({ x: c.x, y: 79, class: cls }, c.l));
      else if (c.side) g.append(T({ x: c.x + (id === "prop" ? 52 : 13), y: c.y + 4, class: cls, style: "text-anchor:start" }, c.l));
      else if (c.top) g.append(T({ x: 68, y: 23, class: cls, style: "text-anchor:start" }, c.l));
      else {
        const y0 = c.floor ? 240 : 165;
        if (c.ly > 170) {
          // Land the tick on the control's actual ink. A pair (LAND/TAXI, MASTER, etc.)
          // gets a short bracket across both bodies so the line doesn't point at the gap.
          let cx = c.x, left = c.x, right = c.x, multi = false;
          const bodies = [...g.querySelectorAll(".sf-body")];
          if (bodies.length) {
            let x1 = Infinity, x2 = -Infinity;
            for (const el of bodies) {
              const b = el.getBBox();
              x1 = Math.min(x1, b.x);
              x2 = Math.max(x2, b.x + b.width);
            }
            if (isFinite(x1) && x2 > x1) { left = x1; right = x2; cx = (x1 + x2) / 2; multi = bodies.length > 1; }
          }
          if (multi) g.append(s("line", { x1: left, y1: y0, x2: right, y2: y0, class: "sf-tick sf-bracket" }));
          g.append(s("line", { x1: cx, y1: y0, x2: cx, y2: c.ly - 9, class: "sf-tick" }));
        }
        g.append(T({ x: c.x, y: c.ly, class: cls }, c.l));
      }
    };
    for (const id of order) {
      if (!has(id) || skipGroup(id) || (FLOOR.includes(id) && !floor)) continue;
      const needed = usedDraw.has(id);
      if (!needed && !practice) {
        if (BASE.includes(id) || (floor && FLOOR.includes(id))) { const g = s("g", { class: "sf-off" }); D[id](g); svg.append(g); if (P === "g" && (id === "inst" || id === "mfd")) add(T({ x: CT[id].x, y: 79, class: "sf-dim" }, id === "inst" ? "PFD" : "MFD")); }
        continue;
      }
      const c = CT[id], g = s("g", { class: "sf-c", tabindex: "0", role: "button", "aria-label": c.n }); D[id](g); svg.append(g);
      addLab(g, id, c, practice && !needed);
      hook(g, id);
    }
    // Panel legends from the 172S POH: the split rocker is labeled MASTER, with ALT and BAT
    // on the two halves (POH 7). The G1000 avionics master is labeled AVIONICS over BUS 1 and 2.
    const cap = (ids, x, y, lab) => {
      const on = ids.some((id) => usedDraw.has(id) || (practice && has(id)));
      if (!on) return;
      const quiet = practice && !ids.some((id) => usedDraw.has(id));
      svg.append(T({ x, y, class: "sf-lab" + (quiet ? " sf-qlab" : "") }, lab));
    };
    cap(["malt", "mbat"], 55, 136, "MASTER");
    if (P === "g") cap(["bus1", "bus2"], 233, 136, "AVIONICS");
    }
  function drawAll() { svg.innerHTML = ""; for (const k in G) delete G[k];
    if (FL.walk) drawWalk(); else drawPanel();
    svg.append(s("line", { class: "sf-path", x1: 0, y1: 0, x2: 0, y2: 0, "marker-end": "url(#sfarr)", visibility: "hidden" }));
    const defs = s("defs"); const m = s("marker", { id: "sfarr", viewBox: "0 0 8 8", refX: 7, refY: 4, markerWidth: 6, markerHeight: 6, orient: "auto" }); m.append(s("path", { d: "M0,0 L8,4 L0,8 z", class: "sf-arrhead" })); defs.append(m); svg.prepend(defs);
    placeHits(); }
  const nb = (label, fn, cls = "btn") => { const b = h("button", { type: "button", class: cls }, label); b.onclick = fn; return b; };
  function reset() { i = 0; tries = 0; firstOk = 0; missed = []; t0 = 0; done = false; drawAll(); if (zk) zoomShow(null); buildZoom(); fitCard(); render(); }
  function tap(id) { if (mode === "learn" || done) return; const L = list(), it = L[i]; if (!t0) t0 = performance.now();
    if (expand(it.c).includes(id)) { if (!tries) firstOk++; else missed.push(it.t); tries = 0; i++; if (i >= L.length) done = true; render(it); return; }
    tries++; const g = G[id]; if (g) { g.classList.remove("bad"); void g.getBBox(); g.classList.add("bad"); setTimeout(() => g.classList.remove("bad"), 450); }
    render(null, tries); }
  const itemHtml = (it) => `<p class="sf-item">${rich(it.t)}</p>${it.k ? `<p class="sf-chk">${rich(it.k)}</p>` : ""}`;
  function render(justDone = null, tries2 = 0) { const L = list(), it = L[Math.min(i, L.length - 1)], prev = i > 0 ? L[i - 1] : null;
    svg.classList.remove("nolab"); svg.classList.toggle("nonum", mode !== "learn");
    phases.innerHTML = PH.map((p, k) => { const n = L.filter((x) => x.p === k).length, skip = FL.warm && warm && n === 0, cur = !done && it.p === k, past = done || (L.findIndex((x) => x.p === k) < i && !cur);
      return `<div class="sf-ph${cur ? " cur" : ""}${past && !skip ? " past" : ""}${skip ? " sf-skip" : ""}"><span class="sf-pn">${esc(p)}</span><span class="sf-pc">${skip ? "warm: skip" : n + (n === 1 ? " item" : " items")}</span></div>`; }).join("");
    const show = !done && (mode === "learn" || (mode === "practice" && tries2 >= 1)) ? expand(it.c) : [];
    const was = !done && prev ? expand(prev.c) : [];
    for (const [id, g] of Object.entries(G)) { g.classList.toggle("on", show.includes(id)); g.classList.toggle("was", was.includes(id) && !show.includes(id)); }
    if (zk && show.length && show.some((id) => { const q = pos(id), b = Z.box; return q && (q.x < b[0] + 4 || q.x > b[0] + b[2] - 4 || q.y < b[1] + 4 || q.y > b[1] + b[3] - 4); })) zoomShow(null);
    const path = svg.querySelector(".sf-path"), a = prev && !Array.isArray(prev.c) && pos(prev.c), b = show.length === 1 && pos(show[0]);
    if (mode === "learn" && a && b && prev.c !== show[0]) { const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), k = Math.min(14, d / 3);
      path.setAttribute("x1", a.x + (dx / d) * k); path.setAttribute("y1", a.y + (dy / d) * k); path.setAttribute("x2", b.x - (dx / d) * k); path.setAttribute("y2", b.y - (dy / d) * k); path.setAttribute("visibility", "visible"); }
    else path.setAttribute("visibility", "hidden");
    btns.innerHTML = "";   // card + buttons keep the same slots in every mode, so nothing jumps
    const unit = FL.walk ? "Station" : "Step";
    if (done) {
      card.innerHTML = `<span class="label">${mode === "learn" ? "Flow learned" : `Flow complete · ${firstOk} of ${L.length} first try`}</span><p class="sf-item">Now verify with the printed checklist.</p><p class="sf-why">${FL.walk ? "Walk it again with the POH checklist in hand and read every item at each station." : "Read each item and confirm it's set, then say \"checklist complete.\""}${missed.length ? ` Missed: ${missed.map((x) => esc(plain(x).split(":")[0])).join(", ")}.` : ""}</p>`;
      const nx = mode === "learn" ? "practice" : "learn";
      btns.append(nb("Again", reset, "btn pri"), nb(mode === "learn" ? "Practice it" : "Back to learn", () => { modeChips.set(nx); setMode(nx); }, "btn ghost")); return; }
    const head = `<span class="label">${unit} ${i + 1} of ${L.length} · ${esc(PHF[it.p])}</span>`;
    if (mode === "learn") { card.innerHTML = `${head}${itemHtml(it)}<p class="sf-why">${rich(it.w)}</p>`;
      const back = nb("← Back", () => { if (i > 0) { i--; render(); } }, "btn ghost"); back.disabled = i === 0; btns.append(back, nb(i === L.length - 1 ? "Finish →" : "Next →", () => { i++; if (i >= L.length) { i = L.length; done = true; } render(); }, "btn pri")); return; }
    const prompt = FL.walk ? "Tap that station on the airplane." : "Tap where you'd do this.";
    const last = justDone ? `<p class="sf-ok">✓ ${rich(justDone.t)}</p><p class="sf-why">${rich(justDone.w)}</p>` : "";
    const hint = tries2 >= 1 ? `<p class="sf-why">Not that one. It's ${esc(nameOf(it))}, lit in amber.</p>` : "";
    card.innerHTML = `${head}<p class="sf-item">${rich(it.t)}</p><p class="sf-why">${prompt}</p>${hint || last}`;
    btns.append(nb("Start over", reset, "btn ghost"), nb("Show me", () => render(null, 1), "btn ghost")); }
  // The card keeps the height of its tallest possible content (both panels, every step, the finish), so the buttons never move.
  function fitCard() { const L = ["r", "g"].flatMap((p) => allSteps(p)), keep = card.innerHTML; card.style.minHeight = "0"; let mx = 0;
    for (const it of L) { card.innerHTML = `<span class="label">Step 10 of 25 · ${esc(PHF[it.p])}</span>${itemHtml(it)}<p class="sf-why">${rich(it.w)}</p>`; mx = Math.max(mx, Math.ceil(card.getBoundingClientRect().height));
      card.innerHTML = `<span class="label">Step 10 of 25 · ${esc(PHF[it.p])}</span><p class="sf-item">${esc(it.t)}</p><p class="sf-why">Tap where you'd do this.</p><p class="sf-ok">✓ ${esc(it.t)}</p><p class="sf-why">${rich(it.w)}</p>`; mx = Math.max(mx, Math.ceil(card.getBoundingClientRect().height)); }
    card.innerHTML = `<span class="label">Flow complete · 15 of 25 first try</span><p class="sf-item">Now verify with the printed checklist.</p><p class="sf-why">Walk it again with the POH checklist in hand and read every item at each station. Missed: Mixture, Fuel pump, Magnetos.</p>`; mx = Math.max(mx, Math.ceil(card.getBoundingClientRect().height));
    card.innerHTML = keep; card.style.minHeight = mx + "px"; }
  let rz = 0; const onRz = () => { clearTimeout(rz); rz = setTimeout(fitCard, 150); }; addEventListener("resize", onRz); F.on(() => { clearTimeout(rz); removeEventListener("resize", onRz); });
  function setMode(m) { mode = m === "practice" ? "practice" : "learn"; reset(); }
  const r1 = row(F.ctrl, "Mode"); const modeChips = chips(r1, [["learn", "Learn"], ["practice", "Practice"]], mode, (v) => setMode(v || "learn"), { label: "Mode" });
  if (FL.panels) { const r2 = row(F.ctrl, null); r2.classList.add("sf-opts"); const o1 = h("div", { class: "sf-opt" }, h("span", { class: "label ctrl-lab" }, "Panel")); r2.append(o1);
    chips(o1, [["r", "Round"], ["g", "G1000"]], panel, (v) => { panel = v || "r"; try { localStorage.setItem("sqs.panel", panel); } catch (e) {} reset(); explain(); }, { label: "Panel" });
    if (FL.warm) { const o2 = h("div", { class: "sf-opt" }, h("span", { class: "label ctrl-lab" }, "Engine")); r2.append(o2); chips(o2, [["cold", "Cold"], ["warm", "Warm"]], "cold", (v) => { warm = v === "warm"; reset(); }, { label: "Engine" }); } }
  function explain() { const P = pn(); F.caption(FL.cap, FL.title(P));
    F.explain(rich(FL.text(P) + `${FL.walk ? "" : " The panel is simplified; switch positions vary between airplanes."} <b>Confirm with your [[CFI]] and your airplane's [[POH]].</b> <span class="src">${FL.src(P)}</span>`)); }
  explain(); reset();
  return { destroy: () => F.destroy() };
}
