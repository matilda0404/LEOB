/*
 * Rena hjälpfunktioner för banor (vägar).
 * En bana mäts upp en gång till en uppslagstabell (LUT) med punkter var ~4:e px,
 * så att positioner längs banan kan räknas fram snabbt i varje bildruta.
 */
import { SVG_NS, f2, toDeg } from './util.js';

/*
 * Litet, osynligt SVG-element som bara används för mätning. Att mäta i den stora
 * vägkartan (#roadSvg) gör varje mätning dyrare, eftersom den har tusentals former.
 */
let measureSvg = null;
function measureRoot() {
  if (!measureSvg) {
    measureSvg = document.createElementNS(SVG_NS, 'svg');
    measureSvg.setAttribute('width', '0');
    measureSvg.setAttribute('height', '0');
    measureSvg.setAttribute('aria-hidden', 'true');
    measureSvg.style.position = 'absolute';
    measureSvg.style.overflow = 'hidden';
    document.body.appendChild(measureSvg);
  }
  return measureSvg;
}

/** Antal tal per delkommando (bara absoluta kommandon räknas matematiskt). */
const NUMBERS = { M: 2, L: 2, C: 6, Q: 4, A: 7 };

/** Funktion t (0–1) → [x, y] för en båge (SVG:s ändpunktsform → mittpunktsform). */
function arcAt(x0, y0, [rx, ry, rotation, large, sweep, x1, y1]) {
  const phi = (rotation * Math.PI) / 180;
  const cos = Math.cos(phi);
  const sin = Math.sin(phi);
  const dx = (x0 - x1) / 2;
  const dy = (y0 - y1) / 2;
  const px = cos * dx + sin * dy;
  const py = -sin * dx + cos * dy;
  // för små radier skalas upp så att bågen når fram
  const scale = Math.max(1, Math.sqrt((px / rx) ** 2 + (py / ry) ** 2));
  const a = rx * scale;
  const b = ry * scale;
  const den = (a * py) ** 2 + (b * px) ** 2;
  const root = Math.sqrt(Math.max(0, ((a * b) ** 2 - den) / den)) * (large === sweep ? -1 : 1);
  const cxp = (root * a * py) / b;
  const cyp = (-root * b * px) / a;
  const cx = cos * cxp - sin * cyp + (x0 + x1) / 2;
  const cy = sin * cxp + cos * cyp + (y0 + y1) / 2;
  const from = Math.atan2((py - cyp) / b, (px - cxp) / a);
  let delta = Math.atan2((-py - cyp) / b, (-px - cxp) / a) - from;
  if (sweep && delta < 0) delta += 2 * Math.PI;
  if (!sweep && delta > 0) delta -= 2 * Math.PI;
  return (t) => {
    const u = a * Math.cos(from + delta * t);
    const v = b * Math.sin(from + delta * t);
    return [cx + cos * u - sin * v, cy + sin * u + cos * v];
  };
}

/**
 * Banan som funktioner t (0–1) → [x, y], en per linje/kurva/båge, eller null om den
 * innehåller något annat än absoluta M, L, C, Q och A (då mäter webbläsaren i stället).
 */
function parsePath(d) {
  if (/[^MLCQA\d\s,.\-e]/.test(d)) return null;
  const out = [];
  let x = null;
  let y = null;
  for (const part of d.match(/[MLCQA][^MLCQA]*/g) || []) {
    // tal som "-12.5", ".5" eller "1e-3" (även utan mellanrum, t.ex. "10-5")
    const nums = (part.slice(1).match(/-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) || []).map(Number);
    const size = NUMBERS[part[0]];
    if (!nums.length || nums.length % size || (part[0] !== 'M' && x === null)) return null;
    for (let i = 0; i < nums.length; i += size) {
      const n = nums.slice(i, i + size);
      const [x0, y0] = [x, y];
      [x, y] = n.slice(-2);
      if (part[0] === 'M') {
        if (i || out.length) return null; // flera delbanor: oväntat
      } else if (part[0] === 'L') {
        out.push((t) => [x0 + (n[0] - x0) * t, y0 + (n[1] - y0) * t]);
      } else if (part[0] === 'A') {
        if (x === x0 && y === y0) continue;
        if (!n[0] || !n[1]) return null;
        out.push(arcAt(x0, y0, n));
      } else {
        // en kvadratisk kurva skrivs om till en kubisk
        const c =
          part[0] === 'C'
            ? n
            : [
                x0 + ((n[0] - x0) * 2) / 3,
                y0 + ((n[1] - y0) * 2) / 3,
                n[2] + ((n[0] - n[2]) * 2) / 3,
                n[3] + ((n[1] - n[3]) * 2) / 3,
                n[2],
                n[3],
              ];
        out.push((t) => {
          const u = 1 - t;
          const [a, b, e, f] = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
          return [a * x0 + b * c[0] + e * c[2] + f * c[4], a * y0 + b * c[1] + e * c[3] + f * c[5]];
        });
      }
    }
  }
  return out.length ? out : null;
}

/** En delbana med längd och punkt vid en given sträcka (uppmätt i STEPS korta steg). */
function measuredPiece(at) {
  const STEPS = 400;
  const lengths = new Float64Array(STEPS + 1);
  let [px, py] = at(0);
  for (let i = 1; i <= STEPS; i++) {
    const [x, y] = at(i / STEPS);
    lengths[i] = lengths[i - 1] + Math.hypot(x - px, y - py);
    px = x;
    py = y;
  }
  let k = 1; // punkterna hämtas i stigande ordning
  return {
    length: lengths[STEPS],
    from: 0,
    pointAt: (s) => {
      if (s < lengths[k - 1]) k = 1;
      while (k < STEPS && lengths[k] < s) k++;
      const span = lengths[k] - lengths[k - 1];
      return at((k - 1 + (span ? Math.min(1, (s - lengths[k - 1]) / span) : 0)) / STEPS);
    },
  };
}

/** Reserv: låter webbläsaren mäta hela banan. */
function domPiece(d) {
  const path = measurePath(d);
  return {
    length: path.getTotalLength(),
    from: 0,
    pointAt: (s) => {
      const q = path.getPointAtLength(s);
      return [q.x, q.y];
    },
    done: () => path.remove(),
  };
}

/** Lägger en bana i mätelementet. */
function measurePath(d) {
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', d);
  measureRoot().appendChild(path);
  return path;
}

/**
 * Mäter upp en SVG-bana.
 * Räknas matematiskt: webbläsarens getPointAtLength() var en av de dyraste delarna av
 * sidans start och av den första körningen genom varje rondell.
 * @returns {{length:number, segments:number, pts:Float32Array, d:string}}
 *   pts innehåller segments+1 punkter som [x0, y0, x1, y1, …].
 */
export function buildLut(d) {
  const curves = parsePath(d);
  const pieces = curves ? curves.map(measuredPiece) : [domPiece(d)];
  let length = 0;
  for (const piece of pieces) {
    piece.from = length;
    length += piece.length;
  }
  const segments = Math.max(2, Math.ceil(length / 4));
  const pts = new Float32Array((segments + 1) * 2);
  let k = 0;
  for (let i = 0; i <= segments; i++) {
    const at = (length * i) / segments;
    while (k < pieces.length - 1 && at > pieces[k].from + pieces[k].length) k++;
    const piece = pieces[k];
    const q = piece.pointAt(Math.min(piece.length, at - piece.from));
    pts[i * 2] = q[0];
    pts[i * 2 + 1] = q[1];
  }
  for (const piece of pieces) piece.done?.();
  return { length, segments, pts, d };
}

/**
 * Position och riktning (grader) vid sträckan s.
 * Riktningen mäts över ±3–4 punkter för att bli jämn.
 */
export function posAt(lut, s) {
  s = Math.max(0, Math.min(lut.length, s));
  const f = (s / lut.length) * lut.segments;
  const i = Math.min(lut.segments - 1, Math.floor(f));
  const k = f - i;
  const P = lut.pts;
  const x = P[i * 2] + (P[i * 2 + 2] - P[i * 2]) * k;
  const y = P[i * 2 + 1] + (P[i * 2 + 3] - P[i * 2 + 1]) * k;
  const a = Math.max(0, i - 3);
  const b = Math.min(lut.segments, i + 4);
  return {
    x,
    y,
    ang: toDeg(Math.atan2(P[b * 2 + 1] - P[a * 2 + 1], P[b * 2] - P[a * 2])),
  };
}

/** Sträckan till den punkt på banan som ligger närmast (x, y). */
export function nearestS(lut, x, y) {
  let best = 1e12;
  let bestIndex = 0;
  for (let i = 0; i <= lut.segments; i++) {
    const dx = lut.pts[i * 2] - x;
    const dy = lut.pts[i * 2 + 1] - y;
    const d = dx * dx + dy * dy;
    if (d < best) {
      best = d;
      bestIndex = i;
    }
  }
  return (bestIndex / lut.segments) * lut.length;
}

/** Sträckan till första punkten där test({x, y}) är sant (annars banans slut). */
export function firstS(lut, test) {
  for (let i = 0; i <= lut.segments; i++) {
    if (test({ x: lut.pts[i * 2], y: lut.pts[i * 2 + 1] })) return (i / lut.segments) * lut.length;
  }
  return lut.length;
}

/**
 * Polyline "Mx,yLx,y…" utan onödiga punkter: en punkt hoppas över när linjen ändå går
 * högst 0,1 px från den. Raka vägar blir två punkter i stället för hundratals, vilket gör
 * kartan flera gånger lättare att rita medan kameran rör sig.
 */
export function polyline(points) {
  const TOLERANCE = 0.1;
  const MAX_SKIP = 60;
  let d = 'M' + f2(points[0][0]) + ',' + f2(points[0][1]);
  let from = 0;
  const fits = (to) => {
    const [ax, ay] = points[from];
    const dx = points[to][0] - ax;
    const dy = points[to][1] - ay;
    const l = Math.hypot(dx, dy);
    if (!l) return false;
    for (let i = from + 1; i < to; i++) {
      const px = points[i][0] - ax;
      const py = points[i][1] - ay;
      if (Math.abs(px * dy - py * dx) > TOLERANCE * l) return false;
      const along = px * dx + py * dy;
      if (along < 0 || along > l * l) return false; // banan vänder
    }
    return true;
  };
  while (from < points.length - 1) {
    let to = from + 1;
    while (to + 1 < points.length && to - from < MAX_SKIP && fits(to + 1)) to++;
    d += 'L' + f2(points[to][0]) + ',' + f2(points[to][1]);
    from = to;
  }
  return d;
}

/** SVG-bana (polyline) för delen s0–s1 av banan. */
export function subPath(lut, s0, s1) {
  const i0 = Math.floor((s0 / lut.length) * lut.segments);
  const i1 = Math.ceil((s1 / lut.length) * lut.segments);
  const points = [];
  for (let i = i0; i <= i1; i++) points.push([lut.pts[i * 2], lut.pts[i * 2 + 1]]);
  return polyline(points);
}

/**
 * Sträckor [s0, s1] där banan svänger skarpt (riktningsändring > 0,2 rad
 * över ±15 punkter), utökade 90 px åt båda håll. Där blir mittlinjen heldragen.
 */
export function curveSpans(lut) {
  const STEP = 15;
  const P = lut.pts;
  const out = [];
  let current = null;
  for (let i = STEP; i <= lut.segments - STEP; i += 2) {
    const before = Math.atan2(P[i * 2 + 1] - P[(i - STEP) * 2 + 1], P[i * 2] - P[(i - STEP) * 2]);
    const after = Math.atan2(P[(i + STEP) * 2 + 1] - P[i * 2 + 1], P[(i + STEP) * 2] - P[i * 2]);
    let turn = Math.abs(after - before);
    if (turn > Math.PI) turn = 2 * Math.PI - turn;
    const s = (i / lut.segments) * lut.length;
    if (turn > 0.2) {
      if (!current) current = [s - 90, s];
      current[1] = s + 90;
    } else if (current) {
      out.push(current);
      current = null;
    }
  }
  if (current) out.push(current);
  return out.map(([a, b]) => [Math.max(0, a), Math.min(lut.length, b)]);
}
