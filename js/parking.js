/*
 * Parkeringen: ritar de parkerade fordonen och sköter fordonsbyte
 * (kör in, föraren går till nya fordonet, kör ut) och släpkoppling.
 */
import { reduceMotion, Y } from './config.js';
import { $$, byId, toDeg } from './util.js';
import { buildLut, nearestS } from './geometry.js';
import { routes, MARKS, fullSegment } from './routes.js';
import { PARKING_ORDER, VEHICLES, vehicleSvg } from './vehicles.js';
import { AISLE_Y, STALL_Y, STALL_Y_UPPER, stallRow, stallX, stallY } from './parkingLot.js';
import { placeVehicle, renderCar } from './car.js';
import { drive, teleport } from './driving.js';
import { state } from './state.js';

const lotEl = byId('parking');
const driverEl = byId('driver');
const toastEl = byId('toast');

/** Ritar etiketter, målade platsnamn och klickbara parkerade fordon. */
export function renderParking() {
  // knapparna byggs om: fokus på en av dem flyttas till samma knapp (eller rubriken) efteråt
  const focused = lotEl.contains(document.activeElement)
    ? document.activeElement.getAttribute('aria-label')
    : null;
  lotEl.innerHTML = '';
  PARKING_ORDER.forEach((id) => {
    const v = VEHICLES[id];
    const cx = stallX(id);
    const cy = stallY(id);
    const upperRow = stallRow(id) < 0;
    const inUse = id === state.driving || (id === 'slap' && state.hitched);

    // etiketter och målade namn är dekor – knapparna har egna namn
    const label = document.createElement('div');
    label.className = 'stall-label' + (inUse ? ' me' : '');
    label.setAttribute('aria-hidden', 'true');
    label.textContent = inUse ? (id === 'slap' ? 'Kopplat' : 'Du kör') : v.name;
    label.style.left = cx + 'px';
    label.style.top = (upperRow ? STALL_Y_UPPER - 110 - 34 : cy + 112) + 'px';
    lotEl.appendChild(label);

    if (inUse) {
      // tom plats: fordonets namn målat på asfalten (inte medan bilen står där)
      if (state.carInLot && id === state.driving) return;
      const paint = document.createElement('div');
      paint.className = 'paint';
      paint.setAttribute('aria-hidden', 'true');
      paint.textContent = v.name;
      paint.style.left = cx + 'px';
      paint.style.top = cy + 'px';
      lotEl.appendChild(paint);
      return;
    }

    const button = document.createElement('button');
    button.className = 'parked';
    button.title = `${v.name} – ${v.desc}`;
    button.setAttribute('aria-label', `Kör ${v.name}`);
    button.innerHTML = vehicleSvg(id);
    Object.assign(button.style, {
      left: cx - v.w / 2 + 'px',
      top: cy - v.h / 2 + 'px',
      width: v.w + 'px',
      height: v.h + 'px',
    });
    if (upperRow) button.firstElementChild.style.transform = 'rotate(180deg)';
    button.addEventListener('click', (e) => {
      e.stopPropagation();
      pick(id);
    });
    lotEl.appendChild(button);
  });
  if (focused !== null) restoreLotFocus(focused);
  $$('[data-act="unhitch"]').forEach((b) => {
    b.hidden = !state.hitched;
  });
}

/** Fokus tillbaka till knappen med samma namn, annars till parkeringskortets rubrik. */
function restoreLotFocus(label) {
  const same = [...lotEl.querySelectorAll('button')].find(
    (b) => b.getAttribute('aria-label') === label,
  );
  if (same) {
    same.focus({ preventScroll: true });
    return;
  }
  const heading = byId('t-lot');
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
}

/** Val av fordon (klick på ett parkerat fordon). */
function pick(id) {
  if (id === 'slap') {
    if (state.parkAnim || state.mode !== 'scroll') return;
    if (!state.hitched) hitchTrailer(true);
    return;
  }
  swapTo(id);
}

/* Löften kring callback-funktionerna, så att förloppen kan skrivas i ordning */
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const driveAsync = (segs, end) => new Promise((resolve) => drive(segs, end, resolve));
/** Bländar över till parkeringen (uppfylls aldrig om överbländningen inte kan starta). */
const teleportToParking = () => new Promise((resolve) => teleport('F', MARKS.parkering, resolve));

/** Förkörning ned till parkeringens infart om bilen står på Fordon-vägen. */
function approachSegments() {
  const sIn = nearestS(routes.F, 2000, Y(5150));
  return state.route === 'F' ? [['F', state.s, sIn, state.s > sIn ? 0 : undefined]] : [];
}

/** Kör ifrån infarten in längs körbanan till x = endX. */
const entryPath = (endX) =>
  `M2000,${Y(5150)} C2000,${Y(5240)} 1960,${AISLE_Y} 1880,${AISLE_Y} L${endX},${AISLE_Y}`;

/** Från körbanan ut till Fordon-vägen, där bilen hamnar vid y = Y(endY). */
const exitTail = (curveY, endY) =>
  `L1880,${AISLE_Y} C1960,${AISLE_Y} 2000,${Y(curveY)} 2000,${Y(endY)}`;

/** Byter fordon: parkera nuvarande, föraren går över, kör ut med det nya. */
async function swapTo(id) {
  if (state.mode !== 'scroll' || state.parkAnim || id === state.driving) return;
  if (state.route !== 'F') await teleportToParking();
  state.parkAnim = true;
  if (state.hitched) {
    state.hitched = false;
    renderCar();
    renderParking();
    toast('Släpet ställs tillbaka på sin plats.');
  }
  const oldX = stallX(state.driving);
  const newX = stallX(id);
  const AY = AISLE_Y;
  const oldY = stallY(state.driving);
  const newY = stallY(id);
  const oldRow = stallRow(state.driving);
  const newRow = stallRow(id);
  // in i körbanan, backa in på gamla platsen, och ut från nya platsen
  routes.pin = buildLut(entryPath(oldX - 62));
  routes.pout = buildLut(
    `M${oldX},${oldY} L${oldX},${AY + oldRow * 80} C${oldX},${AY + oldRow * 32} ${oldX - 14},${AY} ${oldX - 62},${AY}`,
  );
  routes.pex = buildLut(
    `M${newX},${newY} L${newX},${AY + newRow * 80} C${newX},${AY + newRow * 32} ${newX + 14},${AY} ${newX + 62},${AY} ${exitTail(5310, 5400)}`,
  );
  await driveAsync(
    [...approachSegments(), fullSegment('pin'), ['pout', routes.pout.length, 0, 0]],
    ['pout', 0],
  );

  state.mode = 'anim';
  state.carInLot = true;
  renderParking();
  await walkDriver([
    [oldX - 31, oldY - oldRow * 14],
    [oldX - 31, AY + oldRow * 6],
    [newX - 31, AY + newRow * 6],
    [newX - 31, newY - newRow * 14],
  ]);

  state.driving = id;
  renderCar();
  state.poseRoute = 'pex';
  state.poseS = 0;
  state.heading = state.headingTarget = 0;
  placeVehicle();
  renderParking();
  toast(`Du kör nu: ${VEHICLES[id].name}.`);
  await wait(450);

  state.carInLot = false;
  setTimeout(renderParking, 500);
  await driveAsync([fullSegment('pex')], ['F', nearestS(routes.F, 2000, Y(5400))]);
  state.parkAnim = false;
}

/** Backar fram till släpet och kopplar (attach = true) eller kopplar av. */
export async function hitchTrailer(attach = true) {
  if (state.route !== 'F') await teleportToParking();
  state.parkAnim = true;
  const trailerX = stallX('slap');
  const AY = AISLE_Y;
  const v = VEHICLES[state.driving];
  const hitchY = STALL_Y - VEHICLES.slap.h / 2 - v.h / 2 - 4; // bilens mitt när den står framför släpet
  const base = Y(5700);
  routes.pin = buildLut(entryPath(trailerX - 95));
  routes.hin = buildLut(
    `M${trailerX},${base} L${trailerX},${hitchY} C${trailerX},${AY + 8} ${trailerX - 20},${AY} ${trailerX - 95},${AY}`,
  );
  routes.hex = buildLut(
    `M${trailerX},${base} L${trailerX},${hitchY} C${trailerX},${AY + 8} ${trailerX + 20},${AY} ${trailerX + 95},${AY} ${exitTail(5330, 5420)}`,
  );
  const sHitch = base - hitchY;
  await driveAsync(
    [...approachSegments(), fullSegment('pin'), ['hin', routes.hin.length, sHitch, 0]],
    ['hin', sHitch],
  );

  state.mode = 'anim';
  await wait(350);
  state.hitched = attach;
  renderCar();
  renderParking();
  placeVehicle();
  toast(
    attach ? 'Klick! Släpet är kopplat – kör försiktigt!' : 'Släpet är avkopplat och parkerat.',
  );
  await wait(700);
  await driveAsync([['hex', sHitch, routes.hex.length]], ['F', nearestS(routes.F, 2000, Y(5420))]);
  state.parkAnim = false;
}

/** Föraren (#driver) går mellan punkterna; löftet uppfylls när den är framme. */
function walkDriver(points) {
  return new Promise((done) => {
    let i = 0;
    let x = points[0][0];
    let y = points[0][1];
    driverEl.style.transform = `translate(${x}px,${y}px)`;
    driverEl.classList.add('on');
    const speed = reduceMotion() ? 99999 : 0.16; // px/ms
    let last = null;
    // tiden räknas från första bildrutan, inte från start: annars hoppade föraren
    // de 350 ms väntan × hastigheten (~56 px) i första steget
    function step(now) {
      // bildrutans tidsstämpel ger jämna steg; långa avbrott (bakgrundsflik) begränsas
      const dt = last === null ? 0 : Math.min(now - last, 50);
      last = now;
      if (i >= points.length - 1) {
        driverEl.classList.remove('on');
        setTimeout(done, 250);
        return;
      }
      const [tx, ty] = points[i + 1];
      const dx = tx - x;
      const dy = ty - y;
      const d = Math.hypot(dx, dy);
      const move = speed * dt;
      if (d <= move) {
        x = tx;
        y = ty;
        i++;
      } else {
        x += (dx / d) * move;
        y += (dy / d) * move;
      }
      const ang = toDeg(Math.atan2(dy, dx)) + 90;
      driverEl.style.transform = `translate(${x}px,${y}px) rotate(${ang}deg)`;
      driverEl.classList.toggle('step', Math.floor(now / 180) % 2 === 0); // benen växlar var 180:e ms
      requestAnimationFrame(step);
    }
    setTimeout(() => requestAnimationFrame(step), 350);
  });
}

let toastTimer;
/** Kort meddelande längst ned. */
function toast(message) {
  toastEl.textContent = message;
  toastEl.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('on'), 2200);
}
