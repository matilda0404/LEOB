/*
 * Startpunkt för kartmotorn: initierar världen i rätt ordning, kopplar
 * inmatning (scroll, svep, tangenter, klick, fokus) och kör huvudloopen.
 *
 * OBS: ordningen på initieringen och på layoutstegen vid storleksändring är
 * densamma som i originalet – flera steg mäter DOM:en som tidigare steg har ändrat.
 */
import { IS_MOBILE, OFFICE, reduceMotion, breakpoint, START_BREAKPOINT } from './config.js';
import { byId, clamp, holdContentEdges, releaseContentEdges } from './util.js';
import { state, officeYardY } from './state.js';
import { firstS } from './geometry.js';
import { routes, ROUNDABOUT_ARMS, STOP_TARGETS, arcRoute, fullSegment, stopAt } from './routes.js';
import {
  CHOICES,
  signButtons,
  createSigns,
  alignSigns,
  rerenderSigns,
  snapSigns,
  syncPoles,
  setSignClass,
} from './signs.js';
import {
  positionCards,
  applyLaptop,
  applyDesktop,
  applyTablet,
  applyOm,
  centerOm,
  layoutPeople,
  applyZ,
  alignFordon,
  alignMobile,
  alignHomeText,
  measureCards,
  CARDS,
} from './layout.js';
import { alignLot } from './parkingLot.js';
import { initWorldSize, drawWorld } from './world.js';
import { initScene } from './scene.js';
import { placeVehicle, renderCar, stepHeading } from './car.js';
import {
  applyCam,
  arrivalWeight,
  camTarget,
  holdCarInView,
  nodeNow,
  viewport,
  updateWorldSharpness,
} from './camera.js';
import { onStop, focusStopHeading, setCurrentPage } from './stops.js';
import { PAGES, pageUrl, pageFromLocation } from './pages.js';
import {
  cancelScrollbarGoal,
  followScrollbar,
  initScrollbar,
  updateScrollbar,
} from './scrollbar.js';
import { drive, choose, goStop, contact, jumpCameraToCar } from './driving.js';
import { renderParking, hitchTrailer } from './parking.js';
import { initMap, makeMap, updateMini, isMapOpen } from './map.js';
import { initMenu } from './menu.js';

/** Personkorten; ritar om världen om kontoret flyttats (efter första ritningen). */
function relayoutPeople() {
  if (layoutPeople() && state.worldDrawn) {
    drawWorld();
    syncPoles(); // drawWorld ritar om vägarnas SVG, där stolparna ligger
  }
}

/* ================= Layout av kort och skyltar ================= */

// --z först: kortens textstorlek (och därmed höjderna som mäts nedan) beror på den
applyZ();
positionCards();
applyLaptop();
applyDesktop();
applyTablet();
applyOm();
relayoutPeople();
addEventListener('load', relayoutPeople);
alignFordon();
addEventListener('load', alignFordon);

initScene();

createSigns((key, keyboard) => {
  state.signFocus = null; // kameran följer bilen igen
  choose(key);
  // skylten döljs vid målet: tangentbordsfokus flyttas till målkortets rubrik efter körningen
  if (keyboard) state.pendingFocus = CHOICES[key].target;
});
alignSigns();
alignMobile();

initWorldSize();
snapSigns();
alignHomeText(); // vid storleksändring körs den i redrawAll (efter att vägarna ritats om)

/* ================= Karta ================= */

initMap();
initScrollbar();

/* ================= Inmatning ================= */

/** Scroll ignoreras när kartan är öppen eller en animation pågår. */
const busy = () => isMapOpen() || state.mode !== 'scroll' || state.parkAnim;

/** Scroll, svep eller piltangent: flytta målpunkten (kameran följer bilen igen). */
function scrollBy(delta) {
  state.signFocus = null;
  cancelScrollbarGoal();
  state.targetS += delta;
}

// mushjul: flyttar målpunkten längs vägen (max 160 px per händelse)
addEventListener(
  'wheel',
  (e) => {
    if (e.target.closest && e.target.closest('#mapModal')) return;
    e.preventDefault();
    if (busy()) return;
    const delta = e.deltaMode === 1 ? e.deltaY * 40 : e.deltaY; // rader → px
    scrollBy(clamp(delta, -160, 160));
  },
  { passive: false },
);

// svep på pekskärm: 2,2 px väg per px svep
const view = byId('view');
let touchY = null;
view.addEventListener(
  'touchstart',
  (e) => {
    if (e.target.closest('button,a,input,select,textarea')) {
      touchY = null;
      return;
    }
    touchY = e.touches[0].clientY;
  },
  { passive: true },
);
view.addEventListener(
  'touchmove',
  (e) => {
    if (touchY == null) return;
    e.preventDefault();
    const y = e.touches[0].clientY;
    if (!busy()) scrollBy((touchY - y) * 2.2);
    touchY = y;
  },
  { passive: false },
);
view.addEventListener('touchend', () => {
  touchY = null;
});
view.addEventListener('touchcancel', () => {
  touchY = null;
});

// tangentbord: pilar, Page Up/Down och mellanslag kör bilen
const KEY_STEP = { ArrowDown: 90, PageDown: 420, ' ': 420, ArrowUp: -90, PageUp: -420 };
addEventListener('keydown', (e) => {
  const target = e.target;
  if (!target.closest || target.closest('input,textarea,select') || busy()) return;
  // mellanslag på en knapp aktiverar knappen (formulärfält är redan undantagna ovan)
  if (e.key === ' ' && target.closest('button')) return;
  const step = KEY_STEP[e.key];
  if (step) {
    e.preventDefault();
    scrollBy(step);
  }
});

// klick (och Enter) på länkar och knappar med data-go / data-act
document.addEventListener('click', (e) => {
  const goLink = e.target.closest('[data-go]');
  if (goLink) {
    e.preventDefault();
    goStop(goLink.dataset.go);
    return;
  }
  const actEl = e.target.closest('[data-act]');
  if (!actEl) return;
  e.preventDefault();
  const act = actEl.dataset.act;
  if (act === 'kontakt') {
    contact();
  } else if (act === 'unhitch') {
    if (state.hitched && !state.parkAnim && state.mode === 'scroll') hitchTrailer(false);
  }
});

// kontaktformuläret är inte kopplat ännu
document.addEventListener('submit', (e) => {
  if (!e.target.matches('form.kform')) return;
  e.preventDefault();
  const message = e.target.querySelector('.formMsg');
  message.hidden = false;
  message.textContent = 'Formuläret är inte kopplat ännu – ring oss på 0493-108 51 så länge.';
});

/* ================= Tangentbordsfokus: kameran följer ================= */

// #view ska aldrig scrollas av webbläsaren när fokus hamnar i ett kort – kameran sköter det
view.addEventListener('scroll', () => {
  view.scrollTop = 0;
  view.scrollLeft = 0;
});

let focusCard = null; // kort som fått tangentbordsfokus och som bilen ska köra till

/** Har elementet synligt tangentbordsfokus? (inte vid musklick) */
const keyboardFocus = (el) => {
  try {
    return el.matches(':focus-visible');
  } catch {
    return true; // äldre webbläsare utan :focus-visible
  }
};

document.addEventListener('focusin', (e) => {
  const el = e.target;
  if (!el.closest || !keyboardFocus(el)) return;
  const sign = el.closest('#signs .sign');
  state.signFocus = sign ? Object.keys(signButtons).find((key) => signButtons[key] === sign) : null;
  // personkorten och parkeringen hör till stoppen Kontakt och Parkering
  const card =
    el.closest('[data-stop]') ||
    (el.closest('#parking') && byId('c-lot')) ||
    (el.closest('.pcard') && byId('c-kontakt'));
  focusCard = card || null;
});
document.addEventListener('focusout', (e) => {
  if (e.target.closest && e.target.closest('#signs .sign')) state.signFocus = null;
});

/** Kör till kortet med fokus när bilen är ledig (om kortet inte redan är aktivt). */
function followFocus() {
  if (!focusCard || state.mode !== 'scroll' || isMapOpen()) return;
  const card = focusCard;
  focusCard = null;
  if (!card.classList.contains('lit')) goStop(card.dataset.stop);
}

/* ================= Huvudloop ================= */

const carSayEl = byId('carSay');
let lastTime = 0;
let lastNode = null;
let carSayKey = null; // senaste position för bilens pratbubbla

/** Vid vägens slut eller början: kör vidare genom rondellen (eller stanna). */
/** Kontakt-vägen slutar där bilen parkerar på kontorets gård (gårdens läge beror på layouten). */
function routeEnd() {
  if (state.route !== 'K') return routes[state.route].length;
  // mobil: vägen går rakt under kontoret; bilen stannar vid byggnadens högerkant
  if (IS_MOBILE) return firstS(routes.K, (p) => p.x >= OFFICE.x + OFFICE.w);
  return firstS(routes.K, (p) => p.x > OFFICE.roadX - 40 && p.y <= officeYardY() + 60);
}

function handleRouteEnds() {
  const L = routeEnd();
  if (state.route === 'ring') {
    // ringen: scroll förbi slutet kör genom övre rondellen ned till Om-vägen
    if (state.targetS > L + 25) {
      state.nextLock = true;
      drive([fullSegment(arcRoute('RB1', 'N', 'S')), ['B', 0, 140]], ['B', 140]);
    } else {
      state.targetS = L;
      state.s = L;
    }
    return;
  }
  if (state.targetS < 0) {
    // scroll bakåt förbi vägens början
    if ((state.route === 'F' || state.route === 'T') && state.s < 2) {
      // tillbaka genom mittrondellen upp till slutet av B
      const arm = state.route === 'F' ? 'W' : 'E';
      state.targetS = 0;
      state.nextLock = true;
      drive(
        [fullSegment(arcRoute('RB2', arm, 'N')), ['B', routes.B.length, routes.B.length - 120]],
        ['B', routes.B.length - 120],
      );
    } else if ((state.route === 'B' || state.route === 'K') && state.s < 2 && state.targetS < -15) {
      // tillbaka genom övre rondellen till Hem (bilen vänd)
      state.targetS = 0;
      const arm = state.route === 'B' ? 'S' : 'E';
      state.nextLock = true;
      drive([fullSegment(arcRoute('RB1', arm, 'N'))], ['ring', routes.ring.length], () => {
        state.heading = state.headingTarget = 1;
      });
    } else {
      // B/K: lite "övertänjning" innan vändningen utlöses
      state.targetS = state.route === 'B' || state.route === 'K' ? Math.max(-40, state.targetS) : 0;
    }
  }
  if (state.targetS > L) state.targetS = L;
}

/** Scrolläge: kör till nästa väg vid vägslut och flytta bilen mot målpunkten. */
function updateScroll(dt) {
  handleRouteEnds();
  if (state.mode !== 'scroll') return;

  state.targetS = clamp(state.targetS, state.s - 350, state.s + 350);
  const prev = state.s;
  // mjuk fjäder (kritiskt dämpad): accelererar och bromsar jämnt i stället för tvärt
  if (reduceMotion()) {
    state.s = state.targetS;
    state.speed = 0;
  } else {
    const K = 0.018;
    const C = 2 * Math.sqrt(K);
    state.speed += ((state.targetS - state.s) * K - state.speed * C) * dt;
    state.speed = clamp(state.speed, -14, 14);
    state.s += state.speed * dt;
  }
  if (Math.abs(state.targetS - state.s) < 0.05 && Math.abs(state.speed) < 0.05) {
    state.s = state.targetS;
    state.speed = 0;
  }
  // backar man vänds bilen
  const velocity = state.s - prev;
  if (velocity > 0.5) state.headingTarget = 0;
  else if (velocity < -0.5) state.headingTarget = 1;
  stepHeading(dt);
  state.poseRoute = state.route;
  state.poseS = Math.max(0, state.s);
}

/** Skyltarna vid korsningen lyser och pratbubblan följer bilen. */
function updateLabels(p) {
  const node = nodeNow();
  if (node !== lastNode) {
    lastNode = node;
    for (const key in CHOICES) setSignClass(key, 'choose', CHOICES[key].node === node);
  }

  // pratbubblan följer bilen medan den visas (och placeras en sista gång när den döljs)
  const sayOn = carSayEl.classList.contains('on');
  if (sayOn || carSayKey) {
    const key = Math.round(p.x) + ',' + Math.round(p.y);
    if (key !== carSayKey) {
      carSayKey = sayOn ? key : null;
      carSayEl.style.left = p.x + 30 + 'px';
      carSayEl.style.top = p.y - 60 + 'px';
    }
  }
}

function loop(t) {
  // dt i "bildrutor à 60 fps", begränsad till 0,25–3
  const dt = lastTime ? clamp((t - lastTime) / 16.667, 0.25, 3) : 1;
  lastTime = t || 0;

  if (redrawPending && !state.parkAnim) {
    redrawPending = false;
    redrawAll();
  }
  followFocus();
  if (state.mode === 'scroll' && state.pendingGo) {
    const { id, focus } = state.pendingGo;
    state.pendingGo = null;
    goStop(id, focus);
  }
  if (state.mode === 'scroll' && !state.pendingGo && state.pendingFocus) {
    focusStopHeading(state.pendingFocus);
    state.pendingFocus = null;
  }
  if (!busy()) followScrollbar();
  if (state.mode === 'scroll') updateScroll(dt);

  const p = placeVehicle(dt);
  const stop = state.mode === 'drive' ? null : stopAt(state.route, state.s);
  if (stop !== state.curStop) {
    state.curStop = stop;
    onStop(stop);
  }

  // kameran glider mot målet (snabbare under körning och direkt efter en körning);
  // sista biten av körningen till Fordon hänger den med bilen (camera.js arrivalWeight)
  const [tx, ty, tz] = camTarget(p);
  if (
    state.camCatchUp &&
    (state.mode !== 'scroll' || (Math.abs(tx - state.cam.x) < 2 && Math.abs(ty - state.cam.y) < 2))
  )
    state.camCatchUp = false;
  const rate = state.camCatchUp ? 0.2 : state.mode === 'drive' ? 0.1 + 0.5 * arrivalWeight() : 0.05;
  const k = reduceMotion() ? 1 : 1 - Math.pow(1 - rate, dt);
  state.zoom += (tz - state.zoom) * k;
  if (Math.abs(tz - state.zoom) < 2e-4) state.zoom = tz;
  const cam = state.cam;
  cam.x += (tx - cam.x) * k;
  cam.y += (ty - cam.y) * k;
  if (Math.abs(tx - cam.x) < 0.05) cam.x = tx;
  if (Math.abs(ty - cam.y) < 0.05) cam.y = ty;
  holdCarInView(p);
  applyCam();
  updateWorldSharpness();

  updateLabels(p);
  updateMini(p);
  updateScrollbar(routeEnd());
  requestAnimationFrame(loop);
}

/* ================= Start ================= */

/** Ritar om allt som beror på layouten. */
function redrawAll() {
  alignLot();
  measureCards(); // typsnitt och kortbredder kan ha ändrat höjderna
  const redrawn = drawWorld();
  renderParking();
  snapSigns();
  alignHomeText();
  if (redrawn) makeMap();
}

alignLot();
measureCards();
renderCar();
drawWorld();
snapSigns();
alignHomeText();
state.worldDrawn = true;
renderParking();
makeMap();
/** Allt som avgör hur världen ritas: kortens rektanglar och kontorets y. */
const layoutKey = () => JSON.stringify(CARDS) + state.officeY;

// när typsnitten laddats kan kortens höjder ha ändrats – rita bara om i så fall
if (document.fonts) {
  document.fonts.ready.then(() => {
    const before = layoutKey();
    layoutPeople();
    measureCards();
    if (layoutKey() !== before) redrawAll();
  });
}

/*
 * Storleksändring: resize kan avfyras många gånger per bildruta, så layoutstegen körs
 * samlat en gång i nästa bildruta. Sidhuvudets mått läses först, innan något flyttas.
 * Världen (vägar, karta, parkering, skyltar) ritas om först när storleken slutat ändras.
 */
let resizeFrame = 0;
const RELOAD_STOP_KEY = 'leob-reload-stop';
let resizeTimer = 0;
let redrawPending = false; // storleksändring under parkeringsanimation väntar på omritning

function layoutAfterResize() {
  resizeFrame = 0;
  holdContentEdges();
  applyZ();
  applyLaptop();
  applyDesktop();
  applyTablet();
  applyOm();
  alignFordon();
  rerenderSigns();
  alignSigns();
  alignMobile();
  alignHomeText();
  syncPoles();
  // korthöjderna mäts efter att bredderna ovan satts
  centerOm();
  relayoutPeople();
  releaseContentEdges();
}

function onResize() {
  if (!resizeFrame) resizeFrame = requestAnimationFrame(layoutAfterResize);
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    // över en brytpunkt byggs världen (vägar, skyltlägen, kortbredder) annorlunda: ladda om
    if (breakpoint() !== START_BREAKPOINT) {
      // stoppet sparas så att sidan öppnas på samma plats efter omladdningen
      const id = state.curStop && (state.curStop.id === 'kontor' ? 'kontakt' : state.curStop.id);
      if (id && STOP_TARGETS[id]) sessionStorage.setItem(RELOAD_STOP_KEY, id);
      location.reload();
      return;
    }
    // i en bakgrundsflik väntar requestAnimationFrame – layouten måste vara klar före omritningen
    if (resizeFrame) {
      cancelAnimationFrame(resizeFrame);
      layoutAfterResize();
    }
    // under en parkeringsanimation ritas världen inte om (banorna används), bara skyltarna;
    // resten ritas om när animationen är klar (se loop)
    if (state.parkAnim) {
      snapSigns();
      redrawPending = true;
    } else {
      redrawAll();
    }
  }, 120);
}

addEventListener('resize', onResize);
// Safari (iOS) kan mäta sidhuvudet innan sidan laddat klart: gör layouten igen när allt laddats
addEventListener('load', onResize);
addEventListener('pageshow', (e) => {
  if (e.persisted) onResize();
});
document.fonts?.ready.then(onResize);

/*
 * Innehållets kanter (sidhuvudets padding) kan ändras först efter resize-händelsen, när
 * mediafrågorna utvärderats om – då görs samma layout om. Första anropet (vid observe) hoppas över.
 */
let headerObserved = false;
new ResizeObserver(() => {
  if (headerObserved) onResize();
  headerObserved = true;
}).observe(document.querySelector('header.top'));

viewport(); // sätter state.compact och startzoom innan första stoppet visas

/*
 * Startsida: den här HTML-filens sida (data-page). Gamla länkar som …/#kontakt pekar på
 * motsvarande sida, och adressen skrivs om till sidans egen.
 */
let startPage = document.documentElement.dataset.page || 'hem';
const legacyPage = location.hash.slice(1);
if (startPage === 'hem' && PAGES[legacyPage] && legacyPage !== 'hem') {
  startPage = legacyPage;
  history.replaceState({ page: startPage }, '', pageUrl(startPage));
}
setCurrentPage(startPage);

// startläge: stoppet före en omladdning vid brytpunkt, annars sidans eget stopp
const reloadStop = sessionStorage.getItem(RELOAD_STOP_KEY);
sessionStorage.removeItem(RELOAD_STOP_KEY);
const startStop = reloadStop && STOP_TARGETS[reloadStop] ? reloadStop : PAGES[startPage].start;
[state.route, state.s] = STOP_TARGETS[startStop]();
state.targetS = state.s;

// bakåt/framåt i webbläsaren: kör (eller blända) till den sidans stopp utan ny historikpost
addEventListener('popstate', () => {
  const page = pageFromLocation();
  setCurrentPage(page);
  goStop(PAGES[page].start);
});
state.poseRoute = state.route;
state.poseS = state.s;
jumpCameraToCar();
// allt är placerat: visa kartan (den döljs till dess för att undvika layoutskift, se layout.css)
document.body.classList.add('ready');
requestAnimationFrame(loop);

/*
 * Banorna genom rondellerna mäts upp i förväg, en i taget när webbläsaren har tid över och
 * bilen står still. Annars mäts de vid första klicket på en skylt (mätt: ~65 ms med 4× strypt
 * processor), vilket fördröjer körningens start med flera bildrutor.
 */
function warmArcRoutes() {
  const pending = [];
  for (const rb in ROUNDABOUT_ARMS) {
    for (const from of ROUNDABOUT_ARMS[rb]) {
      for (const to of ROUNDABOUT_ARMS[rb]) pending.push([rb, from, to]);
    }
  }
  // Safari saknar requestIdleCallback
  const whenIdle = window.requestIdleCallback || ((fn) => setTimeout(fn, 300));
  const next = () => {
    if (!pending.length) return;
    const still = state.mode === 'scroll' && !state.speed && !state.parkAnim;
    if (still) arcRoute(...pending.shift());
    whenIdle(next);
  };
  whenIdle(next);
}
warmArcRoutes();

/*
 * Bilderna i korten hämtas och avkodas i lugn och ro när sidan är klar, en i taget. Annars
 * laddas de först när bilen är nästan framme, mitt i scrollen, och dyker upp för sent.
 */
async function warmImages() {
  if (navigator.connection?.saveData) return;
  for (const img of document.querySelectorAll('#world img[loading="lazy"]')) {
    img.loading = 'eager';
    await img.decode().catch(() => {});
  }
}
if (document.readyState === 'complete') warmImages();
else addEventListener('load', warmImages, { once: true });

initMenu();
