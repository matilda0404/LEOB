/*
 * Ritning av vägnätet som SVG: vägkroppar i lager (räcken, vägren, asfalt,
 * kantlinjer, mittlinjer), rondeller med anslutningar och motorvägens mittremsa.
 */
import { ROAD_W } from './config.js';
import { COLOR } from './colors.js';
import { f2, smoothstep, toRad, unitVec } from './util.js';
import { curveSpans, pathPoints, polyline } from './geometry.js';
import {
  routes,
  ROUNDABOUTS,
  RING_R,
  ARM_ANGLE,
  ROUNDABOUT_ARMS,
  flareAngle,
  armWidth,
  MOTORWAY_FACTOR,
  FLARE_R,
  flareAlong,
} from './routes.js';

/** Vägtyp per väg – styr bredd, räcken och linjer. */
export const ROAD_TYPE = {
  ring: 'motorway',
  B: 'country',
  Kv: 'two',
  F: 'two',
  T: 'country',
  r3t: 'two',
  j4r: 'single',
  dw1: 'single',
  dw2: 'single',
};

/** Vägarna i ritordning. */
const ROAD_KEYS = ['ring', 'B', 'Kv', 'F', 'T', 'r3t', 'j4r', 'dw1', 'dw2'];

/** Sträcka (px) där j4r smalnar av från normal väg till smal väg. */
const TAPER = 240;

/**
 * Ritlager för både vägar och rondeller: färg, linjebredd (rondell), streckning
 * och vad lagret är. Index används också av roadLayer().
 */
export const ROAD_LAYERS = [
  { color: '#a7b0b5', width: ROAD_W + 34, dash: '', rail: true }, // 0 räcken
  { color: '#27302b', width: ROAD_W + 28, dash: '', shoulder: true }, // 1 vägren
  { color: '#c9d0d3', width: ROAD_W + 38, dash: '4 38', posts: true }, // 2 räckesstolpar (bara rondeller)
  { color: COLOR.asphalt, width: ROAD_W + 8, dash: '' }, // 3 asfaltkant
  { color: '#7a7e80', width: ROAD_W, dash: '' }, // 4 kantlinje (nedtonad)
  { color: COLOR.asphalt, width: ROAD_W - 8, dash: '' }, // 5 asfalt
  { color: '#ecece5', width: 4, dash: '28 26', centerLine: true }, // 6 mittlinje (bara vägar)
];

/** Asfaltytor får klassen "asphalt" (skyltarna letar vägkanten bland dem). */
const asphaltClass = (color) => (color === COLOR.asphalt ? ' class="asphalt"' : '');

/** Hur mycket rondellanslutningarna breddas i respektive lager. */
const ARM_EXTRA_BY_LAYER = { 1: 14, 3: 4, 4: 0, 5: -4 };

/** Räcken per vägtyp: färg, högdager, stolpfärg/-bredd/-längd, stolpavstånd, räckesbredd. */
const RAIL = {
  two: { c: '#b9c1c5', hi: '#f1f4f5', post: '#7d878c', pw: 4, len: 13, gap: 38, w: 5 },
  motorway: { c: '#b9c1c5', hi: null, post: '#2b6fd6', pw: 4, len: 11, gap: 80, w: 4 },
  country: { c: '#d4dadd', hi: null, post: '#e6e6df', pw: 3.5, len: 10, gap: 60, w: 3.2 },
  single: { c: '#8a6a3a', hi: null, post: '#6b5030', pw: 5, len: 9, gap: 46, w: 4 },
};

/* ---------- Vägens geometri ---------- */

/**
 * Mittpunkter längs en väg (varannan LUT-punkt) med normal (nx, ny) och
 * halv bredd (hw). Motorvägens mitt förskjuts så att körfältet tonas in/ut
 * mjukt mot rondellernas bredd i båda ändar.
 */
function roadGeometry(key) {
  const rt = routes[key];
  const L = rt.length;
  const n = rt.segments;
  const P = rt.pts;
  const type = ROAD_TYPE[key];
  const baseHalf =
    type === 'motorway'
      ? (ROAD_W * MOTORWAY_FACTOR) / 2
      : type === 'single'
        ? ROAD_W * 0.32
        : ROAD_W / 2;
  const out = [];
  for (let i = 0; i <= n; i += 2) {
    const s = (i / n) * L;
    // 0 i ändarna → 1 efter 600 px (snabbare ut mot slutet)
    const laneQ = Math.min(1, Math.min(Math.max(s - 34, 0), Math.max(L - 700 - s, 0) / 1.2) / 600);
    const widenQ = Math.min(1, s / TAPER);
    const a = Math.max(0, i - 2);
    const b = Math.min(n, i + 2);
    const tx = P[b * 2] - P[a * 2];
    const ty = P[b * 2 + 1] - P[a * 2 + 1];
    const l = Math.hypot(tx, ty) || 1;
    const nx = -ty / l;
    const ny = tx / l;
    const shift = type === 'motorway' ? ((ROAD_W * MOTORWAY_FACTOR) / 4) * smoothstep(laneQ) : 0;
    out.push({
      x: P[i * 2] - nx * shift,
      y: P[i * 2 + 1] - ny * shift,
      nx,
      ny,
      s,
      hw: key === 'j4r' ? ROAD_W / 2 + (baseHalf - ROAD_W / 2) * smoothstep(widenQ) : baseHalf,
    });
  }
  // udda antal segment: sista punkten kommer inte med i varannan-loopen
  const last = out[out.length - 1];
  if (n % 2) {
    const i = n;
    const a = i - 2;
    const tx = P[i * 2] - P[a * 2];
    const ty = P[i * 2 + 1] - P[a * 2 + 1];
    const l = Math.hypot(tx, ty) || 1;
    out.push({ x: P[i * 2], y: P[i * 2 + 1], nx: -ty / l, ny: tx / l, s: L, hw: last.hw });
  }
  // förläng 12 px i båda ändar så att vägen går in under rondellen
  const first = out[0];
  const end = out[out.length - 1];
  out.unshift({ ...first, x: first.x - first.ny * 12, y: first.y + first.nx * 12, s: 0 });
  out.push({ ...end, x: end.x + end.ny * 12, y: end.y - end.nx * 12, s: L });
  return out;
}

const geometryCache = {};

/** Vägens geometri, beräknad en gång per ritning. */
export function cachedGeometry(key) {
  return geometryCache[key] || (geometryCache[key] = roadGeometry(key));
}

export function clearGeometryCache() {
  for (const key in geometryCache) delete geometryCache[key];
}

/* ---------- SVG-byggstenar ---------- */

/** Punkt förskjuten `offset` px längs normalen. */
const offsetXY = (q, offset) => [q.x + q.nx * offset, q.y + q.ny * offset];
const offsetPoint = (q, offset) => offsetXY(q, offset).map(f2).join(',');

/** Vägens ena kant och tillbaka längs den andra, som en sluten bana. */
const roadOutline = (g, first) =>
  polyline(g.map((q) => offsetXY(q, first(q)))) +
  'L' +
  polyline([...g].reverse().map((q) => offsetXY(q, -first(q)))).slice(1) +
  'Z';

/*
 * Vägarna ritas i bitar på CHUNK punkter (~800 px). Webbläsaren målar kartan ruta för ruta
 * och hoppar över former utanför rutan – en hel väg i ett stycke måste däremot räknas
 * igenom varje gång (mätt i WebKit/Safari: vägarna var den största delen av rittiden).
 */
const CHUNK = 100;

/** Delar en lista i bitar. Bitarna delar ändpunkt, plus `overlap` punkter till. */
function chunks(list, overlap = 0) {
  const out = [];
  for (let i = 0; i < list.length - 1; i += CHUNK) out.push(list.slice(i, i + CHUNK + 1 + overlap));
  return out;
}

/** Linje genom punkterna [x, y], i bitar; streckningen fortsätter i samma takt mellan dem. */
function chunkedLine(points, attrs, dash = '') {
  let length = 0;
  return chunks(points)
    .map((part) => {
      const offset = dash ? ` stroke-dasharray="${dash}" stroke-dashoffset="${f2(length)}"` : '';
      for (let i = 1; i < part.length; i++)
        length += Math.hypot(part[i][0] - part[i - 1][0], part[i][1] - part[i - 1][1]);
      return `<path d="${polyline(part)}" fill="none"${offset} ${attrs}/>`;
    })
    .join('');
}

/** Fylld vägkropp: halv bredd + extra på båda sidor (bitarna överlappar, så inga skarvar syns). */
function roadPolygon(g, extra, color) {
  return chunks(g, 1)
    .map(
      (part) =>
        `<path${asphaltClass(color)} d="${roadOutline(part, (q) => q.hw + extra)}" fill="${color}"/>`,
    )
    .join('');
}

/**
 * Linje parallell med vägen. `offset` är ett tal eller en funktion av punkten.
 * Valfritt: dash, from/to (index) och extra attribut.
 */
function offsetLine(
  g,
  offset,
  color,
  width,
  { dash = '', from = 0, to = g.length - 1, attrs = '' } = {},
) {
  const points = g
    .slice(from, to + 1)
    .map((q) => offsetXY(q, typeof offset === 'function' ? offset(q) : offset));
  return chunkedLine(
    points,
    `stroke="${color}" stroke-width="${width}" stroke-linejoin="round"${attrs}`,
    dash,
  );
}

/** Räckesstolpar på båda sidor, var `gap` px mellan sträckorna from–to. */
function railPosts(g, extra, len, gap, color, width, from, to) {
  const posts = [];
  let next = from;
  for (const q of g) {
    if (q.s < from || q.s > to) continue;
    if (q.s >= next) {
      for (const side of [-1, 1])
        posts.push(
          'M' +
            offsetPoint(q, side * (q.hw + extra)) +
            'L' +
            offsetPoint(q, side * (q.hw + extra + len)),
        );
      next = q.s + gap;
    }
  }
  return postPaths(posts, `stroke="${color}" stroke-width="${width}"`);
}

/** Stolparna ("M…L…") i grupper om 24, så att de utanför bild kan hoppas över. */
function postPaths(posts, attrs) {
  let out = '';
  for (let i = 0; i < posts.length; i += 24)
    out += `<path d="${posts.slice(i, i + 24).join('')}" ${attrs} fill="none"/>`;
  return out;
}

/** Stolpar i motorvägens mittremsa (var 80:e px). */
function medianPosts(g, from, to) {
  const posts = [];
  let next = g[from].s;
  for (let i = from; i <= to; i++) {
    const q = g[i];
    if (q.s >= next) {
      posts.push('M' + offsetPoint(q, -6) + 'L' + offsetPoint(q, 6));
      next = q.s + 80;
    }
  }
  return postPaths(posts, 'stroke="#2b6fd6" stroke-width="4"');
}

/** Enkel streckad/heldragen linje längs en bana. */
export function strokePath(d, color, width, dash, round = true) {
  return `<path${asphaltClass(color)} d="${d}" fill="none" stroke="${color}" stroke-width="${width}"${dash ? ` stroke-dasharray="${dash}"` : ''}${round ? ' stroke-linejoin="round"' : ''}/>`;
}

/**
 * Del av vägen där mittlinjen ritas: den slutar där vägen går in på en
 * annan väg, så att den inte ritas över den vägen.
 */
function centerLineSpan(key) {
  const rt = routes[key];
  let s0 = 0;
  let s1 = rt.length;
  const insideOtherRoad = (x, y) => {
    for (const other in ROAD_TYPE) {
      if (other === key || !routes[other]) continue;
      for (const q of cachedGeometry(other)) {
        if (Math.hypot(q.x - x, q.y - y) < q.hw + 6) return true;
      }
    }
    return false;
  };
  for (let i = rt.segments; i >= 0; i -= 2) {
    if (!insideOtherRoad(rt.pts[i * 2], rt.pts[i * 2 + 1])) {
      s1 = (i / rt.segments) * rt.length;
      break;
    }
  }
  for (let i = 0; i <= rt.segments; i += 2) {
    if (!insideOtherRoad(rt.pts[i * 2], rt.pts[i * 2 + 1])) {
      s0 = (i / rt.segments) * rt.length;
      break;
    }
  }
  return [s0, s1];
}

const LINE = 'stroke="#ecece5" stroke-width="4"';

/** Mittlinjer: streckad, heldragen i kurvor; landsväg får även streckade kantlinjer. */
function centerLines(key, g, type) {
  if (type !== 'two' && type !== 'country') return '';
  const lut = routes[key];
  const dash = type === 'two' ? '28 26' : '50 36';
  const cut = centerLineSpan(key);
  const solidSpans = (key === 'B' ? [[150, routes.B.length - 150]] : curveSpans(lut))
    .map(([s0, s1]) => [Math.max(s0, cut[0]), Math.min(s1, cut[1])])
    .filter(([s0, s1]) => s1 > s0);
  let out = chunkedLine(pathPoints(lut, cut[0], cut[1]), LINE, dash);
  for (const [s0, s1] of solidSpans) {
    const points = pathPoints(lut, s0, s1);
    // täck streckningen med asfalt och rita en heldragen linje ovanpå
    out +=
      chunkedLine(points, `stroke="${COLOR.asphalt}" stroke-width="8"`) + chunkedLine(points, LINE);
  }
  if (type === 'country') {
    out += [-1, 1]
      .map((side) =>
        offsetLine(g, (q) => side * (q.hw - 3), '#e6e6df', 2, {
          dash: '44 24',
          attrs: ' opacity=".3"', // nedtonade cykelfältslinjer
        }),
      )
      .join('');
  }
  return out;
}

/** SVG för ett lager (index i ROAD_LAYERS) av en väg. */
function roadLayer(key, layer) {
  const g = cachedGeometry(key);
  const type = ROAD_TYPE[key];
  const L = routes[key].length;
  const from = 90; // räcken börjar/slutar 90 px från ändarna
  const to = L - 90;
  const last = g.length - 1;
  switch (layer) {
    case 0: {
      const rail = RAIL[type];
      let out = '';
      for (const side of [-1, 1]) {
        const offset = (q) => side * (q.hw + 16);
        const i0 = g.findIndex((q) => q.s >= from);
        const i1 =
          last -
          g
            .slice()
            .reverse()
            .findIndex((q) => q.s <= to);
        out += offsetLine(g, (q) => side * (q.hw + 19), '#000', rail.w + 5, {
          from: i0,
          to: i1,
          attrs: ' opacity=".35"',
        }); // skugga
        out += offsetLine(g, offset, rail.c, rail.w, { from: i0, to: i1 });
        if (rail.hi)
          out += offsetLine(g, (q) => offset(q) + side * 0.6, rail.hi, 1.4, { from: i0, to: i1 });
      }
      return out + railPosts(g, 13, rail.len, rail.gap, rail.post, rail.pw, from, to);
    }
    case 1:
      return roadPolygon(g, type === 'single' ? 13 : 14, type === 'single' ? '#3d3a2e' : '#27302b');
    case 3:
      return roadPolygon(
        g,
        type === 'single' ? 6 : 4,
        type === 'single' ? '#5a5648' : COLOR.asphalt,
      );
    case 4:
      return type === 'two' || type === 'motorway' ? roadPolygon(g, 0, '#7a7e80') : '';
    case 5:
      return roadPolygon(
        g,
        type === 'two' || type === 'motorway' ? -4 : type === 'single' ? -1 : 3,
        COLOR.asphalt,
      );
    case 6:
      return centerLines(key, g, type);
    default:
      return '';
  }
}

/* ---------- Rondeller ---------- */

/**
 * Rondellanslutning: vägens bredd + `extra`, med avrundade hörn (radie FLARE_R)
 * där den möter ringen. Ritas som en kil in till rondellens mitt.
 */
function armPath(rb, arm, extra) {
  const c = ROUNDABOUTS[rb];
  const th = toRad(ARM_ANGLE[arm]);
  const ux = Math.cos(th);
  const uy = Math.sin(th);
  const nx = -uy;
  const ny = ux;
  const halfW0 = armWidth(rb, arm) / 2;
  const halfW = halfW0 + extra;
  const outerR = RING_R + ROAD_W / 2 + extra;
  const filletR = FLARE_R - extra;
  // avrundningscirkelns mitt: (along, across) i armens koordinatsystem
  const along = flareAlong(halfW0);
  const across = halfW0 + FLARE_R;
  const centerDist = Math.hypot(along, across);
  const at = (d, l) => [c.x + ux * d + nx * l, c.y + uy * d + ny * l];
  const pt = (p) => f2(p[0]) + ',' + f2(p[1]);
  const side = (sd) => {
    const t1 = at(along, sd * halfW); // tangent mot vägkanten
    const t2 = at((along / centerDist) * outerR, ((sd * across) / centerDist) * outerR); // tangent mot ringen
    const fc = at(along, sd * across);
    const cross = (t1[0] - fc[0]) * (t2[1] - fc[1]) - (t1[1] - fc[1]) * (t2[0] - fc[0]);
    return { t1, t2, sweep: cross > 0 ? 1 : 0 };
  };
  const A = side(1);
  const B = side(-1);
  const o1 = at(along + 6, halfW);
  const o2 = at(along + 6, -halfW);
  return `M${pt(o1)} L${pt(A.t1)} A${filletR},${filletR} 0 0 ${A.sweep} ${pt(A.t2)} L${f2(c.x)},${f2(c.y)} L${pt(B.t2)} A${filletR},${filletR} 0 0 ${1 - B.sweep} ${pt(B.t1)} L${pt(o2)} Z`;
}

const armShape = (rb, arm, extra, color) =>
  `<path${asphaltClass(color)} d="${armPath(rb, arm, extra)}" fill="${color}"/>`;

/** Räckesbågar runt rondellerna – avbrutna vid varje anslutning. */
function roundaboutRailArcs() {
  const arcs = [];
  for (const rb in ROUNDABOUT_ARMS) {
    const c = ROUNDABOUTS[rb];
    const arms = ROUNDABOUT_ARMS[rb]
      .map((a) => ({ t: ARM_ANGLE[a], f: flareAngle[rb][a] }))
      .sort((x, y) => x.t - y.t);
    arms.forEach((arm, i) => {
      const next = i + 1 < arms.length ? arms[i + 1] : null;
      const nextT = next ? next.t : arms[0].t + 360;
      const a0 = arm.t + arm.f + 8;
      const a1 = nextT - (next ? next.f : arms[0].f) - 8;
      if (a1 <= a0) return;
      const P = (t) => {
        const [x, y] = unitVec(t);
        return `${f2(c.x + x * RING_R)},${f2(c.y + y * RING_R)}`;
      };
      arcs.push(`M${P(a0)} A${RING_R},${RING_R} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${P(a1)}`);
    });
  }
  return arcs;
}

/* ---------- Hela vägnätet ---------- */

/**
 * Hela vägnätets yta (med vägren och räcken) som en enda bana, för lyktornas sken på vägen.
 * Alla delar har samma varvriktning, så att överlapp inte blir hål.
 */
export function roadAreaPath() {
  const extra = 18; // ut till räckena
  let d = '';
  for (const key of ROAD_KEYS) {
    d += roadOutline(cachedGeometry(key), (q) => -(q.hw + extra));
  }
  const r = RING_R + ROAD_W / 2 + extra;
  for (const rb in ROUNDABOUT_ARMS) {
    const c = ROUNDABOUTS[rb];
    d += `M${c.x - r},${c.y}a${r},${r} 0 1,1 ${2 * r},0a${r},${r} 0 1,1 ${-2 * r},0Z`;
    for (const arm of ROUNDABOUT_ARMS[rb]) d += armPath(rb, arm, extra);
  }
  return d;
}

/** SVG för alla vägar och rondeller (utan öar, bro och byggnader). */
export function drawRoadNetwork() {
  const rings = Object.values(ROUNDABOUTS).map(
    (c) =>
      `M${c.x - RING_R},${c.y} a${RING_R},${RING_R} 0 1,0 ${2 * RING_R},0 a${RING_R},${RING_R} 0 1,0 ${-2 * RING_R},0`,
  );
  const arms = [];
  for (const rb in ROUNDABOUT_ARMS) {
    for (const arm of ROUNDABOUT_ARMS[rb]) arms.push([rb, arm]);
  }
  const railArcs = roundaboutRailArcs();

  let out = '';
  ROAD_LAYERS.forEach(({ color, width, dash, rail, posts, centerLine }, layer) => {
    for (const key of ROAD_KEYS) out += roadLayer(key, layer);
    if (centerLine) return; // rondellerna har ingen mittlinje
    if (rail || posts) {
      for (const d of railArcs) out += strokePath(d, color, width, dash);
    } else {
      for (const d of rings) out += strokePath(d, color, width, dash);
      const extra = ARM_EXTRA_BY_LAYER[layer];
      if (extra !== undefined) {
        for (const [rb, arm] of arms) out += armShape(rb, arm, extra, color);
      }
    }
  });

  // motorvägens mittremsa (skugga, räcke, stolpar), 250 px in från ändarna
  for (const key of ROAD_KEYS) {
    if (ROAD_TYPE[key] !== 'motorway') continue;
    const g = cachedGeometry(key);
    const last = g.length - 1;
    const L = routes[key].length;
    const from = g.findIndex((q) => q.s >= 250);
    const to =
      last -
      g
        .slice()
        .reverse()
        .findIndex((q) => q.s <= L - 250);
    out +=
      offsetLine(g, 0, '#000', 12, { from, to, attrs: ' opacity=".3"' }) +
      offsetLine(g, 0, '#aeb7bb', 5, { from, to }) +
      medianPosts(g, from, to);
  }
  return out;
}
