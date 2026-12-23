/*
 * Vägnätet: rondeller, vägarnas banor, bågar genom rondellerna, viktiga
 * punkter längs vägarna och stoppen (sidorna) som bilen passerar.
 */
import { IS_MOBILE, isLow, MOBILE_HOME_X, Y, FORDON_CUT_Y, ROAD_W } from './config.js';
import { f2, toDeg, toRad, unitVec } from './util.js';
import { buildLut, firstS, nearestS, posAt } from './geometry.js';

/* ---------- Rondeller ---------- */

export const ROUNDABOUTS = {
  RB1: { x: 2600, y: 1400 }, // övre: Hem / Om / Kontakt
  RB2: { x: IS_MOBILE ? MOBILE_HOME_X : 2600, y: Y(4000) }, // mitten: Fordon / Tjänster
  RB3: { x: IS_MOBILE ? 1700 : 1553, y: Y(6200) }, // nedre: tillbaka Hem / Tjänster
};

/** Rondellens radie (mitt i körbanan). */
export const RING_R = 150;

/** Riktning (grader) för rondellernas anslutande vägar. */
export const ARM_ANGLE = { N: -90, S: 90, E: 0, W: 180 };

/** Vilka anslutningar varje rondell har. */
export const ROUNDABOUT_ARMS = {
  RB1: ['N', 'S', 'E'],
  RB2: ['N', 'S', 'E', 'W'],
  RB3: ['N', 'E', 'W'],
};

/** Motorvägen (ringen) är bredare än vanliga vägar. */
export const MOTORWAY_FACTOR = 1.6;

/** Radie på avrundningen där en väg vidgas in mot rondellen. */
export const FLARE_R = 90;

/** Avstånd från rondellens mitt till punkten där in-/utfartskurvan börjar. */
const ENTRY_R = RING_R + 60;

/* ---------- Vägarnas banor ---------- */

/** SVG-banor för alla vägar (desktop-koordinater; justeras för mobil nedan). */
export const PATHS = {
  ring: 'M1343,6200 L800,6200 C550,6200 450,6100 450,5850 L450,540 C450,290 550,190 800,190 L2200,190 C2480,190 2600,300 2600,540 L2600,1190',
  B: 'M2600,1610 L2600,1900 C2600,2250 2000,2250 2000,2600 C2000,2950 2600,2950 2600,3300 L2600,3790',
  K: 'M2810,1400 L4280,1400 C4400,1400 4440,1380 4440,1300 L4440,1030',
  Kv: 'M2810,1400 L4130,1400',
  F: 'M2390,4000 C2120,4000 2000,4120 2000,4400 L2000,5460 C2000,5760 1553,5640 1553,5880 L1553,5990',
  T: 'M2810,4000 L4200,4000 C4600,4000 4700,4100 4700,4400 L4700,5000 C4700,5250 4600,5300 4400,5300 L3400,5300',
  r3t: 'M1763,6200 L2250,6200 C2350,6200 2400,6110 2400,5930 L2400,4800 C2400,4560 2700,4460 3000,4350 C3180,4260 3220,4000 3440,4000',
  dw1: 'M1100,5290 L1880,5290 C1960,5290 2000,5250 2000,5150',
  dw2: 'M1880,5290 C1960,5290 2000,5330 2000,5420',
  j4r: 'M3400,5300 C3100,5300 2600,5100 2600,4800 L2600,4210',
};

if (IS_MOBILE) {
  /* Kontakt-vägen fortsätter rakt under kontoret (ingen gård) */
  PATHS.K = 'M2810,1400 L5300,1400';
  PATHS.Kv = PATHS.K;
  /* Om-svängen går inte lika långt åt vänster */
  PATHS.dw1 = PATHS.dw1.replace('M1100,5290', 'M1380,5290');
  /* Om-svängen utdragen i höjdled så att den slutar under Om-kortet */
  PATHS.B =
    'M2600,1610 L2600,1900 C2600,2200 2170,2150 2170,2450 L2170,2980 C2170,3260 2860,3200 2860,3480 L2860,3990 C2860,4250 2520,4200 2520,4450 L2520,3790';
  PATHS.F = PATHS.F.replace('M2390,4000 C2120,4000', 'M2310,4000 C2080,4000');
  /* Tjänster: kortare vågrät bit med olyckan, sedan nedåt förbi Tjänster-kortet och svänger direkt efter det */
  PATHS.T =
    'M2730,4000 L4000,4000 C4250,4000 4300,4100 4300,4300 L4300,4710 C4300,4910 4200,4960 4000,4960 L3700,4960';
  PATHS.j4r = 'M3700,4960 C3200,4960 2520,4760 2520,4460 L2520,4210';

  /* Sträck ut alla y-koordinater (B:s nya punkter under 3500 är redan i mobilkoordinater, utom slutet 3790) */
  for (const key in PATHS) {
    PATHS[key] = PATHS[key].replace(/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g, (m, x, y) => {
      const keepY = key === 'B' && +y > 3500 && +y !== 3790;
      return x + ',' + (keepY ? y : Y(+y));
    });
  }

  /* Nedre rondellen centrerad (x=1700) och mjuk väg över bron upp till Tjänster-vägen */
  PATHS.F = PATHS.F.replace(/1553,/g, '1700,');
  PATHS.ring = PATHS.ring.replace('M1343,', 'M1490,');
  const y3 = ROUNDABOUTS.RB3.y;
  const y2 = ROUNDABOUTS.RB2.y;
  PATHS.r3t = `M1910,${y3} L2200,${y3} C2330,${y3} 2400,${y3 - 90} 2400,${y3 - 240} L2400,7300 C2400,7000 2780,6950 2780,6700 L2780,5350 C2780,5050 2900,${y2} 3150,${y2} L3440,${y2}`;
}

/** Uppmätta banor (LUT) per väg. Fylls även på med bågar och parkeringsbanor under körning. */
export const routes = {};
for (const key in PATHS) routes[key] = buildLut(PATHS[key]);

/* ---------- Bågar genom rondellerna ---------- */

/** Bredd på en rondellanslutning (motorvägen bredare, RB2:s södra arm smalare). */
const ARM_WIDTH_FACTOR = {
  RB1: { N: MOTORWAY_FACTOR },
  RB2: { S: 0.64 },
  RB3: { W: MOTORWAY_FACTOR },
};
export function armWidth(rb, arm) {
  const factor = (ARM_WIDTH_FACTOR[rb] || {})[arm];
  return factor ? ROAD_W * factor : ROAD_W;
}

/**
 * Avstånd längs armen från rondellens mitt till mitten på avrundningscirkeln
 * (radie FLARE_R) för en arm med halva bredden halfW.
 */
export const flareAlong = (halfW) =>
  Math.sqrt((RING_R + ROAD_W / 2 + FLARE_R) ** 2 - (halfW + FLARE_R) ** 2);

/**
 * Vinkel (grader) från armens mittlinje till punkten där den avrundade
 * vidgningen möter rondellens ytterkant. In-/utfarterna ansluter där.
 */
export const flareAngle = {};
for (const [rb, arms] of Object.entries(ROUNDABOUT_ARMS)) {
  flareAngle[rb] = {};
  for (const arm of arms) {
    const halfW = armWidth(rb, arm) / 2;
    flareAngle[rb][arm] = toDeg(Math.atan2(halfW + FLARE_R, flareAlong(halfW)));
  }
}

/**
 * Punkterna för en in- eller utfart: O = yttre punkt på armen, J = anslutning
 * på ringen (vid vinkeln th + side·fl), u = armens riktning, t = ringens tangent i J.
 * side = -1 för infart, +1 för utfart.
 */
function armPoints(rb, arm, side) {
  const th = ARM_ANGLE[arm];
  const angle = th + side * flareAngle[rb][arm];
  const c = ROUNDABOUTS[rb];
  const [ux, uy] = unitVec(th);
  const [jx, jy] = unitVec(angle);
  return {
    O: [c.x + ux * ENTRY_R, c.y + uy * ENTRY_R],
    J: [c.x + jx * RING_R, c.y + jy * RING_R],
    u: [ux, uy],
    t: [Math.sin(toRad(angle)), -Math.cos(toRad(angle))],
  };
}

/** Infart: från armens yttre punkt, högersväng in i ringen (moturs trafik). */
function entryPath(rb, arm) {
  const { O, J, u, t } = armPoints(rb, arm, -1);
  return `M${f2(O[0])},${f2(O[1])} C${f2(O[0] - u[0] * 45)},${f2(O[1] - u[1] * 45)} ${f2(J[0] - t[0] * 45)},${f2(J[1] - t[1] * 45)} ${f2(J[0])},${f2(J[1])}`;
}

/** Utfart: från ringen ut till armens yttre punkt. */
function exitPath(rb, arm) {
  const { O, J, u, t } = armPoints(rb, arm, 1);
  return `M${f2(J[0])},${f2(J[1])} C${f2(J[0] + t[0] * 45)},${f2(J[1] + t[1] * 45)} ${f2(O[0] - u[0] * 45)},${f2(O[1] - u[1] * 45)} ${f2(O[0])},${f2(O[1])}`;
}

/**
 * Bana genom rondellen `rb` från arm `from` till arm `to` (infart + båge + utfart).
 * Skapas vid första användning och sparas i `routes`. Returnerar nyckeln.
 */
export function arcRoute(rb, from, to) {
  const key = `arc_${rb}_${from}_${to}`;
  if (!routes[key]) {
    const angleIn = ARM_ANGLE[from] - flareAngle[rb][from];
    const angleOut = ARM_ANGLE[to] + flareAngle[rb][to];
    let sweep = (((angleIn - angleOut) % 360) + 360) % 360;
    if (sweep < 1) sweep = 360; // samma arm: ett helt varv
    routes[key] = buildLut(
      `${entryPath(rb, from)} A${RING_R},${RING_R} 0 ${sweep > 180 ? 1 : 0} 0 ${exitPath(rb, to).slice(1)}`,
    );
  }
  return key;
}

/** Körsegment över hela vägen `key`: [väg, från-s, till-s]. */
export const fullSegment = (key) => [key, 0, routes[key].length];

/* ---------- Viktiga punkter (sträckor) längs vägarna ---------- */

export const MARKS = {
  akut: firstS(routes.T, (p) => p.x >= (IS_MOBILE ? 3560 : 3640)),
  mergeT: nearestS(routes.T, 3440, Y(4000)), // där vägen från nedre rondellen ansluter till Tjänster-vägen
  tjanster: IS_MOBILE
    ? firstS(routes.T, (p) => p.y >= Y(4380) + 340)
    : firstS(routes.T, (p) => p.y >= Y(4300)),
  fordon: IS_MOBILE
    ? firstS(routes.F, (p) => p.y >= Y(FORDON_CUT_Y) + 330)
    : firstS(routes.F, (p) => p.y >= Y(4350)),
  parkering: firstS(routes.F, (p) => p.y >= Y(5200)),
  kontakt: firstS(routes.K, (p) => p.x >= (IS_MOBILE && !isLow() ? 3880 : 3620)), // mobil: bilen i bild vid kortet
  kontor: firstS(routes.K, (p) => p.x >= 4130), // här zoomar kameran in på kontoret
};

/* ---------- Stopp (en skärm/sida vardera) ---------- */

/** Stopp i prioritetsordning; första stopp vars test matchar gäller. */
const STOPS = [
  {
    id: 'hem',
    routes: ['ring', 'B', 'K'],
    test: (rk, p) =>
      rk === 'ring' ? p.y > 1000 && p.x > 2400 : rk === 'K' ? p.x < 3100 : p.y < 1900,
  },
  { id: 'om', routes: ['B'], test: (rk, p) => p.y < 3050 },
  { id: 'utland', routes: ['B'], test: () => true },
  { id: 'akut', routes: ['T'], test: (rk, p) => p.y < Y(4100) && p.x < 4450 },
  { id: 'tjanster', routes: ['T'], test: () => true },
  { id: 'fordon', routes: ['F'], test: (rk, p) => p.y < Y(4950) },
  { id: 'parkering', routes: ['F'], test: () => true },
  { id: 'kontakt', routes: ['K'], test: (rk, p) => p.x < 3950 },
  { id: 'kontor', routes: ['K'], test: () => true },
];

/** Stoppet vid sträckan s på vägen routeKey (eller null). */
export function stopAt(routeKey, s) {
  if (!routes[routeKey]) return null;
  const p = posAt(routes[routeKey], s);
  for (const stop of STOPS) {
    if (stop.routes.includes(routeKey) && stop.test(routeKey, p)) return stop;
  }
  return null;
}

/** Var bilen ska stå för att visa ett stopp: [väg, sträcka]. */
export const STOP_TARGETS = {
  hem: () => ['ring', routes.ring.length],
  om: () => ['B', firstS(routes.B, (p) => p.y >= 2450)],
  utland: () => ['B', firstS(routes.B, (p) => p.y >= (IS_MOBILE ? 3800 : 3420))],
  akut: () => ['T', MARKS.akut],
  tjanster: () => ['T', MARKS.tjanster],
  fordon: () => ['F', MARKS.fordon],
  parkering: () => ['F', MARKS.parkering],
  kontakt: () => ['K', MARKS.kontakt],
};
