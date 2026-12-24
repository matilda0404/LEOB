/*
 * Ritar hela världens bakgrund i #roadSvg: vägnätet, kontoret, rondellöarna,
 * bron, parkeringen och gatubelysningen (med mörker där lamporna inte når).
 */
import {
  IS_MOBILE,
  ROAD_W,
  WORLD_W,
  WORLD_H,
  OFFICE,
  OFFICE_LIT_WINDOWS,
  officeWindows,
} from './config.js';
import { COLOR } from './colors.js';
import { byId, f2, lcg, smoothstep, toDeg, toRad } from './util.js';
import { posAt } from './geometry.js';
import {
  routes,
  PATHS,
  ROUNDABOUTS,
  RING_R,
  FLARE_R,
  ARM_ANGLE,
  ROUNDABOUT_ARMS,
  armWidth,
  flareAlong,
  flareAngle,
} from './routes.js';
import {
  ROAD_TYPE,
  ROAD_LAYERS,
  clearGeometryCache,
  drawRoadNetwork,
  roadAreaPath,
  strokePath,
} from './roads.js';
import { CARDS } from './layout.js';
import { CHOICES } from './signs.js';
import { SCENE } from './scene.js';
import { LOT, STALL_W, STALL_Y, STALL_Y_UPPER, TWO_ROWS, firstStallX } from './parkingLot.js';
import { state, officeY, officeYardY } from './state.js';
import { conesReady, lightsSvg } from './lights.js';

const svg = byId('roadSvg');

/** Mobil: världen är högre än i HTML-koden. */
export function initWorldSize() {
  if (!IS_MOBILE) return;
  byId('world').style.height = WORLD_H + 'px';
  svg.setAttribute('height', WORLD_H);
  svg.setAttribute('viewBox', '0 0 5600 ' + WORLD_H);
}

let drawnKey = '';
let drawnLamps = [];
let drawnBuildings = [];

/** Mörkret och lyktornas sken. */
const worldLights = () => lightsSvg(drawnLamps, drawnBuildings, 'clip-path="url(#roadArea)"');

// ljusbilderna behöver ljuskäglorna: tills de hämtats är det jämnt mörkt
conesReady.then(() => {
  const group = byId('lights');
  if (group) group.innerHTML = worldLights();
});

/**
 * Ritar om hela världen – bara om något som påverkar bilden har ändrats (storlek, kort,
 * skyltar, kontor, parkering). Returnerar om den ritades om.
 */
export function drawWorld() {
  const key = JSON.stringify([
    innerWidth,
    WORLD_H,
    ROAD_W,
    CARDS,
    LOT,
    SCENE.x,
    SCENE.y,
    officeY(),
    officeYardY(),
    Object.values(CHOICES).map((c) => c.rect),
  ]);
  if (key === drawnKey) return false;
  drawnKey = key;
  clearGeometryCache();
  const oy = officeY();
  const office = {
    x: OFFICE.x,
    y: oy,
    w: OFFICE.w,
    yardY: officeYardY(),
    yardH: IS_MOBILE ? 0 : OFFICE.yardBottom - officeYardY(), // mobil: vägen går under byggnaden
  };

  let roads = drawRoadNetwork();
  roads += bridgeSvg();
  roads += officeSvg(office);
  roads += roundaboutIslands();
  const lot = lotSvg();

  // upptagna ytor (kort, parkering, scen, kontor, skyltar) – här får inget annat ritas
  const blocks = Object.values(CARDS).map(([x, y, w, h]) => ({ x, y, w, h }));
  blocks.push(
    LOT,
    { x: SCENE.x - 180, y: SCENE.y - 160, w: 520, h: 120 },
    {
      x: office.x - 20,
      y: office.y - 20,
      w: office.w + 40,
      h: office.yardY + office.yardH - office.y + 40,
    },
  );
  for (const key in CHOICES) blocks.push(CHOICES[key].rect);

  // vägpunkter (var 3:e LUT-punkt) och rondellernas ringar; bara de fasta vägarna,
  // inte tillfälliga banor (rondellbågar, parkering) som skapas under körning
  const roadPts = [];
  for (const key of Object.keys(PATHS)) {
    const t = routes[key];
    for (let i = 0; i <= t.segments; i += 3) roadPts.push(t.pts[i * 2], t.pts[i * 2 + 1]);
  }
  for (const c of Object.values(ROUNDABOUTS)) {
    for (let a = 0; a < 360; a += 8)
      roadPts.push(c.x + RING_R * Math.cos(toRad(a)), c.y + RING_R * Math.sin(toRad(a)));
  }

  const lamps = lampsSvg(blocks, roadPts, office);
  svg.innerHTML = `<rect width="${WORLD_W}" height="${WORLD_H}" fill="${COLOR.bg}"/>${roads}${lot}${lamps}`;
  return true;
}

/** Kontorsgården och byggnaden (framifrån, efter kontor.jpg). */
function officeSvg(office) {
  const { x, y, w } = office;
  const yardY = office.yardY;
  const yardH = office.yardH;
  const bh = yardY - y; // byggnadens höjd

  let o = `<defs><linearGradient id="ofLit" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe9ae"/><stop offset="1" stop-color="#f7c25c"/></linearGradient><pattern id="brick" width="24" height="12" patternUnits="userSpaceOnUse"><rect width="24" height="12" fill="#9b4532"/>
     <path d="M0 0H24M0 6H24M0 12H24M6 0V6M18 6V12" stroke="#7a3427" stroke-width="1.4"/></pattern>
     <pattern id="clad" width="10" height="10" patternUnits="userSpaceOnUse"><rect width="10" height="10" fill="#6f8ba3"/><rect width="3" height="10" fill="#5d778e"/></pattern>
     <pattern id="gravel" width="18" height="18" patternUnits="userSpaceOnUse"><rect width="18" height="18" fill="#4b4d4c"/><circle cx="4" cy="5" r="1.2" fill="#5c5f5d"/><circle cx="13" cy="12" r="1" fill="#3e403f"/><circle cx="9" cy="16" r=".9" fill="#626563"/></pattern></defs>
     ${yardH > 0 ? `<rect x="${x - 10}" y="${yardY}" width="${w + 20}" height="${yardH}" rx="16" fill="url(#gravel)" stroke="#3a3c3b" stroke-width="3"/>` : ''}
     <rect x="${x + 8}" y="${y + 10}" width="${w}" height="${bh}" fill="#000" opacity=".35"/>
     <rect x="${x}" y="${y}" width="${w}" height="${bh * 0.3}" fill="url(#clad)"/><rect x="${x}" y="${y}" width="${w}" height="6" fill="#4d6478"/>
     <rect x="${x}" y="${y + bh * 0.3}" width="${w}" height="${bh * 0.25}" fill="#3a2a24"/>`;

  // övre våningens fönsterband
  const upperCount = 15;
  const upperW = (w - 20) / upperCount;
  for (let i = 0; i < upperCount; i++) {
    o += `<rect x="${x + 12 + i * upperW}" y="${y + bh * 0.3 + 8}" width="${upperW - 14}" height="${bh * 0.25 - 16}" fill="#c9d3d8" stroke="#f2f4f2" stroke-width="3"/>`;
  }

  // bottenvåningen: tegel till vänster, garage till höger (från garageX)
  const brickY = y + bh * 0.55;
  const brickH = bh * 0.45;
  const windows = officeWindows(); // x och w är OFFICE.x och OFFICE.w
  const garageX = windows.garageX;
  o += `<rect x="${x}" y="${brickY}" width="${garageX - x}" height="${brickH}" fill="url(#brick)"/><rect x="${x}" y="${brickY}" width="${w}" height="4" fill="#5a3b30"/>`;

  // sju fönster; tre av dem är tända med en person i (personkorten pekar dit)
  const faces = ['#e8c9a8', '#d9b38c', '#efd2b4'];
  const hair = ['#3b2b20', '#6a4a2f', '#2a2a2d'];
  const winW = windows.width;
  const winH = brickH - 40;
  const winY = brickY + 22;
  for (let i = 0; i < 7; i++) {
    const wx = windows.left(i);
    const person = OFFICE_LIT_WINDOWS.indexOf(i);
    if (person < 0) {
      o += `<rect x="${wx}" y="${winY}" width="${winW}" height="${winH}" fill="#b9c6cc" stroke="#f2f4f2" stroke-width="3"/>`;
    } else {
      const cx = wx + winW / 2;
      o += `<rect x="${wx - 8}" y="${winY - 6}" width="${winW + 16}" height="${winH + 12}" fill="#ffcf6a" opacity=".35" rx="6"/><rect x="${wx}" y="${winY}" width="${winW}" height="${winH}" fill="url(#ofLit)" stroke="#f2f4f2" stroke-width="3"/>
       <path d="M${wx + 2} ${winY + winH - 1.5}c1-16 8-24 ${winW / 2 - 2}-24s${winW / 2 - 3} 8 ${winW / 2 - 2} 24z" fill="#34404a"/><circle cx="${cx}" cy="${winY + winH - 28}" r="8" fill="${faces[person]}"/><path d="M${cx - 8} ${winY + winH - 29}c1-8 15-10 16 0c-4-4-12-4-16 0z" fill="${hair[person]}"/>`;
    }
  }

  // entré, skylt, garageport och takfot
  o += `<rect x="${x + 44}" y="${brickY + 26}" width="58" height="${brickH - 26}" fill="#e3e6e3" stroke="#bfc4c1" stroke-width="2"/><path d="M${x + 73} ${brickY + 26}V${brickY + brickH}" stroke="#9aa09d" stroke-width="2"/>
     <rect x="${x + 50}" y="${brickY + 32}" width="18" height="30" fill="#2a3036"/><rect x="${x + 78}" y="${brickY + 32}" width="18" height="30" fill="#2a3036"/>
     <rect x="${x + 12}" y="${brickY - 2}" width="128" height="26" fill="#3b4146"/><text x="${x + 64}" y="${brickY + 18}" text-anchor="middle" font-family="Barlow,Arial,sans-serif" font-weight="800" font-size="19" fill="${COLOR.accent}">LEOB AB</text>
     <rect x="${garageX}" y="${brickY - 6}" width="${x + w - garageX}" height="${brickH + 6}" fill="#aab2b7"/><path d="M${garageX + (x + w - garageX) * 0.45} ${brickY - 6}V${brickY + brickH}M${garageX + (x + w - garageX) * 0.75} ${brickY - 6}V${brickY + brickH}" stroke="#8d969b" stroke-width="3"/>
     <rect x="${garageX + 8}" y="${brickY + 20}" width="40" height="${brickH - 20}" fill="#9aa3a8" stroke="#2a2f33" stroke-width="3"/><rect x="${garageX + 18}" y="${brickY + 34}" width="18" height="12" fill="${COLOR.accent}"/>
     <rect x="${x}" y="${yardY - 4}" width="${w}" height="6" fill="#2f3332"/>`;

  // linjer från personkorten ned till respektive tänt fönster (räknas av layoutPeople)
  o += `<path id="peopleLines" d="${state.peopleLines}" fill="none" stroke="${COLOR.accent}" stroke-width="3.5" stroke-dasharray="8 7"/>`;

  // parkeringsrutor på gården
  for (let i = 0; i < (yardH > 0 ? 7 : 0); i++) {
    o += `<rect x="${x + 13 + i * 70}" y="${yardY + 60}" width="4" height="120" fill="#d9dcd7" opacity=".7"/>`;
  }
  return o;
}

/** Gröna öar i rondellernas mitt. */
function roundaboutIslands() {
  let out = '';
  for (const c of Object.values(ROUNDABOUTS)) {
    out += `<circle cx="${c.x}" cy="${c.y}" r="${RING_R - ROAD_W / 2 - 8}" fill="#2b4530" stroke="#7a7e80" stroke-width="5"/>
      <circle cx="${c.x}" cy="${c.y}" r="${RING_R - ROAD_W / 2 - 26}" fill="none" stroke="#3a5c3e" stroke-width="10" stroke-dasharray="2 14"/>
      <circle cx="${c.x + 6}" cy="${c.y + 8}" r="34" fill="#000" opacity=".25"/><circle cx="${c.x}" cy="${c.y}" r="34" fill="#2f5a3b"/><circle cx="${c.x - 10}" cy="${c.y - 10}" r="16" fill="#4c7c52" opacity=".7"/>`;
  }
  return out;
}

/** Bron där r3t går över j4r: skugga, pelare, avsmalnande brobana och fackverk. */
function bridgeSvg() {
  const A = routes.r3t;
  const B = routes.j4r;
  const P = A.pts;
  const step = A.length / A.segments; // px per LUT-punkt

  // korsningspunkten: närmaste punktpar mellan vägarna
  let best = 1e12;
  let bi = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i <= A.segments; i++) {
    for (let j = 0; j <= B.segments; j += 2) {
      const dx = P[i * 2] - B.pts[j * 2];
      const dy = P[i * 2 + 1] - B.pts[j * 2 + 1];
      const d = dx * dx + dy * dy;
      if (d < best) {
        best = d;
        bi = i;
        cx = P[i * 2];
        cy = P[i * 2 + 1];
      }
    }
  }

  // bron sträcker sig 280 px åt båda håll
  const span = Math.round(280 / step);
  const i0 = Math.max(0, bi - span);
  const i1 = Math.min(A.segments, bi + span);
  let deckD = '';
  for (let i = i0; i <= i1; i++)
    deckD += (i === i0 ? 'M' : 'L') + f2(P[i * 2]) + ',' + f2(P[i * 2 + 1]) + ' ';

  // brons riktning vid korsningen
  const ta = Math.max(0, bi - 3);
  const tb = Math.min(A.segments, bi + 3);
  const dtx = P[tb * 2] - P[ta * 2];
  const dty = P[tb * 2 + 1] - P[ta * 2 + 1];
  const dl = Math.hypot(dtx, dty);
  const ux = dtx / dl;
  const uy = dty / dl;
  const deg = toDeg(Math.atan2(uy, ux));

  // pelare bredvid den undre vägen, under brobanan
  let piers = '';
  for (const side of [-1, 1]) {
    const px = cx + ux * side * (ROAD_W / 2 + 70);
    const py = cy + uy * side * (ROAD_W / 2 + 70);
    piers += `<rect x="${f2(px - 14)}" y="${f2(py - (ROAD_W + 40) / 2)}" width="28" height="${ROAD_W + 40}" rx="4" fill="#9aa2a6" stroke="#5d656a" stroke-width="3" transform="rotate(${f2(deg + 90)} ${f2(px)} ${f2(py)})"/>`;
  }

  // avsmalnande brobana så att bron smälter in i vägen i båda ändar (t: 0 i ändarna → 1)
  const taper = Math.max(2, Math.round(90 / step));
  const taperAt = (i) => smoothstep(Math.min(1, Math.min(i - i0, i1 - i) / taper));
  /*
   * Bitarna längs bron. shift(t) förskjuter en bit genom att flytta dess koordinater
   * i stället för med ett transform-attribut: varje transform blir en egen nod i
   * webbläsarens egenskapsträd, och hundratals sådana gjorde varje bildruta dyr.
   */
  const pieces = (fn, shift = () => [0, 0]) => {
    let o = '';
    for (let i = i0; i < i1; i++) {
      const t = taperAt(i + 0.5);
      const j = Math.min(i1, i + 2);
      const [sx, sy] = shift(t);
      o += fn(
        `M${f2(P[i * 2] + sx)},${f2(P[i * 2 + 1] + sy)}L${f2(P[j * 2] + sx)},${f2(P[j * 2 + 1] + sy)}`,
        t,
      );
    }
    return o;
  };
  const deckW = ROAD_W + 8;
  let bridge = `<defs><filter id="bsh" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="10"/></filter></defs>
    <g transform="translate(30,40)" filter="url(#bsh)">${pieces((d, t) => `<path d="${d}" stroke="#000" stroke-opacity="${f2(0.7 * t)}" stroke-width="${f2(deckW + 72 * t)}"/>`)}</g>
    ${piers}`;
  // brobanans sida i sex lager (ger tjocklek)
  for (let k = 6; k >= 1; k--) {
    const color = k > 3 ? '#4e565b' : '#6a7378';
    const layer = pieces(
      (d, t) =>
        t < 0.02 ? '' : `<path d="${d}" stroke="${color}" stroke-width="${f2(deckW + 50 * t)}"/>`,
      (t) => [k * 2 * t, k * 3 * t],
    );
    bridge += `<g>${layer}</g>`;
  }
  bridge += `<g>${pieces((d, t) => `<path d="${d}" stroke="#5a2a20" stroke-width="${f2(deckW + 54 * t)}"/>`)}</g>
    ${strokePath(deckD, COLOR.asphalt, ROAD_W + 8, '', false)}`;
  // vägens lager ovanpå brobanan (utan räcken, vägren och räckesstolpar)
  for (const layer of ROAD_LAYERS) {
    if (layer.rail || layer.shoulder || layer.posts) continue;
    bridge += strokePath(deckD, layer.color, layer.width, layer.dash, false);
  }

  // stålfackverk på sidorna + kryssförband ovanför
  const offsetAt = (i, d) => {
    const a = Math.max(0, i - 2);
    const b = Math.min(A.segments, i + 2);
    const tx = P[b * 2] - P[a * 2];
    const ty = P[b * 2 + 1] - P[a * 2 + 1];
    const l = Math.hypot(tx, ty);
    return [P[i * 2] - (ty / l) * d, P[i * 2 + 1] + (tx / l) * d];
  };
  const trussStep = Math.max(1, Math.round(26 / step));
  let truss = '';
  for (const side of [-1, 1]) {
    let zig = '';
    let rail1 = '';
    let rail2 = '';
    const h1 = (ROAD_W / 2 + 10) * side;
    const h2 = (ROAD_W / 2 + 28) * side;
    for (let i = i0 + taper, k = 0; i <= i1 - taper; i += trussStep, k++) {
      const [ax, ay] = offsetAt(i, k % 2 ? h1 : h2);
      zig += (k ? 'L' : 'M') + f2(ax) + ',' + f2(ay) + ' ';
      const [p1x, p1y] = offsetAt(i, h1);
      const [p2x, p2y] = offsetAt(i, h2);
      rail1 += (k ? 'L' : 'M') + f2(p1x) + ',' + f2(p1y) + ' ';
      rail2 += (k ? 'L' : 'M') + f2(p2x) + ',' + f2(p2y) + ' ';
    }
    truss += `<path d="${rail2}" fill="none" stroke="#b5533c" stroke-width="8" stroke-linecap="round"/><path d="${rail1}" fill="none" stroke="#b5533c" stroke-width="7" stroke-linecap="round"/>
      <path d="${zig}" fill="none" stroke="#c9644a" stroke-width="5" stroke-linejoin="round"/>`;
  }
  const braceStep = Math.max(2, Math.round(110 / step));
  const braceOff = ROAD_W / 2 + 18;
  for (
    let i = i0 + taper + Math.round(braceStep / 3);
    i + braceStep <= i1 - taper;
    i += braceStep
  ) {
    const [a1, a2] = offsetAt(i, -braceOff);
    const [b1, b2] = offsetAt(i + braceStep, braceOff);
    const [c1, c2] = offsetAt(i, braceOff);
    const [d1, d2] = offsetAt(i + braceStep, -braceOff);
    truss += `<path d="M${f2(a1)},${f2(a2)}L${f2(b1)},${f2(b2)}M${f2(c1)},${f2(c2)}L${f2(d1)},${f2(d2)}" stroke="#a8432f" stroke-width="5" stroke-opacity=".85" stroke-linecap="round"/>
      <path d="M${f2(a1)},${f2(a2)}L${f2(c1)},${f2(c2)}" stroke="#8e3726" stroke-width="7" stroke-linecap="round"/>`;
  }
  bridge += `<g filter="drop-shadow(4px 6px 3px rgba(0,0,0,.5))">${truss}</g>`;
  return bridge;
}

/** Parkeringsytan med platslinjer. */
function lotSvg() {
  let lot = `<rect x="${LOT.x}" y="${LOT.y}" width="${LOT.w}" height="${LOT.h}" rx="14" fill="#30353a" stroke="#454b50" stroke-width="3"/>`;
  if (TWO_ROWS) {
    for (let i = 0; i <= 3; i++) {
      const x = firstStallX - STALL_W / 2 + i * STALL_W - 1.5;
      lot += `<rect x="${x}" y="${STALL_Y - 90}" width="3" height="200" fill="#d9dcd7"/><rect x="${x}" y="${STALL_Y_UPPER - 110}" width="3" height="200" fill="#d9dcd7"/>`;
    }
  } else {
    for (let i = 0; i <= 6; i++) {
      lot += `<rect x="${firstStallX - STALL_W / 2 + i * STALL_W - 1.5}" y="${STALL_Y - 90}" width="3" height="200" fill="#d9dcd7"/>`;
    }
  }
  return lot;
}

const LAMP_OFFSET = 78; // från vägens mitt till lyktstolpen

/**
 * Avstånd från rondellens mitt till en lyktstolpe i riktningen `ang`: lika nära vägkanten som
 * längs vägarna, även där kanten viker av i en rundad anslutning.
 */
function ringLampRadius(rb, ang) {
  const gap = LAMP_OFFSET - ROAD_W / 2;
  let radius = RING_R + LAMP_OFFSET;
  for (const arm of ROUNDABOUT_ARMS[rb]) {
    // avrundningscirkelns mitt i förhållande till lyktans riktning
    const halfW = armWidth(rb, arm) / 2;
    const dist = Math.hypot(flareAlong(halfW), halfW + FLARE_R);
    const diff = Math.abs(((ARM_ANGLE[arm] - ang + 540) % 360) - 180);
    const between = toRad(flareAngle[rb][arm] - diff);
    if (between <= 0) continue;
    // kanten är en båge med radien FLARE_R: stolpen ska stå `gap` innanför den
    const reach = (FLARE_R - gap) ** 2 - (dist * Math.sin(between)) ** 2;
    if (reach > 0) radius = Math.max(radius, dist * Math.cos(between) - Math.sqrt(reach));
  }
  return radius;
}

/** Gatlyktor: stolpar vid vägkanten, sken och mörker där lamporna inte når (lights.js). */
function lampsSvg(blocks, roadPts, office) {
  const lamps = [];
  const blocked = (x, y) =>
    blocks.some((b) => x > b.x - 30 && x < b.x + b.w + 30 && y > b.y - 30 && y < b.y + b.h + 30);
  // finns en vägpunkt närmare än r från (x, y)? `counts` kan utesluta punkter
  const nearRoad = (x, y, r, counts = () => true) => {
    for (let i = 0; i < roadPts.length; i += 2) {
      const dx = roadPts[i] - x;
      const dy = roadPts[i + 1] - y;
      if (dx * dx + dy * dy < r * r && counts(roadPts[i], roadPts[i + 1])) return true;
    }
    return false;
  };

  // längs vägarna: växlande sida, pseudoslumpat avstånd (fast frö per väg)
  for (const key of ['ring', 'B', 'Kv', 'F', 'T']) {
    const t = routes[key];
    const offset = ROAD_TYPE[key] === 'motorway' ? 112 : LAMP_OFFSET;
    const spacing = ROAD_TYPE[key] === 'motorway' ? 900 : 620;
    let side = 1;
    const random = lcg(key.length * 7 + 3);
    for (
      let s = spacing * (0.3 + random() * 0.5);
      s < t.length - spacing * 0.3;
      s += spacing * (0.65 + random() * 0.7), side = random() < 0.6 ? -side : side
    ) {
      const p = posAt(t, s);
      const a = toRad(p.ang);
      const x = p.x - Math.sin(a) * offset * side;
      const y = p.y + Math.cos(a) * offset * side;
      if (blocked(x, y) || nearRoad(x, y, offset - 14)) continue;
      lamps.push({ x, y, ax: p.x, ay: p.y });
    }
  }

  // runt rondellerna, mellan anslutningarna
  for (const [rb, c] of Object.entries(ROUNDABOUTS)) {
    for (let ang = 15; ang < 360; ang += 45) {
      if (
        ROUNDABOUT_ARMS[rb].some(
          (a) => Math.abs(((((ARM_ANGLE[a] - ang) % 360) + 540) % 360) - 180) < 24,
        )
      )
        continue;
      const radius = ringLampRadius(rb, ang);
      const x = c.x + Math.cos(toRad(ang)) * radius;
      const y = c.y + Math.sin(toRad(ang)) * radius;
      // vägpunkter på själva rondellringen räknas inte
      const offRing = (px, py) => Math.hypot(px - c.x, py - c.y) > RING_R + 8;
      if (blocked(x, y) || nearRoad(x, y, 70, offRing)) continue;
      lamps.push({ x, y, ax: c.x, ay: c.y, ring: true });
    }
  }

  // lamphuvudet sitter 26 px ut mot vägen och lyser mot den
  lamps.forEach((l) => {
    const dx = l.ax - l.x;
    const dy = l.ay - l.y;
    const d = Math.hypot(dx, dy) || 1;
    l.hx = l.x + (dx / d) * 26;
    l.hy = l.y + (dy / d) * 26;
    l.rot = toDeg(Math.atan2(dy, dx));
  });
  // vägens extra skugga och sken: inte på kontoret och parkeringen
  const yardEdge = office.yardH > 0 ? 11 : 0; // gårdens grus sticker ut utanför byggnaden
  drawnBuildings = [
    {
      x: office.x - yardEdge,
      y: office.y,
      w: office.w + 2 * yardEdge,
      h: office.yardY + office.yardH - office.y,
    },
    LOT,
  ];
  drawnLamps = lamps;
  return `<defs><clipPath id="roadArea"><path d="${roadAreaPath()}"/></clipPath></defs>
    <g id="lights" pointer-events="none">${worldLights()}</g>
    ${lamps.map((l) => `<path d="M${f2(l.x)},${f2(l.y)}L${f2(l.hx)},${f2(l.hy)}" stroke="#2b3236" stroke-width="5" stroke-linecap="round"/><circle cx="${f2(l.x)}" cy="${f2(l.y)}" r="7" fill="#3b444a"/><circle cx="${f2(l.hx)}" cy="${f2(l.hy)}" r="5.5" fill="#f0cd92"/>`).join('')}`;
}
