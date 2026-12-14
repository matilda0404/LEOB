/*
 * Automatisk körning mellan vägar (genom rondeller), val vid skyltar,
 * överbländning ("teleport") och genvägar till stopp från menyn/kartan.
 */
import { reduceMotion } from './config.js';
import { byId } from './util.js';
import { routes, MARKS, STOP_TARGETS, arcRoute, fullSegment, stopAt } from './routes.js';
import { CHOICES } from './signs.js';
import { placeVehicle, stepHeading } from './car.js';
import { applyCam, camTarget } from './camera.js';
import { onStop, focusStopHeading } from './stops.js';
import { state } from './state.js';

const fade = byId('fade');

/** Mjuk start och inbromsning. */
const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

/**
 * Kör bilen automatiskt genom en serie segment.
 * @param segs  [[väg, från-s, till-s, (riktning 0/1)], …]
 * @param end   [väg, s] där bilen hamnar i scrolläge efteråt
 * @param after anropas när körningen är klar
 */
export function drive(segs, end, after) {
  state.mode = 'drive';
  state.hLock = state.nextLock;
  state.nextLock = false;
  const lengths = segs.map((seg) => Math.abs(seg[2] - seg[1]));
  const total = lengths.reduce((a, b) => a + b, 0) || 1;
  // 0,7 px/ms, men minst 1,2 s och högst 8 s
  const duration = reduceMotion() ? 1 : Math.min(8000, Math.max(1200, total / 0.7));
  const t0 = performance.now();
  let last = t0;

  function step(now) {
    // dt i bildrutor à 60 fps (som i main.js), för vändningen
    const dt = Math.min(3, Math.max(0, now - last) / 16.667);
    last = now;
    const u = Math.min(1, (now - t0) / duration);
    const d = easeInOut(u) * total;
    // vilket segment sträckan d hamnar i
    let acc = 0;
    let i = 0;
    while (i < segs.length - 1 && acc + lengths[i] < d) {
      acc += lengths[i];
      i++;
    }
    const [routeKey, from, to] = segs[i];
    const f = lengths[i] ? (d - acc) / lengths[i] : 1;
    if (segs[i][3] !== undefined) state.headingTarget = segs[i][3];
    else if (lengths[i] > 0) state.headingTarget = to < from ? 1 : 0; // baklänges längs banan = vänd bil
    stepHeading(dt);
    state.poseRoute = routeKey;
    state.poseS = from + (to - from) * Math.min(1, f);
    if (u < 1) {
      requestAnimationFrame(step);
    } else {
      state.route = end[0];
      state.s = state.targetS = end[1];
      state.speed = 0;
      state.poseRoute = state.route;
      state.poseS = state.s;
      state.mode = 'scroll';
      state.camCatchUp = true; // kortet ska synas direkt, inte glida in långsamt
      if (after) after();
    }
  }
  requestAnimationFrame(step);
}

/** Startpunkter när bilen inte står vid korsningen: [väg, s] vid korsningen. */
const NODE_START = {
  RB1: () => ['ring', routes.ring.length],
  RB2: () => ['B', routes.B.length],
  RB3: () => ['F', routes.F.length],
  J4: () => ['T', routes.T.length],
  Kend: () => ['K', routes.K.length],
};

/**
 * Hur bilen tar sig till korsningen `node` från där den står:
 * förkörning längs nuvarande väg + vilken arm den kommer in från.
 * null om korsningen inte kan nås direkt.
 */
function pathTo(node) {
  const { route, s } = state;
  if (node === 'RB1') {
    if (route === 'ring') return { pre: [], arm: 'N' };
    if (route === 'B') return { pre: [['B', s, 0]], arm: 'S' };
    if (route === 'K') return { pre: [['K', s, 0]], arm: 'E' };
  }
  if (node === 'RB2') {
    if (route === 'B') return { pre: [['B', s, routes.B.length]], arm: 'N' };
    if (route === 'F') return { pre: [['F', s, 0]], arm: 'W' };
    if (route === 'T') return { pre: [['T', s, 0]], arm: 'E' };
  }
  if (node === 'RB3' && route === 'F') return { pre: [['F', s, routes.F.length]], arm: 'N' };
  if (node === 'J4' && route === 'T') return { pre: [['T', s, routes.T.length]] };
  if (node === 'Kend' && route === 'K') return { pre: [['K', s, routes.K.length]] };
  return null;
}

/** Klick på en skylt: kör dit (eller blända över till korsningen först). */
export function choose(key) {
  if (state.mode !== 'scroll') return;
  const choice = CHOICES[key];
  const path = pathTo(choice.node);
  if (path) {
    drive([...path.pre, ...choice.segs(path.arm)], choice.end());
  } else {
    const [routeKey, s] = NODE_START[choice.node]();
    teleport(routeKey, s, () => drive(choice.segs('N'), choice.end()));
  }
}

/** Bländar ned, flyttar bilen och kameran direkt till (väg, s) och bländar upp. */
export function teleport(routeKey, s, after) {
  if (state.mode !== 'scroll' || state.officeBusy) return;
  state.mode = 'tele';
  fade.style.opacity = 1;
  setTimeout(
    () => {
      state.route = routeKey;
      state.s = state.targetS = s;
      state.speed = 0;
      state.poseRoute = routeKey;
      state.poseS = s;
      state.heading = state.headingTarget = 0;
      state.trailerPose = null; // släpet följer med direkt i stället för att glida över kartan
      jumpCameraToCar();
      fade.style.opacity = 0;
      // läget förblir 'tele' tills efterföljande steg körts – annars hinner ett nytt val krocka
      if (after) {
        setTimeout(() => {
          state.mode = 'scroll';
          after();
        }, 200);
      } else {
        state.mode = 'scroll';
      }
    },
    reduceMotion() ? 0 : 260,
  );
}

/** Placerar bilen, uppdaterar stopp och sätter kameran direkt (utan glidning). */
export function jumpCameraToCar() {
  const p = placeVehicle();
  state.curStop = stopAt(state.route, state.s);
  onStop(state.curStop);
  const [tx, ty, tz] = camTarget(p);
  state.cam.x = tx;
  state.cam.y = ty;
  state.zoom = tz;
  applyCam();
}

/** Gå till ett stopp (meny, karta, data-go-länkar). */
export function goStop(id, focus = false) {
  if (state.mode !== 'scroll' || state.officeBusy) {
    // pågår en körning, överbländning eller inzoomning: valet görs när bilen är ledig (main.js loop)
    state.pendingGo = { id, focus };
    return;
  }
  if (focus) focusStopHeading(id);
  if (id === 'kontakt') {
    contact();
    return;
  }
  const [routeKey, s] = STOP_TARGETS[id]();
  if (id === 'hem' && state.route === 'B') {
    teleport('ring', routes.ring.length);
    return;
  }
  // samma väg: scrolla dit i stället för att blända
  if (state.route === routeKey && routeKey !== 'ring') {
    state.targetS = s + 20;
    return;
  }
  teleport(routeKey, routeKey === 'ring' ? s : s + 20);
}

/** "Scrolla för att köra"-knappen: kör från Hem till Om oss. */
export function driveStart() {
  if (state.mode !== 'scroll') return;
  const sOm = STOP_TARGETS.om()[1] + 20;
  if (state.route === 'ring') {
    state.nextLock = true;
    drive([fullSegment(arcRoute('RB1', 'N', 'S')), ['B', 0, sOm]], ['B', sOm]);
  } else if (state.route === 'B') {
    state.targetS = sOm;
  } else {
    goStop('om');
  }
}

/** Till kontaktsidan: kör via skylten om bilen är nära, annars blända över. */
export function contact() {
  if (state.mode !== 'scroll') return;
  if (state.route === 'K') {
    state.targetS = MARKS.kontakt;
    return;
  }
  if (state.route === 'ring' || (state.route === 'B' && state.s < 900)) {
    choose('K');
    return;
  }
  teleport('K', MARKS.kontakt);
}

/**
 * "Hitta kontaktuppgifter": kör fram till kontoret och zooma in. Från andra
 * vägar bländas bilen först över till Kontakt-stoppet. Pågår en körning eller
 * överbländning gäller valet om den slutar på Kontakt-vägen.
 */
export function visitOffice() {
  if (state.officeOpen || state.officeBusy) return;
  if (state.mode === 'scroll' && state.route !== 'K') {
    teleport('K', MARKS.kontakt, () => {
      state.officeReturn = false;
      state.officeAuto = true;
    });
    return;
  }
  state.officeReturn = false;
  state.officeAuto = true;
}
