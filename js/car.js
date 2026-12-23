/*
 * Bilen (och släpet): ritning av fordonet och placering längs vägen.
 */
import { reduceMotion, ROAD_W, VEHICLE_SCALE } from './config.js';
import { byId, clamp, smoothstep, toRad } from './util.js';
import { posAt } from './geometry.js';
import { routes } from './routes.js';
import { VEHICLES, vehicleSvg } from './vehicles.js';
import { state } from './state.js';

const carEl = byId('car');
const trailerEl = byId('trailer');

/** Ritar om det fordon man kör (och släpet om det är kopplat). */
export function renderCar() {
  state.trailerPose = null;
  const v = VEHICLES[state.driving];
  carEl.innerHTML = `<div class="beam"></div>${vehicleSvg(state.driving)}`;
  carEl.style.width = v.w + 'px';
  carEl.style.height = v.h + 'px';
  trailerEl.innerHTML = vehicleSvg('slap');
  trailerEl.style.width = VEHICLES.slap.w + 'px';
  trailerEl.style.height = VEHICLES.slap.h + 'px';
  trailerEl.hidden = !state.hitched;
}

/**
 * Vänder bilen gradvis mot önskad riktning: max 0,06 per bildruta à 60 fps. `dt` är tiden
 * sedan förra steget i sådana bildrutor, så vändningen tar lika lång tid vid 120 Hz och
 * när en bildruta tappas.
 */
export function stepHeading(dt = 1) {
  const diff = state.headingTarget - state.heading;
  const maxStep = 0.06 * dt;
  state.heading = reduceMotion()
    ? state.headingTarget
    : state.heading + clamp(diff, -maxStep, maxStep);
}

/**
 * Bilens pose vid sträckan s: bilen kör i högra körfältet (en kvarts vägbredd
 * från mitten). När den vänds (heading → 1) byter den körfält och roterar 180°.
 */
export function pose(routeKey, s, heading = state.heading) {
  const p = posAt(routes[routeKey], s);
  const e = smoothstep(heading);
  const a = toRad(p.ang);
  const laneOffset = (ROAD_W / 4) * (1 - 2 * e);
  return {
    x: p.x - Math.sin(a) * laneOffset,
    y: p.y + Math.cos(a) * laneOffset,
    rot: p.ang + 90 + 180 * e,
    ang: p.ang,
    e,
  };
}

/**
 * Placerar bil (och släp) enligt state.poseRoute/poseS. Returnerar bilens pose.
 * `dt` (bildrutor à 60 fps) styr hur fort släpet hinner ikapp.
 */
export function placeVehicle(dt = 1) {
  const p = pose(state.poseRoute, state.poseS);
  const v = VEHICLES[state.driving];
  carEl.style.transform = `translate(${p.x - v.w / 2}px,${p.y - v.h / 2}px) rotate(${p.rot}deg) scale(${VEHICLE_SCALE})`;
  if (state.hitched) {
    // släpet står en fordonslängd bakom bilen och följer efter med fördröjning
    const behind = (v.h / 2 + VEHICLES.slap.h / 2 + 4) * VEHICLE_SCALE * (1 - 2 * p.e);
    const q = pose(state.poseRoute, state.poseS - behind);
    if (!state.trailerPose || reduceMotion()) {
      state.trailerPose = { x: q.x, y: q.y, rot: q.rot };
    } else {
      const k = 1 - Math.pow(1 - 0.22, dt); // 0,22 per bildruta à 60 fps
      const tp = state.trailerPose;
      tp.x += (q.x - tp.x) * k;
      tp.y += (q.y - tp.y) * k;
      const dRot = ((((q.rot - tp.rot) % 360) + 540) % 360) - 180; // kortaste vägen runt
      tp.rot += dRot * k;
    }
    const tp = state.trailerPose;
    trailerEl.style.transform = `translate(${tp.x - VEHICLES.slap.w / 2}px,${tp.y - VEHICLES.slap.h / 2}px) rotate(${tp.rot}deg) scale(${VEHICLE_SCALE})`;
  }
  state.carPos = p;
  return p;
}
