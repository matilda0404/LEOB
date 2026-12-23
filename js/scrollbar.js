/*
 * Scrollbar i fönstrets högerkant. Sidan själv scrollar aldrig (scrollen kör bilen), så
 * webbläsaren visar ingen egen. #scrollbar är spåret och dess barn handtaget: läget följer
 * bilen längs sidans väg, och drar man i det kör bilen dit. Egenritad eftersom Firefox inte
 * låter sidan styra bredden på webbläsarens egen.
 */
import { baseZoom, viewHeight } from './config.js';
import { byId, clamp } from './util.js';
import { routes } from './routes.js';
import { state } from './state.js';

const bar = byId('scrollbar');
const thumb = bar.firstElementChild;
const MIN_THUMB = 48; // handtagets minsta höjd (px)

/** Vägarna med egen scrollsträcka. Hem är toppen av B (ringens slut räknas som 0). */
const BAR_ROUTES = ['B', 'T', 'F', 'K'];

let route = null; // vägen scrollbaren visar
let roadLength = 1; // vägens körbara längd
let travel = 0; // hur långt handtaget kan flyttas (px)
let rangeKey = '';
let thumbTop = -1;
let thumbHeight = 0;
let goal = null; // {route, s} dit användaren dragit; bilen kör ikapp
let dragging = false;
let grab = 0; // var i handtaget man tog tag (px från dess överkant)

function setThumb(top) {
  if (top === thumbTop) return;
  thumbTop = top;
  thumb.style.transform = `translateY(${top}px)`;
}

/** Flyttar handtaget till pekaren och skickar bilen dit. */
function dragTo(y) {
  if (!route || travel <= 0) return;
  const top = clamp(y - grab, 0, travel);
  setThumb(top);
  state.signFocus = null;
  goal = { route, s: (top / travel) * roadLength };
}

/** Användaren styr på annat sätt: sluta köra mot det dragna läget. */
export function cancelScrollbarGoal() {
  goal = null;
}

export function initScrollbar() {
  bar.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault(); // ingen textmarkering medan man drar
    bar.setPointerCapture(e.pointerId);
    dragging = true;
    bar.classList.add('dragging');
    // klick i spåret: handtagets mitt hamnar vid pekaren
    const onThumb = e.clientY >= thumbTop && e.clientY <= thumbTop + thumbHeight;
    grab = onThumb ? e.clientY - thumbTop : thumbHeight / 2;
    if (!onThumb) dragTo(e.clientY);
  });
  bar.addEventListener('pointermove', (e) => {
    if (dragging) dragTo(e.clientY);
  });
  bar.addEventListener('lostpointercapture', () => {
    dragging = false;
    bar.classList.remove('dragging');
  });
  // menyval, skyltar, karta m.m. går före ett tidigare drag
  document.addEventListener(
    'click',
    (e) => {
      if (!bar.contains(e.target)) goal = null;
    },
    true,
  );
}

/** Flyttar bilens målpunkt mot det dragna läget. Körs varje bildruta i scrolläge. */
export function followScrollbar() {
  if (!goal) return;
  if (state.route === 'ring' && goal.route === 'B') {
    // Hem: förbi ringens slut startar körningen genom rondellen ned till B
    if (goal.s > 20) state.targetS = routes.ring.length + 30;
    else if (!dragging) goal = null;
    return;
  }
  if (state.route !== goal.route) {
    goal = null;
    return;
  }
  // högst upp på Hem-sidan: hela vägen tillbaka genom rondellen
  if (goal.route === 'B' && goal.s < 2) {
    state.targetS = -20;
    return;
  }
  state.targetS = goal.s;
  if (!dragging && Math.abs(state.s - goal.s) < 2) goal = null;
}

/** Visar bilens läge i scrollbaren. `length` är vägens körbara längd. */
export function updateScrollbar(length) {
  const current = state.poseRoute === 'ring' ? 'B' : state.poseRoute;
  if (!BAR_ROUTES.includes(current)) return; // båge genom en rondell eller parkering
  const L = state.route === current ? length : routes[current].length;
  const vh = viewHeight();
  const key = `${current} ${Math.round(L)} ${vh} ${baseZoom()}`;
  if (key !== rangeKey) {
    // handtaget blir lika stort som på en vanlig sida med samma höjd som vägen
    rangeKey = key;
    route = current;
    roadLength = L;
    thumbHeight = Math.round(Math.max(MIN_THUMB, (vh * vh) / (vh + L * baseZoom())));
    travel = vh - thumbHeight;
    thumb.style.height = thumbHeight + 'px';
  }
  if (goal || dragging) return;
  const s = state.poseRoute === 'ring' ? 0 : state.poseS;
  setThumb(Math.round(clamp(s / L, 0, 1) * travel));
}
