/*
 * Olycksscenen vid Tjänster-vägen: ett trasigt räcke som vägarbetaren lagar.
 * Själva grafiken finns i index.html (#rscene); här styrs animationen med klasser.
 */
import { IS_MOBILE, reduceMotion, VEHICLE_SCALE, Y, isCompact, isMobile } from './config.js';
import { $, $$, byId, toDeg } from './util.js';
import { VEHICLES } from './vehicles.js';

/** Scenens mittpunkt i världen. */
export const SCENE = {
  x: isMobile() ? 3780 : isCompact() ? 3920 : 4120,
  y: Y(4000),
};

/* Var vägarbetaren går efter lagningen (scenkoordinater) */
const WORKER_HOME_X = isCompact() ? 330 : 700;
const WORKER_HOME_Y = isCompact() ? 62 : -40;

const scene = byId('rscene');
const worker = byId('wk');
const bubble = byId('bubble');
const carSay = byId('carSay');
let timers = [];
let played = false;

/** Ritar kulisser (lastbil och koner), placerar scenen och kopplar klick på arbetaren. */
export function initScene() {
  $('#truckG').innerHTML = VEHICLES.montage1.svg();

  // koordinater direkt i cirklarna (inget transform per kon – färre noder att kompositera)
  const cone = (x, y) =>
    `<circle cx="${x}" cy="${y}" r="6.5" fill="#f07a1a"/><circle cx="${x}" cy="${y}" r="3.8" fill="#fff"/><circle cx="${x}" cy="${y}" r="1.8" fill="#f07a1a"/>`;
  let cones = '';
  [
    [704, 111],
    [676, 122],
    [648, 134],
    [620, 146],
  ].forEach(([x, y]) => {
    cones += cone(x, y);
  });
  for (let x = 590; x >= 130; x -= 32) cones += cone(x, 148);
  cones += cone(108, 138) + cone(86, 126);
  $('#cones').innerHTML = cones;

  // storleken (600 × 300) och arbetarens klickbarhet står i CSS
  Object.assign(scene.style, {
    left: SCENE.x - 300 + 'px',
    top: SCENE.y - 150 + 'px',
  });
  if (IS_MOBILE) {
    // mobil: scenen skalas som vägen
    Object.assign(scene.style, {
      transform: 'scale(' + VEHICLE_SCALE + ')',
      transformOrigin: '50% 50%',
    });
  }

  byId('bubPos').setAttribute(
    'transform',
    isCompact() ? 'translate(-114,-150) scale(1.4)' : 'translate(-100,-161) scale(1.5)',
  );

  worker.addEventListener('click', () => {
    if (scene.classList.contains('open')) scenePlay();
  });
}

/** Pratbubbla: två rader text, valfritt med knapp ("Laga igen"). Tom text döljer den. */
function say(line1, line2, withButton) {
  const shape = $('#bubP');
  const button = $('#bubBtn');
  const inner = $('#bubIn');
  if (!line1) {
    bubble.classList.remove('on');
    return;
  }
  $('#bt1').textContent = line1;
  $('#bt2').textContent = line2 || '';
  if (withButton) {
    shape.setAttribute(
      'd',
      'M12 0 H196 Q208 0 208 12 V88 Q208 100 196 100 H104 L84 120 L86 100 H12 Q0 100 0 88 V12 Q0 0 12 0Z',
    );
    button.style.display = '';
    inner.setAttribute('transform', 'translate(0,-36)');
  } else {
    shape.setAttribute(
      'd',
      'M12 0 H196 Q208 0 208 12 V52 Q208 64 196 64 H104 L84 84 L86 64 H12 Q0 64 0 52 V12 Q0 0 12 0Z',
    );
    button.style.display = 'none';
    inner.removeAttribute('transform');
  }
  bubble.classList.add('on');
}

/** Vrider arbetaren. */
function turn(deg, instant) {
  const body = $('#wkT');
  body.style.transition = instant ? 'none' : 'transform .45s ease';
  body.style.transform = `rotate(${deg}deg)`;
}

/** Flyttar arbetaren till (x, y) i scenen under `ms` millisekunder. */
function moveWorker(x, y, ms) {
  worker.style.transition = ms ? `transform ${ms}ms linear` : 'none';
  worker.style.transform = `translate(${x}px,${y}px)`;
}

/** Spelar upp scenen första gången man når olyckan. */
export function playSceneOnce() {
  if (played) return;
  played = true;
  setTimeout(scenePlay, 400);
}

/** Spelar upp hela lagningen från början. */
export function scenePlay() {
  timers.forEach(clearTimeout);
  timers = [];
  $$('[data-act="replay"]').forEach((b) => {
    // knappen döljs medan scenen spelas: fokus flyttas till kortets rubrik i stället för att tappas
    if (b === document.activeElement) {
      const heading = byId('t-akut');
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
    b.hidden = true;
  });
  scene.classList.remove('fix1', 'fix2', 'fix3', 'walk', 'hammer', 'shine', 'done', 'open');
  carSay.classList.remove('on');
  say('');
  moveWorker(445, 126, 0);
  turn(0, true);

  if (reduceMotion()) {
    scene.classList.add('fix1', 'fix2', 'fix3', 'done', 'open');
    moveWorker(WORKER_HOME_X, WORKER_HOME_Y, 0);
    say('Klart!', 'Vägen är öppen igen.');
    return;
  }

  // först utbrister bilen "Oj då!", sedan (efter CAR_SAY_MS) börjar arbetaren
  const CAR_SAY_MS = 2200;
  const atAbs = (ms, fn) => timers.push(setTimeout(fn, ms));
  atAbs(200, () => carSay.classList.add('on'));
  atAbs(CAR_SAY_MS, () => carSay.classList.remove('on'));

  const at = (ms, fn) => atAbs(ms + CAR_SAY_MS, fn);
  at(300, () => say('Inga problem –', 'det löser vi!'));
  at(2500, () => {
    say('');
    scene.classList.add('walk');
    moveWorker(343, 124, 1400);
  });
  at(3900, () => {
    scene.classList.remove('walk');
    scene.classList.add('hammer');
  });
  at(4500, () => scene.classList.add('fix1'));
  at(5400, () => scene.classList.add('fix2'));
  at(6300, () => scene.classList.add('fix3'));
  at(7100, () => {
    scene.classList.remove('hammer');
    scene.classList.add('shine', 'done');
    say('Klart!', 'Som nytt igen.');
  });
  at(8300, () => {
    say('');
    turn(toDeg(Math.atan2(WORKER_HOME_Y - 124, WORKER_HOME_X - 343)) - 180);
  });
  at(8800, () => {
    scene.classList.add('walk');
    moveWorker(WORKER_HOME_X, WORKER_HOME_Y, 2200);
  });
  at(11000, () => {
    scene.classList.remove('walk');
    turn(0);
  });
  at(11200, () => {
    scene.classList.add('open');
    say('Vägen är', 'öppen igen!', true);
    $$('[data-act="replay"]').forEach((b) => {
      b.hidden = false;
    });
  });
}
