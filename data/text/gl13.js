// GL13 lesson text · Flight Instruments. Sources: PHAK Ch 8; 14 CFR 91.121, 91.205; C172S POH Sec 2, 3, 5, 7 (facts only).
const CFI = `<p class="note"><strong>In the airplane:</strong> confirm the details with your CFI and your aircraft's POH.</p>`;
export default {
  sections: [
    { id: "asi", label: "Pitot-static and airspeed · PHAK 8", title: "Pitot-static system and airspeed",
      body: `<p>The <strong>pitot tube</strong> faces the airflow and senses <em>total</em> pressure (static plus dynamic, or ram). The <strong>static ports</strong> on the side of the fuselage sense the still air pressure around you. The <strong>altimeter</strong> and <strong>VSI</strong> use only static pressure. The <strong>airspeed indicator</strong> is the one instrument that uses both: it measures the difference between pitot and static pressure. <span class="src">PHAK 8</span></p>
<p><strong>Types of airspeed</strong>: <span class="src">PHAK 8</span></p>
<ul><li><strong>Indicated (IAS)</strong>: read directly from the instrument. POH takeoff, landing and stall speeds are IAS and don't change with altitude or temperature.</li>
<li><strong>Calibrated (CAS)</strong>: IAS corrected for installation and instrument error. The error is largest at low speed. The POH has a calibration table.</li>
<li><strong>True (TAS)</strong>: CAS corrected for altitude and nonstandard temperature. Rule of thumb: add about 2% of CAS per 1,000 ft. TAS is used for flight planning and flight plans.</li>
<li><strong>Groundspeed (GS)</strong>: TAS corrected for wind.</li></ul>
<p><strong>Markings</strong>: white arc is the flap operating range (bottom V<sub>S0</sub>, top V<sub>FE</sub>); green arc is the normal range (bottom V<sub>S1</sub>, top V<sub>NO</sub>); yellow arc is smooth air only, with caution; red line is V<sub>NE</sub>. Not marked: V<sub>A</sub> (it changes with weight), V<sub>X</sub>, V<sub>Y</sub>, gear speeds. <span class="src">PHAK 8</span></p>
<div class="btns mt"><a class="btn arrow" href="#/lesson/vs1">V-speeds: what each one means, on the dial</a></div>`,
      viz: { type: "asi" },
      kdr: { k: "Pitot-static system; types of airspeed; ASI markings.", d: "Convert IAS to CAS to TAS; read the arcs.", r: "Using IAS for navigation or TAS for stall speed.", codes: ["PA.I.G.K1h"] } },
    { id: "alt", label: "Altimeter · PHAK 8 · 14 CFR 91.121", title: "Altimeter and altimeter errors",
      body: `<p>The altimeter is an aneroid barometer: sealed wafers expand as static pressure drops in a climb. It assumes the standard atmosphere, so it's only right when the setting and temperature match. <span class="src">PHAK 8</span></p>
<p><strong>Pressure</strong>: fly from high pressure toward low pressure without resetting, and you're <strong>lower than indicated</strong>. About 1 inch of mercury is 1,000 ft. In the PHAK example, keeping a 29.94 setting where 29.69 is current puts you about 250 ft low. <strong>Temperature</strong>: colder than standard, you're lower than indicated ("from hot to cold, look out below"). Over mountains, certain conditions can make the altimeter read 1,000 ft or more too high. <span class="src">PHAK 8</span></p>`,
      viz: { type: "altimeter" },
      body2: `<p><strong>Setting it</strong>: below 18,000 ft MSL use the current setting of a station along the route within 100 NM; at and above 18,000, 29.92. Before takeoff, set the current setting; the altimeter should read field elevation, and if it's off by more than 75 ft, it needs repair. <span class="src">14 CFR 91.121 · PHAK 8</span></p>
<p><strong>Five altitudes</strong>: <em>indicated</em> (read with the current setting); <em>true</em> (above mean sea level; chart elevations are true); <em>absolute</em> (above the ground, AGL); <em>pressure</em> (indicated with 29.92 set, used for performance and flight levels); and <em>density</em> (pressure altitude corrected for nonstandard temperature, the one that predicts performance). <span class="src">PHAK 8</span></p>`,
      kdr: { k: "Altimeter principle, errors and settings; types of altitude.", d: "Set and check the altimeter; correct for pressure and temperature.", r: "Flying into low pressure or cold air on an old setting.", codes: ["PA.I.G.K1h", "PA.VIII.A.K1a"] } },
    { id: "vsi", label: "VSI · PHAK 8", title: "Vertical speed indicator (VSI)",
      body: `<p>The VSI compares current static pressure with pressure in its case, which leaks through a <strong>calibrated leak</strong>. It shows <strong>trend</strong> right away (the needle's direction) and a stable <strong>rate</strong> after a lag of about 6–9 seconds. Rough control or turbulence makes the lag longer. An instantaneous VSI (IVSI) uses accelerometers to cut the lag. <span class="src">PHAK 8</span></p>
<p><strong>Check</strong>: near zero on the ramp and before takeoff. If it sits slightly off zero, use that reading as zero. <span class="src">PHAK 8</span></p>`,
      viz: { type: "vsilag" },
      kdr: { k: "VSI operation and lag.", d: "Use the VSI for trend; hold attitude while the rate settles.", r: "Chasing the VSI.", codes: ["PA.I.G.K1h"] } },
    { id: "block", label: "Blockages · PHAK 8 · C172S POH", title: "Pitot-static blockages",
      body: `<p>Wrong readings almost always mean a blockage: ice, water, dirt or insects. A blocked pitot affects only the airspeed; a blocked static port affects all three. <span class="src">PHAK 8</span></p>
<ul><li><strong>Pitot blocked, drain open</strong>: the pressure bleeds out and the airspeed drops to <strong>zero</strong>.</li>
<li><strong>Pitot and drain both blocked</strong>: pressure is trapped, so the ASI acts like an <strong>altimeter</strong>: it reads higher as you climb and lower as you descend, and doesn't respond to real speed changes.</li>
<li><strong>Static blocked</strong>: the altimeter <strong>freezes</strong>, the VSI sits at <strong>zero</strong>, and the airspeed reads <strong>low above</strong> the altitude where it blocked and <strong>high below</strong> it.</li></ul>`,
      viz: { type: "pitotstatic" },
      body2: `<p><strong>Alternate static source</strong>: in the 172S, a valve below the throttle supplies static pressure from inside the cabin. Cabin pressure is a little lower than outside, so airspeed and altitude read slightly high. The POH gives a maximum variation of 4 knots and 30 ft with the windows closed, and a separate calibration table. Pitot heat helps against ice in the pitot tube. <span class="src">C172S POH Sec 3, 5, 7 · PHAK 8</span></p>
<p>In a glass cockpit, an <strong>air data computer (ADC)</strong> takes the same pitot, static and temperature inputs and computes airspeed, altitude, vertical speed and TAS. A blocked port fools it just the same. <span class="src">PHAK 8</span></p>${CFI}`,
      kdr: { k: "Pitot-static blockages; alternate static; ADC.", d: "Identify a blockage from the instrument pattern and respond.", r: "Trusting an airspeed that moves the wrong way.", codes: ["PA.I.G.K1h", "PA.IX.C.K2c"] } },
    { id: "gyro", label: "Gyroscopes · PHAK 8", title: "Gyroscopes: rigidity and precession",
      body: `<p>A gyro is a heavy, fast-spinning rotor. It has two properties: <strong>rigidity in space</strong> (it keeps pointing the same way however you move its base) and <strong>precession</strong> (a force applied to it acts as if applied 90° later in the direction of rotation). <span class="src">PHAK 8</span></p>
<p>The attitude and heading indicators use rigidity; the turn indicators use precession. Precession from bearing friction also makes the heading indicator drift. <span class="src">PHAK 8</span></p>`,
      viz: { type: "gyro" },
      body2: `<p><strong>Power sources</strong>: typically an engine-driven vacuum pump spins the attitude and heading indicators (suction usually about 4.5–5.5 in. Hg), and the electrical system powers the turn coordinator, so one failure doesn't take away all bank information. Low suction means those gyros may be unreliable; watch the suction gauge. <span class="src">PHAK 8</span></p>${CFI}`,
      kdr: { k: "Gyroscopic principles and power sources.", d: "Check the suction gauge and cross-check gyro instruments.", r: "Missing a slow vacuum failure.", codes: ["PA.I.G.K1h", "PA.IX.C.K2b"] } },
    { id: "turn", label: "Turn instruments · PHAK 8", title: "Turn coordinator and the ball",
      body: `<p>The <strong>turn coordinator</strong>'s gyro is canted, so it shows <strong>roll rate</strong> first and then <strong>rate of turn</strong>. It doesn't show bank angle or pitch. Lining the miniature airplane's wing up with the mark gives a <strong>standard-rate turn, 3° per second</strong> (360° in 2 minutes). The older turn-and-slip indicator shows rate of turn only. <span class="src">PHAK 8</span></p>
<p>The <strong>inclinometer</strong> is a ball in a curved, liquid-filled tube. "Step on the ball": press the rudder on the side the ball is deflected. In a <strong>slip</strong> the turn rate is too slow for the bank and the ball falls to the inside. In a <strong>skid</strong> the turn rate is too fast and the ball slides to the outside. <span class="src">PHAK 8</span></p>
<p><strong>Taxi check</strong>: the turn coordinator shows a turn in the correct direction and the ball moves opposite the turn. The tube is full, with no bubbles. <span class="src">PHAK 8</span></p>`,
      viz: { type: "turncoord" },
      kdr: { k: "Turn coordinator, turn-and-slip, inclinometer.", d: "Fly a standard-rate turn and keep the ball centered.", r: "Skidding turns at low altitude.", codes: ["PA.I.G.K1h"] } },
    { id: "aihi", label: "Attitude and heading · PHAK 8", title: "Attitude and heading indicators (AI, HI, AHRS)",
      body: `<p>The <strong>attitude indicator</strong>'s gyro spins in the horizontal plane; the horizon bar is tied to it and the airplane rotates around it. It shows pitch and bank immediately. Older units can tumble beyond their limits (some around 100–110° of bank and 60–70° of pitch). <span class="src">PHAK 8</span></p>
<p>The <strong>heading indicator</strong> spins in a vertical plane. It's easier to read than the compass, and has none of the compass's turning errors, but it <strong>drifts</strong>, from friction-caused precession and because the earth turns (up to about 15° per hour). Check it against the compass about every 15 minutes, in straight-and-level unaccelerated flight. <span class="src">PHAK 8</span></p>
<p>Glass cockpits use an <strong>AHRS</strong> (attitude and heading reference system): solid-state sensors for attitude that don't tumble, with heading from a <strong>magnetometer</strong>. Slaved heading systems such as an HSI with a flux gate generally need no resetting. <span class="src">PHAK 8</span></p>
<p><strong>Check</strong>: as the gyros spin up, listen for abnormal sounds. While taxiing, headings change in the correct direction and precession is normal. Precession may be faster at idle while vacuum is low. <span class="src">PHAK 8</span></p>`,
      viz: { type: "attind", opts: { mode: "ai" } },
      kdr: { k: "Attitude and heading indicators; AHRS.", d: "Align the HI with the compass; check gyro instruments while taxiing.", r: "Navigating on an HI that has drifted.", codes: ["PA.I.G.K1h"] } },
    { id: "compass", label: "Magnetic compass · PHAK 8", title: "Magnetic compass: variation, deviation and dip",
      body: `<p>The compass is the one direction instrument that needs no power, and 91.205 requires it. It reads correctly only in <strong>straight, level, unaccelerated</strong> flight. <span class="src">PHAK 8 · 14 CFR 91.205(b)</span></p>
<ul><li><strong>Variation</strong>: the angle between true and magnetic north. It depends on where you are (isogonic lines on the chart), not on heading.</li>
<li><strong>Deviation</strong>: error from the airplane's own magnetic fields (radios, electrical current, parts). It depends on heading, and is shown on the compass correction card.</li>
<li><strong>Dip</strong> (magnetic dip): near the poles the field points down, which causes:
<ul><li><strong>Northerly turning error</strong> (Northern Hemisphere): turning from north, the compass lags; turning toward north, roll out <em>before</em> the heading. Turning toward south, roll out <em>after</em>. Rule of thumb: lead or lag by 15° plus half your latitude.</li>
<li><strong>Acceleration error</strong> on east or west headings, "ANDS": <strong>A</strong>ccelerate, shows a turn to <strong>N</strong>orth; <strong>D</strong>ecelerate, shows <strong>S</strong>outh.</li></ul></li>
<li><strong>Oscillation</strong>: the card swings in turbulence; use the average.</li></ul><span class="src">PHAK 8</span>`,
      viz: { type: "compasserr" },
      body2: `<p><strong>Correction order</strong>: true course ± variation = magnetic course; magnetic ± deviation = compass course. West variation is added, east is subtracted ("east is least, west is best"). PHAK example: TC 180° + 10° W = MC 190°; deviation −2° gives CC 188°. <span class="src">PHAK 8</span></p>
<p><strong>Check</strong>: before flight the compass is full of fluid, swings freely, and reads a known heading (like the runway) within the deviation card. The 172S POH cautions that with the alternator side of the master switch off, compass deviations of as much as 25° may occur. <span class="src">PHAK 8 · C172S POH Sec 3</span></p>
<p><strong>Vertical card compass</strong>: some airplanes have a compass with a rotating card and a fixed airplane symbol, so it reads like a heading indicator. That removes the "backward" reading of the conventional whiskey compass, but the magnetic errors (deviation, dip, turning and acceleration errors) are the same. <span class="src">PHAK 8</span></p>`,
      kdr: { k: "Compass errors: variation, deviation, dip, turning and acceleration errors.", d: "Lead and lag turns; use the correction card.", r: "Rolling out on the wrong heading from the compass.", codes: ["PA.I.G.K1h", "PA.VI.A.K2"] } },
    { id: "oat", label: "OAT and the instrument check · PHAK 8", title: "OAT gauge and the instrument check",
      body: `<p>The <strong>outside air temperature (OAT) gauge</strong> uses a bimetallic sensor exposed to the outside air. You need OAT for density altitude, true airspeed, carburetor and structural icing awareness, and to see the actual lapse rate. <span class="src">PHAK 8</span></p>
<p><strong>Instrument check, in order</strong>: <span class="src">PHAK 8</span></p>
<ol><li><strong>Preflight</strong>: pitot cover off, pitot and static openings clear.</li><li><strong>Before taxi</strong>: altimeter set, within 75 ft of field elevation; VSI near zero; airspeed zero; compass full and swinging.</li><li><strong>Taxi</strong>: turn coordinator shows correct direction, ball goes the other way; heading indicator and compass change correctly; attitude indicator stays steady with no abnormal sounds; suction in range.</li><li><strong>Takeoff roll</strong>: airspeed comes alive and increases at an appropriate rate.</li></ol>${CFI}`,
      viz: { type: "oatcheck" },
      kdr: { k: "OAT gauge; preflight instrument checks.", d: "Run the instrument check from preflight to takeoff.", r: "Discovering a dead airspeed indicator after liftoff.", codes: ["PA.I.G.K1h", "PA.II.A.K3"] } },
    { id: "scn", label: "Scenarios · ACS", title: "Scenarios: what would you do?",
      body: `<p>Two made-up situations, each with two decisions. Pick what you would do, then read why. There's often more than one safe answer; the card shows the best one and the reasons. <span class="src">FAA-S-ACS-6C · PHAK 2</span></p>`,
      viz: { type: "scenario", opts: { set: "gl13" } },
      body2: `<p>Talk each one through out loud, then ask your CFI to run a version at your own airport, with your airplane's POH numbers.</p>`,
      kdr: { k: "Instrument failure decisions: static and pitot blockages.", d: "Identify the blockage and fly pitch and power.", r: "Trusting a failed instrument.", codes: ["PA.I.G.R1", "PA.I.G.R2"] } },
  ],
};
