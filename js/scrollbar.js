/*
 * Scrollbar i fönstrets högerkant. Sidan själv scrollar aldrig (scrollen kör bilen), så
 * webbläsaren visar ingen egen. #scrollbar är därför ett smalt element med webbläsarens
 * riktiga scrollbar: läget följer bilen längs sidans väg, och drar man i den kör bilen dit.
 */
import { baseZoom, viewHeight } from './config.js';
import { byId } from './util.js';
import { routes } from './routes.js';
import { state } from './state.js';

const bar = byId('scrollbar');
const fill = bar.firstElementChild;

/** Vägarna med egen scrollsträcka. Hem är toppen av B (ringens slut räknas som 0). */
const BAR_ROUTES = ['B', 'T', 'F', 'K'];

let route = null; // vägen scrollbaren visar
let scale = 1; // scroll-px per väg-px
let rangeKey = '';
let shownTop = 0; // läget som senast sattes härifrån
let goal = null; // {route, s} dit användaren dragit; bilen kör ikapp
let dragging = false;

/** Användaren styr på annat sätt: sluta köra mot det dragna läget. */
export function cancelScrollbarGoal() {
  goal = null;
}

export function initScrollbar() {
  bar.addEventListener(
    'scroll',
    () => {
      const top = bar.scrollTop;
      // bara användarens egna drag, inte lägen som sattes i updateScrollbar
      if (!route || Math.abs(top - shownTop) < 1.5) return;
      shownTop = top;
      state.signFocus = null;
      goal = { route, s: top / scale };
    },
    { passive: true },
  );
  bar.addEventListener('pointerdown', () => {
    dragging = true;
  });
  for (const type of ['pointerup', 'pointercancel', 'blur']) {
    addEventListener(type, () => {
      dragging = false;
    });
  }
  // menyval, skyltar, karta m.m. går före ett tidigare drag
  document.addEventListener(
    'click',
    (e) => {
      if (e.target !== bar) goal = null;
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
  const key = `${current} ${Math.round(L)} ${viewHeight()} ${baseZoom()}`;
  if (key !== rangeKey) {
    // tummen blir lika stor som på en vanlig sida med samma höjd som vägen
    rangeKey = key;
    route = current;
    scale = baseZoom();
    fill.style.height = viewHeight() + Math.round(L * scale) + 'px';
  }
  if (goal || dragging) return;
  const s = state.poseRoute === 'ring' ? 0 : state.poseS;
  const top = Math.round(s * scale);
  if (top === shownTop) return;
  shownTop = top;
  bar.scrollTop = top;
}
