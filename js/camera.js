/*
 * Kameran: räknar ut var den ska titta (målpunkt och zoom) och flyttar världen.
 * I scrolläge är kameran vågrätt låst per "sida" och följer bilen lodrätt så
 * att aktuellt kort syns. Under automatisk körning tittar den framåt längs vägen.
 */
import {
  HEADER_H,
  MOBILE_AKUT_X,
  MOBILE_TJANSTER_X,
  OFFICE,
  ROAD_W,
  WORLD_W,
  WORLD_H,
  Y,
  baseZoom,
  heroCamX,
  homeCamX,
  isCompact,
  isDesktop,
  isLow,
  isMobile,
  viewHeight,
  viewWidth,
} from './config.js';
import { byId, clamp, toRad } from './util.js';
import { routes, stopAt } from './routes.js';
import { pose } from './car.js';
import { CHOICES } from './signs.js';
import {
  CARDS,
  desktopLock,
  lowAkutLock,
  lowKontaktLock,
  mobileHome,
  mobileKontaktLock,
} from './layout.js';
import { LOT } from './parkingLot.js';
import { SCENE } from './scene.js';
import { state, officeY } from './state.js';

const world = byId('world');

/** Fönstrets mått, zoom och skärmpunkten (ax, ay) som kameran centrerar på (mitten under sidhuvudet). */
export function viewport() {
  const vw = viewWidth();
  const vh = viewHeight();
  state.compact = isCompact();
  if (state.zoom == null) state.zoom = baseZoom();
  return { vw, vh, z: state.zoom, ax: vw / 2, ay: HEADER_H + (vh - HEADER_H) / 2, visH: vh };
}

/** Vägslut → korsning. */
const END_NODE = { B: 'RB2', F: 'RB3', T: 'J4', K: 'Kend', ring: 'RB1' };

/** Korsningen bilen står vid (inom 60 px från vägens slut), annars null. */
export function nodeNow() {
  if (state.mode !== 'scroll') return null;
  if (routes[state.route].length - state.s > 60) return null;
  return END_NODE[state.route] || null;
}

const rect = (x, y, w, h) => ({ x, y, w, h });

/** Kort som hör till respektive stopp (stopp som har ett eget fall listas inte). */
const STOP_CARD = { om: 'c-om', utland: 'c-utland', tjanster: 'c-tjanster', fordon: 'c-fordon' };

/** Rektanglar (världskoordinater) som kameran ska försöka visa just nu. */
function focusRects() {
  const card = (id) => {
    const [x, y, w, h] = CARDS[id];
    return rect(x, y, w, h);
  };
  if (state.parkAnim) return [LOT, rect(1880, Y(5200), 180, 220)];
  const node = nodeNow();
  if (node === 'RB2') return [CHOICES.R2F.rect, CHOICES.R2T.rect];
  if (node === 'RB3') return [CHOICES.R3S.rect, CHOICES.R3T.rect];
  if (node === 'J4') return [CHOICES.J4F.rect];
  if (!state.curStop) return null;
  switch (viewStop()) {
    case 'hem': {
      if (state.route === 'B') return null;
      const [hx, , hw, hh] = CARDS['c-hem'];
      return [
        isMobile()
          ? { ...rect(hx, 1100 - mobileHome.shift, hw, hh), top: CARDS['c-hem'][1] }
          : card('c-hem'),
        CHOICES.K.rect,
      ];
    }
    case 'akut':
      return state.compact
        ? [card('c-akut'), rect(SCENE.x - 300, SCENE.y - 150, 700, 240)]
        : [card('c-akut'), rect(SCENE.x - 300, SCENE.y - 150, 1000, 400)];
    case 'parkering':
      return [LOT];
    case 'kontakt':
      if (isLow()) return [card('c-kontakt')];
      if (isMobile()) {
        // kameran räknas från kortets grundläge och flyttas sedan upp lika mycket (camTarget)
        // kortet, byggnaden och vägen under; kortets överkant hålls under minikartan
        // så långt utrymmet räcker (vägen går före)
        const [kx, ky, kw] = CARDS['c-kontakt'];
        const z = baseZoom();
        const spare = innerHeight - HEADER_H - 28 - (MOBILE_ROAD_BOTTOM - ky) * z;
        const top = ky - clamp(spare, 0, MINIMAP_CLEARANCE) / z;
        return [{ ...rect(kx, top, kw, MOBILE_ROAD_BOTTOM - top), top }];
      }
      // laptop/desktop: kontaktkortet, personkorten och byggnaden ned till gården
      return state.compact
        ? [card('c-kontakt')]
        : [card('c-kontakt'), rect(OFFICE.x, peopleTop(), OFFICE.w, officeY() + 250 - peopleTop())];
    case 'kontor':
      return [rect(OFFICE.x, peopleTop() - 20, OFFICE.w, 1660 - peopleTop())];
    default:
      return [card(STOP_CARD[state.curStop.id])];
  }
}

/** Mobil: utrymme ovanför kontaktkortet för minikartan (skärm-px under menyn). */
const MINIMAP_CLEARANCE = 84;
/** Mobil: Kontakt-vägens nederkant (vägräcket) under kontoret. */
const MOBILE_ROAD_BOTTOM = 1475;

/** Stoppet som avgör vyn: på mobil/platta (personerna i kontaktkortet) visar gården samma vy som Kontakt. */
const viewStop = () =>
  state.curStop.id === 'kontor' && state.peopleTop == null ? 'kontakt' : state.curStop.id;

/** Överkanten på det som ska synas ovanför kontoret: personkorten (laptop/desktop) eller taket. */
const peopleTop = () => state.peopleTop ?? officeY();

/** Kamerans vågräta låsning per sida: [hem, fordon, tjänster, kontakt]. */
function lockPositions() {
  const home = homeCamX();
  const hero = heroCamX();
  if (state.compact) {
    return {
      home,
      hero,
      fordon: 1700,
      akut: isLow() ? lowAkutLock() : null,
      tjanster: isMobile() ? MOBILE_TJANSTER_X : 4200,
      kontakt: isLow() ? lowKontaktLock() : isMobile() ? mobileKontaktLock() : 4016,
    };
  }
  if (!isDesktop()) return { home, hero, fordon: 1553, tjanster: 4016, kontakt: 4100 };
  return { home, hero, fordon: 1553, tjanster: 4016, kontakt: desktopLock.kontakt };
}

/** Vilken låsning som gäller vid respektive korsning. */
const NODE_LOCK = { RB1: 'hero', RB2: 'home', RB3: 'fordon', J4: 'tjanster', Kend: 'kontakt' };

/** Hem-sidans låsning: hero-läget i första vyn, mjukt över till home medan bilen kör nedåt. */
const HERO_END = 1650;
const HOME_START = 2150;
const homeLockX = (lock, p) =>
  lock.hero + (lock.home - lock.hero) * clamp((p.y - HERO_END) / (HOME_START - HERO_END), 0, 1);

/** Vågrät kameraposition för bilens läge p. */
function lockedX(lock, p) {
  const node = nodeNow();
  if (node) return lock[NODE_LOCK[node]];
  if (p.x >= 3112 && p.y < 2500) return lock.kontakt;
  if (p.y < Y(3975) && p.x < 3112) return homeLockX(lock, p);
  if (p.x < 2780) return lock.fordon;
  if (isLow()) {
    // från olyckan (kortet bredvid pratbubblan) mjukt över till Tjänster ned genom svängen
    const down = clamp((p.y - Y(4060)) / 340, 0, 1);
    return lock.akut + (lock.tjanster - lock.akut) * down;
  }
  if (isMobile()) return p.x < 4150 && p.y < Y(4100) ? MOBILE_AKUT_X : MOBILE_TJANSTER_X;
  return lock.tjanster;
}

/** Ytterkanterna (x0, y0, x1, y1) som rymmer bilen (±110) och alla rektanglar (+16 marginal). */
function frameBounds(p, rects) {
  let x0 = p.x - 110;
  let y0 = p.y - 110;
  let x1 = p.x + 110;
  let y1 = p.y + 110;
  for (const r of rects) {
    x0 = Math.min(x0, r.x - 16);
    y0 = Math.min(y0, r.y - 16);
    x1 = Math.max(x1, r.x + r.w + 16);
    y1 = Math.max(y1, r.y + r.h + 16);
  }
  return { x0, y0, x1, y1 };
}

/** Scrolläge: kamerans y – rymmer bil och fokusrektanglar om det går. */
function scrollTargetY(v, bz, p, rects) {
  if (!rects) return clampCam(v, p.x, p.y, p)[1];
  const margin = state.compact ? 14 : 24; // samma marginal upptill och nedtill
  const availH = (v.vh - HEADER_H) / bz - (margin + margin) / bz;
  const { y0, y1 } = frameBounds(p, rects);
  const first = rects[0];
  // rektangelns överkant under sidhuvudet (top: kortets verkliga överkant när ramen är förskjuten)
  const cyTop = (first.top ?? first.y) - (HEADER_H + margin - v.ay) / bz;
  if (y1 - y0 <= availH) {
    const center = (y0 + y1) / 2;
    return state.compact ? Math.min(center, cyTop) : center;
  }
  // får inte plats: sikta på första rektangeln men håll bilen i bild
  const limit = Math.max(0, availH / 2 - 130 / bz);
  const cy = clamp(first.y + first.h / 2, p.y - limit, p.y + limit);
  // mobil/platta: kortets överkant (rubriken) går före bilen när allt inte får plats
  if (state.compact) return Math.min(cy, cyTop);
  const carMin = p.y - (v.vh - 40 - v.ay) / bz; // bilen minst 40 px ovanför nederkanten
  return Math.max(cyTop, carMin);
}

/** Mobil/platta under körning: fast zoom, sidan ska rymmas i bildrutan. */
function compactTarget(v, bz, p, rects) {
  const { x0, y0, x1, y1 } = frameBounds(p, rects);
  const marginX = 8;
  const marginY = 14;
  const availW = v.vw / bz - (2 * marginX) / bz;
  const availH = (v.vh - HEADER_H) / bz - (marginY + marginY) / bz;
  let cx = (x0 + x1) / 2;
  let cy = (y0 + y1) / 2;
  if (x1 - x0 > availW || y1 - y0 > availH) {
    // får inte plats: håll första rektangeln i bild, förskjut så mycket det går mot resten
    const first = rects[0];
    const qx = first.x + first.w / 2;
    const qy = first.y + first.h / 2;
    const hx = Math.max(0, availW / 2 - first.w / 2);
    const hy = Math.max(0, availH / 2 - first.h / 2);
    cx = qx + clamp((x0 + x1) / 2 - qx, -hx, hx);
    cy = qy + clamp((y0 + y1) / 2 - qy, -hy, hy);
    // högre än bilden (t.ex. liggande mobil): kortets överkant – rubriken – under sidhuvudet
    cy = Math.min(cy, first.y - (HEADER_H + marginY - v.ay) / bz);
  }
  return [cx, cy, bz];
}

/**
 * Kamerans mål [x, y, zoom] för bilens pose p. Sista biten av en körning till Fordon följer
 * kameran bilen, så att vyn står rätt när bilen stannar (ingen glidning i efterhand).
 */
export function camTarget(p) {
  const base = baseTarget(p);
  const w = arrivalWeight();
  if (!w) return base;
  const end = arrivalTarget();
  const tx = end.cam[0] + (p.x - end.p.x);
  const ty = end.cam[1] + (p.y - end.p.y);
  return [base[0] + (tx - base[0]) * w, base[1] + (ty - base[1]) * w, base[2]];
}

/** Vägar där kameran landar med bilen (bara Fordon; på övriga glider den in till kortet). */
const LANDING_ROUTES = ['F'];

/**
 * Hur mycket kameran följer bilen mot slutvyn (0–1): 0 tidigt i körningen, tonas in under
 * näst sista segmentet (rondellbågen) och är 1 på sista vägen. Gäller bara vägarna i LANDING_ROUTES
 * och inte parkeringen.
 */
export function arrivalWeight() {
  const info = state.driveInfo;
  if (!info || state.mode !== 'drive' || state.parkAnim) return 0;
  if (!LANDING_ROUTES.includes(info.end[0])) return 0;
  const last = info.segs.length - 1;
  if (info.i < last - 1) return 0;
  return last > 0 && info.i === last ? 1 : info.f;
}

/** Kamerans mål när bilen står vid körningens slut, och bilens läge där. */
function arrivalTarget() {
  const info = state.driveInfo;
  const key = `${viewWidth()}x${viewHeight()} ${JSON.stringify(CARDS)}`;
  if (info.cache?.key === key) return info.cache;
  const [route, s] = info.end;
  const [lastRoute, from, to, heading = to < from ? 1 : 0] = info.segs[info.segs.length - 1];
  const p = pose(lastRoute, to, heading);
  const { route: r, s: s0, mode, curStop, signFocus } = state;
  // räkna ut vyn som om bilen redan stod där (skylten man klickade på har fokus: bortse från den)
  Object.assign(state, { route, s, mode: 'scroll', curStop: stopAt(route, s), signFocus: null });
  const cam = baseTarget(p);
  Object.assign(state, { route: r, s: s0, mode, curStop, signFocus });
  info.cache = { key, cam, p };
  return info.cache;
}

/** Kamerans mål utan hänsyn till var körningen slutar. */
function baseTarget(p) {
  const v = viewport();
  const bz = baseZoom();
  const rects = state.parkAnim || state.mode !== 'drive' ? focusRects() : null;
  const lock = lockPositions();

  // en skylt har tangentbordsfokus: visa den (korsningens låsta x, skyltens höjd)
  if (state.signFocus && state.mode === 'scroll') {
    const choice = CHOICES[state.signFocus];
    return [lock[NODE_LOCK[choice.node]], choice.rect.y + choice.rect.h / 2, bz];
  }

  if (state.mode === 'scroll' || state.parkAnim) {
    // skärmen låser sig vågrätt per sida och följer bara lodrätt
    // låsningen gäller sidan, men bilen får aldrig hamna utanför bild (t.ex. vid backning)
    // (mobil: korten linjeras mot låsningen och vägarna är byggda för den – ingen justering där)
    const halfW = Math.max(0, (v.vw / 2 - 70) / bz);
    const lx = lockedX(lock, p);
    const tx = isMobile() ? lx : clamp(lx, p.x - halfW, p.x + halfW);
    const ty = scrollTargetY(v, bz, p, rects);
    return state.parkAnim ? [tx, ty, bz] : [...keepCarInView(v, tx, ty, p, bz), bz];
  }

  if (state.mode === 'drive' && state.hLock) {
    // låst vågrätt under körningen, tittar lite framåt i höjdled
    const a = toRad(p.ang);
    const ahead = 1 - 2 * p.e;
    return [homeLockX(lock, p), clampCam(v, p.x, p.y + Math.sin(a) * 120 * ahead, p)[1], bz];
  }

  if (rects && state.compact) {
    const target = compactTarget(v, bz, p, rects);
    return target;
  }

  // fri körning: titta 120 px framåt i färdriktningen
  const ahead = 1 - 2 * p.e;
  const a = toRad(p.ang);
  const [tx, ty] = clampCam(v, p.x + Math.cos(a) * 120 * ahead, p.y + Math.sin(a) * 120 * ahead, p);
  return [tx, ty, bz];
}

/** Kamerapunkten (x, y) begränsad så att bilden inte går utanför världens kanter. */
function clampToWorld(v, x, y) {
  const mx = v.vw / 2 / v.z;
  const my = v.ay / v.z;
  const my2 = (v.vh - v.ay) / v.z;
  // mobil: kontaktkortet står nära världens överkant, så kameran får gå förbi kanten där
  const over = isMobile() && state.curStop && viewStop() === 'kontakt' ? 400 : 40;
  return [clamp(x, mx, WORLD_W - mx), clamp(y, my - over, WORLD_H - my2 + 40)];
}

/** Håller bilen inom en säker zon i bild och kameran innanför världens kanter. */
function clampCam(v, tx, ty, p) {
  const halfW = (v.vw / 2 - 120) / v.z;
  const up = (v.ay - HEADER_H - 100) / v.z;
  const down = (v.visH - v.ay - 110) / v.z;
  if (p.x - tx > halfW) tx = p.x - halfW;
  if (tx - p.x > halfW) tx = p.x + halfW;
  if (p.y - ty > down) ty = p.y - down;
  if (ty - p.y > up) ty = p.y + up;
  return clampToWorld(v, tx, ty);
}

/** Bilens halva längd och bredd i världen (skalar med vägen). */
const CAR_HALF_L = ROAD_W * 0.42;
const CAR_HALF_W = ROAD_W * 0.22;

/**
 * Kamerapunkten (x, y) flyttad så lite som krävs för att hela bilen ska synas under
 * sidhuvudet. Går före kortens lägen: bilen ska alltid vara i bild.
 */
function keepCarInView(v, x, y, p, z) {
  const a = toRad(p.ang);
  const cos = Math.abs(Math.cos(a));
  const sin = Math.abs(Math.sin(a));
  const hx = (cos * CAR_HALF_L + sin * CAR_HALF_W) * z + 4;
  const hy = (sin * CAR_HALF_L + cos * CAR_HALF_W) * z + 8;
  const halfW = Math.max(0, v.vw / 2 - hx) / z;
  const up = Math.max(0, v.ay - HEADER_H - hy) / z;
  const down = Math.max(0, v.vh - v.ay - hy) / z;
  return [clamp(x, p.x - halfW, p.x + halfW), clamp(y, p.y - down, p.y + up)];
}

/**
 * Kameran glider mjukt efter målet och kan därför släpa efter bilen vid snabb scroll:
 * håll bilen i bild även då. Gäller inte parkeringen eller när en skylt har fokus.
 */
export function holdCarInView(p) {
  if (state.parkAnim || state.signFocus || (state.mode !== 'scroll' && state.mode !== 'drive'))
    return;
  const cam = state.cam;
  [cam.x, cam.y] = keepCarInView(viewport(), cam.x, cam.y, p, state.zoom);
}

/** Flyttar och skalar världen så att state.cam hamnar i skärmens fokuspunkt. */
export function applyCam() {
  const v = viewport();
  const cam = state.cam;
  [cam.x, cam.y] = clampToWorld(v, cam.x, cam.y);
  world.style.transform = `translate(${v.ax - cam.x * v.z}px,${v.ay - cam.y * v.z}px) scale(${v.z})`;
}

/*
 * Skarp text efter zoomändring. #world är normalt ett eget lager (will-change: transform) som
 * rastras i den zoom det skapades i. Rör sig kameran utan lager måste hela världen målas om
 * varje bildruta (~1 fps), så när kameran stannat efter en zoomändring görs lagret om
 * (en bildruta utan lager) så att det rastras i den nya zoomen.
 */
let worldSharp = false;
let rescalePending = false;
let rescaleFrame = false;
let lastCam = '';

function setWorldSharp(on) {
  if (on === worldSharp) return;
  worldSharp = on;
  world.classList.toggle('sharp', on);
}

/** Anropas varje bildruta efter applyCam(). */
export function updateWorldSharpness() {
  // kameran står still om den inte flyttats sedan förra bildrutan
  const camKey = `${state.cam.x},${state.cam.y},${state.zoom}`;
  const settled = camKey === lastCam;
  lastCam = camKey;
  if (worldSharp) {
    // lagret skapas nu i aktuell zoom – efter en omskalningsbildruta behövs inget mer
    rescalePending = !rescaleFrame;
    rescaleFrame = false;
    setWorldSharp(false);
    return;
  }
  if (rescalePending && settled) {
    rescalePending = false;
    rescaleFrame = true;
    setWorldSharp(true);
  }
}
