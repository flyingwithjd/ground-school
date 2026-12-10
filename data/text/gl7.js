// GL7 lesson text
export default {
  sections: [
    { id: "press", label: "Pressure and wind · PHAK 12", title: "Air flows from high to low, then curves",
      body: `<p>Uneven heating makes pressure differences, and air flows from high pressure toward low. The Earth's rotation bends that flow to the right in the Northern Hemisphere (the [[Coriolis force]]). The result: air circulates <strong>clockwise around a high</strong> and <strong>counterclockwise around a low</strong>. <span class="src">PHAK 12</span></p>
<p>Highs are dry, descending air, so good weather is typical. Air flowing into a low rises, bringing clouds and precipitation. Within about 2,000 ft of the ground, friction slows the wind and changes its direction, so surface wind differs from the wind a few thousand feet up. <span class="src">PHAK 12</span></p>`,
      kdr: { k: "Coriolis, circulation around highs and lows, friction.", d: "Use the circulation to predict a tailwind: west-to-east, fly north of a high or south of a low.", r: "Assuming the surface wind is the wind at altitude.", codes: ["PA.I.C.K3b"] } },
    { id: "stab", label: "Lapse rates and stability · PHAK 12", title: "Lapse rates and atmospheric stability",
      body: `<p>Rising air expands and cools. The average [[lapse rate]] is about 2 °C (3.5 °F) per 1,000 ft. Unsaturated air that is lifted cools at the dry adiabatic rate, 3 °C (5.4 °F) per 1,000 ft; saturated air cools more slowly, 1.1–2.8 °C. <span class="src">PHAK 12</span></p>
<p><strong>Stable</strong> air resists vertical motion: smooth air, stratus, haze and poor visibility. <strong>Unstable</strong> air keeps rising: cumulus, showers, turbulence and good visibility. Warm, moist air is the least stable; cool, dry air the most. <span class="src">PHAK 12</span></p>`,
      viz: { type: "parcel" },
      body2: `<p>Try it: with the air cooling 2 °C per 1,000 ft, a dry parcel sinks back but a saturated one keeps rising. That's why moist air that gets lifted to its cloud base can suddenly tower into cumulus. An [[inversion]] (temperature rising with height) is very stable and traps haze, smoke and fog under it. <span class="src">PHAK 12</span></p>`,
      kdr: { k: "Standard and adiabatic lapse rates; stability; inversions.", d: "Read stability from the sky: cumulus and bumps, or stratus and haze.", r: "Low visibility under an inversion on a calm morning.", codes: ["PA.I.C.K3a", "PA.I.C.K3c"] } },
    { id: "moist", label: "Dew point and cloud base · PHAK 12", title: "Dew point and cloud base",
      body: `<p>The [[dew point]] is the temperature at which air is saturated. As lifted air rises, its temperature drops about 5.4 °F per 1,000 ft and its dew point about 1 °F, so they converge at about 4.4 °F per 1,000 ft. Slide them together and watch the cloud form. <span class="src">PHAK 12</span></p>`,
      viz: { type: "cloudbase" },
      body2: `<p>Each 20 °F of warming doubles the moisture the air can hold. A small temperature/dew point spread on a cooling evening is your warning for fog. <span class="src">PHAK 12</span></p>`,
      kdr: { k: "Dew point, relative humidity, spread, convergence rate.", d: "Estimate a cloud base: spread (°F) ÷ 4.4 × 1,000.", r: "Treating an estimate as a reported ceiling.", codes: ["PA.I.C.K3d"] } },
    { id: "fog", label: "Fog and frost · PHAK 12", title: "Fog and frost",
      body: `<ul><li><strong>Radiation fog</strong>: clear, calm nights in low areas. It burns off with the sun; wind speeds that up.</li><li><strong>Advection fog</strong>: warm, moist air moving over a colder surface. It needs wind (lifts to stratus above about 15 kt) and can last for days. Common on coasts.</li><li><strong>Upslope fog</strong>: moist, stable air pushed up rising terrain by wind.</li><li><strong>Steam fog</strong>: cold, dry air over warm water, with low-level turbulence and icing.</li><li><strong>Ice fog</strong>: very cold air, usually −25 °F or colder.</li></ul>`,
      viz: { type: "fogtypes" },
      body2: `<p>On clear, calm nights, dew forms; below freezing it becomes [[frost]]. Frost disrupts airflow, cuts lift and raises drag. Remove all of it before flight. <span class="src">PHAK 12</span></p>`,
      kdr: { k: "Fog types and what forms and clears them; frost.", d: "Predict fog from a narrowing spread and calm, clear skies.", r: "Departing at dawn into fog that has not yet burned off; frost on the wings.", codes: ["PA.I.C.K3j", "PA.I.C.K3k"] } },
    { id: "cloud", label: "Clouds and ceilings · PHAK 12", title: "Cloud types and ceilings",
      body: `<p>Low clouds (stratus, stratocumulus, nimbostratus) sit near the surface. Middle clouds form around 6,500–20,000 ft AGL (altostratus, altocumulus) and may hold icing. High clouds, above 20,000 ft, are ice crystals (cirrus, cirrostratus, cirrocumulus). Towering cumulus and cumulonimbus grow through all of them. <span class="src">PHAK 12</span></p>
<p>A [[ceiling]] is the lowest layer reported broken (5/8–7/8) or overcast (8/8), or the vertical visibility into an obscuration. Ice pellets mean an inversion with freezing rain above; [[virga]] is rain that evaporates before reaching the ground. <span class="src">PHAK 12</span></p>`,
      kdr: { k: "Cloud families, ceiling definition, precipitation types.", d: "Name the cloud you see and what it implies.", r: "Embedded thunderstorms hidden in other cloud.", codes: ["PA.I.C.K3f", "PA.I.C.K3d"] } },
    { id: "front", label: "Air masses and fronts · PHAK 12", title: "Fronts: where two air masses meet",
      body: `<p>An air mass takes on the temperature and moisture of its source region (polar or tropical, continental or maritime). A [[front]] is the boundary between two, named by whether the advancing air is warmer or colder: warm, cold, stationary or occluded. A front always means a change in weather and a wind shift. Pick a front and walk through it. <span class="src">PHAK 12</span></p>`,
      body2: `<ul><li><strong>Warm front</strong>: warm air slides up over cooler air. Expect widespread stratiform clouds, steady precipitation and poor visibility, often hundreds of miles ahead of the surface front.</li>
<li><strong>Cold front</strong>: denser cold air wedges under warm air. A fast-moving one brings cumuliform clouds, showers, gusty winds and possible thunderstorms, then clearing and good visibility behind it.</li>
<li><strong>Stationary front</strong>: neither air mass is replacing the other, so its weather can sit over an area for days.</li>
<li><strong>Occluded front</strong>: a fast cold front catches up with a warm front. Its weather can combine both, including embedded thunderstorms.</li></ul><span class="src">PHAK 12</span>`,
      viz: { type: "front" },
      kdr: { k: "Air mass classification; the four front types and their weather.", d: "Predict what a forecast frontal passage means for your flight.", r: "Trying to fly through or under a squall line along a cold front.", codes: ["PA.I.C.K3e"] } },
    { id: "ts", label: "Thunderstorms and icing · PHAK 12", title: "Thunderstorms and icing",
      body: `<p>A thunderstorm needs three things: <strong>moisture</strong>, an <strong>unstable lapse rate</strong> and <strong>lift</strong>. It grows through three stages. <strong>Cumulus</strong>: updrafts build the cloud. <strong>Mature</strong>, about 15 minutes later: rain or hail falls, downdrafts start, and it is most violent. <strong>Dissipating</strong>: downdrafts take over and the top spreads into an anvil. <span class="src">PHAK 12 (Fig 12-28)</span></p>`,
      viz: { type: "tslife" },
      body2: `<p>Every thunderstorm is a hazard, and you can't see which hazards one holds: turbulence with drafts that can exceed 3,000 fpm, hail, lightning, icing, wind shear, tornadoes, low ceilings and altimeter errors. Circle severe storms by at least 20 NM. A [[squall line]] is the single most intense weather hazard to aircraft. <span class="src">PHAK 12</span></p>
<p>Expect structural icing whenever the temperature is near 0 °C and visible moisture is present. Clear ice can build very fast between 0 and −15 °C. Flight into known icing conditions is prohibited in the C172S. <span class="src">PHAK 12; POH 2</span></p>`,
      kdr: { k: "Thunderstorm ingredients, life cycle and hazards; icing conditions.", d: "Plan around storms with a 20 NM margin, or wait.", r: "Thinking a gap or a dark area under a storm is safe to fly through.", codes: ["PA.I.C.K3h", "PA.I.C.K3i", "PA.I.C.R1c"] } },
    { id: "scn", label: "Scenarios · ACS", title: "Scenarios: what would you do?",
      body: `<p>Two made-up situations, each with two decisions. Pick what you would do, then read why. There's often more than one safe answer; the card shows the best one and the reasons. <span class="src">FAA-S-ACS-6C · PHAK 2</span></p>`,
      viz: { type: "scenario", opts: { set: "gl7" } },
      body2: `<p>Talk each one through out loud, then ask your CFI to run a version at your own airport, with your airplane's POH numbers.</p>`,
      kdr: { k: "Weather theory decisions: cold fronts and mountain wave.", d: "Predict the weather a front or ridge will bring.", r: "Fronts and terrain-driven turbulence.", codes: ["PA.I.C.R1", "PA.I.D.R3"] } },
  ],
};
