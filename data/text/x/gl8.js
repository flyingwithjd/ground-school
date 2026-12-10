// GL8 supplement text: weather sources, observations (radar, satellite, upper air), analysis and prog charts, flight categories, ATC radar weather and datalink limits.
export default {
  sections: [
    { id: "sources", at: "^", label: "Where to get weather · AIM 7-1 · AWH", title: "Your weather sources",
      body: `<p><strong>Flight Service</strong> is the FAA's weather briefing program. Get briefings online at <strong>1800wxbrief.com</strong> or call <strong>1-800-WX-BRIEF</strong> (Alaska: 1-833-AK-BRIEF). <span class="src">AIM 7-1-2</span></p>
<p>The National Weather Service's <strong>Aviation Weather Center</strong> (aviationweather.gov) publishes the reports, forecasts, advisories and the <strong>Graphical Forecasts for Aviation (GFA)</strong> tool. Commercial EFB apps repackage the same data, usually for a subscription fee. <span class="src">FAA-H-8083-28B (AWH) 3</span></p>
<p class="note">Older texts mention the Telephone Information Briefing Service (TIBS) and En Route Flight Advisory Service ("Flight Watch," 122.0). In 2015 the FAA folded Flight Watch into regular Flight Service and ended 122.0; TIBS has largely been discontinued. In flight today, call Flight Service on its published frequency or 122.2, or use FIS-B. <span class="src">FAA Notice JO 7210.887</span></p>`,
      kdr: { k: "Name the official weather sources and how to reach Flight Service.", d: "Get and document a briefing from an approved source before every flight.", r: "Relying on an unofficial app or an old printout.", codes: ["PA.I.C.K1", "PA.I.C.S1"] } },
    { id: "catgame", at: "taf", label: "Flight category drill · AIM 7-1 · AWH", title: "VFR, MVFR, IFR or LIFR?",
      body: `<p>Briefings, apps and the Ceiling and Visibility Analysis all color airports by <strong>flight category</strong>. You should be able to name it straight from a report: find the <strong>ceiling</strong> (the lowest broken, overcast or obscured layer) and the <strong>visibility</strong>, rate each one, and take the worse of the two. <span class="src">AIM 7-1 · AWH</span></p>`,
      viz: { type: "wxgame" },
      body2: `<p>In a TAF, the category at a given time comes from the group in effect then: the most recent FM group before that time. Categories are a quick picture, not the legal VFR minimums: those depend on the airspace class and your altitude (14 CFR 91.155). An MVFR report is a reason to look closer, not a go. <span class="src">AIM 7-1 · 14 CFR 91.155</span></p>`,
      kdr: { k: "Flight categories and how ceiling and visibility set them.", d: "Name the category of each METAR and TAF period on your route.", r: "Counting a FEW or SCT layer as a ceiling, or ignoring low visibility under a high ceiling.", codes: ["PA.I.C.K2a", "PA.I.C.K2b"] } },
    { id: "fbcalc", at: "fb", label: "Winds aloft to groundspeed · PHAK 13 · AWH", title: "Choosing an altitude with winds aloft",
      body: `<p>Once you can decode the [[winds aloft]] forecast, use it. For each level, compare the wind with your <strong>true course</strong>: a wind from ahead costs groundspeed, one from behind adds it, and a crosswind mostly costs a little heading. <span class="src">PHAK 13</span></p>`,
      viz: { type: "fbcalc" },
      body2: `<p>The best wind is only part of the choice. A climb to 12,000 ft takes time and fuel, and you need the cloud clearances, terrain, the hemispheric VFR cruising altitudes and the freezing level to work too. Temperature also tells you something: compare it with the standard (15 °C at sea level, about 2 °C cooler per 1,000 ft) to see how warm the air is, which affects true airspeed and performance. <span class="src">PHAK 13 · 14 CFR 91.159</span></p>`,
      kdr: { k: "Turn the FB forecast into headwind, tailwind and groundspeed for a course.", d: "Choose a cruise altitude using wind, climb cost, clouds and the freezing level.", r: "Climbing for a tailwind that saves less time than the climb costs.", codes: ["PA.I.C.K2e", "PA.I.D.K3c"] } },
    { id: "obs", at: "pirep", label: "Radar, satellite, balloons · AWH 24", title: "Radar, satellite and balloon observations",
      body: `<p><strong>Weather radar (WSR-88D, "NEXRAD")</strong> detects precipitation, not clouds. The network has about 160 radars. One complete scan takes 4–11 minutes, and the product time is the <em>end</em> of the scan. <span class="src">AWH 24.6</span></p>
<p><strong>Satellite imagery</strong> shows clouds where radar can't: <span class="src">AWH 24.7</span></p>
<ul><li><strong>Visible</strong>: reflected sunlight, like a black-and-white photo. Daylight only.</li>
<li><strong>Infrared</strong>: temperature of cloud tops (or the ground). Colder tops are higher clouds. Works day and night.</li>
<li><strong>Water vapor</strong>: moisture in the middle and upper atmosphere, day and night.</li></ul>
<p><strong>Upper-air observations</strong>: weather balloons carrying radiosondes are launched twice daily, around 1100 and 2300 UTC, and measure pressure, temperature, moisture and wind aloft. Those soundings feed the computer models behind forecasts. <span class="src">AWH 24.8</span></p>
<p><strong>Flight categories</strong>, used on many charts: <span class="src">AIM 7-1</span></p>
<ul><li><strong>VFR</strong>: ceiling above 3,000 ft and visibility above 5 SM.</li>
<li><strong>MVFR</strong>: ceiling 1,000–3,000 ft and/or visibility 3–5 SM.</li>
<li><strong>IFR</strong>: ceiling 500 to below 1,000 ft and/or visibility 1 to below 3 SM.</li>
<li><strong>LIFR</strong>: ceiling below 500 ft and/or visibility below 1 SM.</li></ul>`,
      kdr: { k: "Explain what radar, satellite and radiosonde observations show, and the flight categories.", d: "Use IR satellite at night and radar for precipitation; treat MVFR as a caution for a new pilot.", r: "Reading a clear radar picture as clear skies.", codes: ["PA.I.C.K2", "PA.I.C.K2a", "PA.I.C.R2b"] } },
    { id: "charts", at: "obs", label: "Charts · AWH 25, 27 · ACS", title: "Weather charts: surface analysis and more",
      body: `<p>The <strong>surface analysis chart</strong> is the classic weather map: isobars (every 4 mb), highs and lows, ridges, troughs, and fronts. Pressure is reduced to sea level; everything else is plotted as observed at the station. It's issued for North America eight times a day, every 3 hours from 00 UTC. <span class="src">AWH 25.2</span></p>`,
      viz: { type: "wxchart" },
      body2: `
<p>The ACS also lists the <strong>Ceiling and Visibility Analysis (CVA)</strong>: a map of current ceiling, visibility and flight category, estimated between reporting stations. Treat it as an overview; confirm with the METARs. <span class="src">FAA-S-ACS-6C PA.I.C.K2b</span></p>
<p><strong>Short-range surface prog charts</strong> are forecasts: snapshots of expected fronts, pressure systems and precipitation at set valid times over several days. Light shading means a <em>chance</em> (25 to under 55%) and dark shading means <em>likely</em> (55% or more). <span class="src">AWH 27.9</span></p>
<p>For a VFR flight, also look at the <strong>GFA</strong> (clouds, weather, ceilings and visibility, AIRMETs) and the <strong>convective outlook</strong> before you commit. <span class="src">AWH 3 · FAA-S-ACS-6C PA.I.C.K2</span></p>`,
      kdr: { k: "Read the surface analysis, CVA and prog charts.", d: "Use charts to see the pattern before reading point reports and forecasts.", r: "Treating an interpolated map as an observation.", codes: ["PA.I.C.K2b", "PA.I.C.K2d", "PA.I.C.K2f", "PA.I.C.S3"] } },
    { id: "gfa", at: "charts", label: "GFA · AWH 27, 28 · ACS", title: "The GFA: your route on one map",
      body: `<p>The <strong>Graphical Forecasts for Aviation (GFA)</strong> on aviationweather.gov puts observations, forecasts and warnings for the past and next 18 hours on one zoomable map. A time slider sets the hour, and tabs pick the layer: <span class="src">aviationweather.gov GFA · AWH 28</span></p>
<ul><li><strong>Ceiling and visibility</strong>: the flight category in color, with AIRMET Sierra for IFR.</li>
<li><strong>Clouds</strong>: coverage, bases and tops in hundreds of feet MSL, with AIRMET Sierra for mountain obscuration.</li>
<li><strong>Precipitation, thunderstorms, surface wind, icing and turbulence</strong>, with the SIGMETs, AIRMETs and CWAs that apply.</li></ul>`,
      viz: { type: "gfa" },
      body2: `<p>Two snapshot products come from the same data: the <strong>Aviation Surface Forecast</strong> (visibility, weather and winds) and the <strong>Aviation Clouds Forecast</strong> (coverage, bases, layers and tops). Both are updated every 3 hours and show 3, 6, 9, 12, 15 and 18 hours ahead. <span class="src">AWH 27.4</span></p>
<p>The colored grids come from computer models. Use them to see where and when the weather will be, then read the TAFs and METARs for the airports you'll actually use. <span class="src">aviationweather.gov GFA</span></p>`,
      kdr: { k: "What each GFA layer shows and how the time slider works.", d: "Check your route on the GFA for the whole time you'll be flying, then confirm with TAFs and METARs.", r: "Checking only the current hour, or trusting a model grid over a TAF.", codes: ["PA.I.C.K2", "PA.I.C.K2b", "PA.I.C.S1"] } },
    { id: "outlook", at: "gfa", label: "Convective outlook · AWH 27 · SPC", title: "Convective outlooks: where storms are likely",
      body: `<p>The <strong>convective outlook</strong> from the National Weather Service's Storm Prediction Center (SPC) shows where thunderstorms are expected and how likely they are to be severe, for today (Day 1), tomorrow (Day 2) and the day after (Day 3). Use it early, to plan around storms before you look at the details. <span class="src">AWH 27 · spc.noaa.gov</span></p>`,
      viz: { type: "convoutlook" },
      body2: `<p>The categories run from <strong>TSTM</strong> (general thunderstorms) through 1 Marginal, 2 Slight, 3 Enhanced, 4 Moderate and 5 High. They rate <em>severe</em> weather: hail 1 inch or larger, wind gusts of 50 kt or more, or a tornado. A plain "general thunderstorm" area is still dangerous for a light airplane. <span class="src">AWH 27 · spc.noaa.gov</span></p>
<p>Stay at least 20 miles from a severe thunderstorm, never fly under one, and don't try to pick a path between storms with datalink weather. <span class="src">AIM 7-1</span></p>`,
      kdr: { k: "Read the convective outlook categories and what they mean.", d: "Use the outlook to plan a route and time that stays well away from storms.", r: "Reading a TSTM area as safe because it isn't marked severe.", codes: ["PA.I.C.K2", "PA.I.C.K3h", "PA.I.C.R2"] } },
    { id: "atcwx", at: "charts", label: "ATC and datalink weather · AIM 7-1", title: "Weather on ATC's scope and in your cockpit",
      body: `<p>ATC radar can't see clouds, only precipitation, and can't tell rain from hail or virga, so controllers call it all "precipitation." Where they can measure it, they describe intensity as: <span class="src">AIM 7-1</span></p>
<ul><li><strong>LIGHT</strong>: under 26 dBZ</li><li><strong>MODERATE</strong>: 26–40 dBZ</li><li><strong>HEAVY</strong>: over 40–50 dBZ</li><li><strong>EXTREME</strong>: over 50 dBZ</li></ul>
<p>If they can't measure it, they say "intensity unknown." Center's display can be up to 6 minutes old. <span class="src">AIM 7-1</span></p>
<p><strong>Datalink weather</strong> (FIS-B on 978 MHz UAT, or a satellite subscription) shows where the weather <em>was</em>. NEXRAD mosaic images may be <strong>15 to 20 minutes older</strong> than the time on the display. Use it <strong>strategically</strong>, to choose a route that avoids storms entirely, never <strong>tactically</strong> to pick through a gap. FIS-B NOTAMs only go back 30 days (except TFRs). <span class="src">AIM 7-1</span></p>
<p>Stay at least 20 miles from any severe thunderstorm or one that gives an intense radar echo. <span class="src">AIM 7-1</span></p>`,
      kdr: { k: "Explain ATC precipitation intensity terms and the limits of datalink weather.", d: "Use datalink weather to plan a wide avoidance route and ask ATC for help.", r: "Threading cells on a 15–20 minute old image.", codes: ["PA.I.C.K4", "PA.I.C.R2a", "PA.I.C.R2c"] } },
  ],
};
