/*
 * Inzoomning på kontoret i slutet av Kontakt-vägen: kameran zoomar in på
 * personkorten och bakgrunden dämpas (klasserna ofz/ofz2 på body).
 */
import {
  HEADER_H,
  baseZoom,
  OFFICE,
  OFFICE_LIT_WINDOWS,
  isCompact,
  isMobile,
  officeWindows,
} from './config.js';
import { $, $$, byId, contentLeft, contentRight } from './util.js';
import { firstS } from './geometry.js';
import { routes } from './routes.js';
import { state, officeY, officeYardY } from './state.js';

const backButton = byId('ofBack');
const driver = byId('driver');
const personCards = $$('.pcard');
const personLinks = $$('.pcard a');
const srPeople = byId('srPeople');
const signs = byId('signs');

/** Kamerans mål vid inzoomning {x, y, zoom}; räknas av layoutOfficeZoom(). */
let zoomView = null;
/** Kortbredden (avrundad) då personkortens höjd senast utjämnades. */
let cardKey = null;

/** Sträckan där bilen parkerar framför kontoret. */
export const officeParkS = () =>
  firstS(routes.K, (p) => p.x > OFFICE.roadX - 40 && p.y <= officeYardY() + 50);

/** "Tillbaka till vägen"-knappen linjerar mot logotypens vänsterkant. */
function positionBackButton() {
  const left = contentLeft();
  if (left != null) backButton.style.left = Math.max(12, left) + 'px';
}

/** Kopplar "Tillbaka"-knappen, Escape och storleksändring. */
export function initOffice() {
  backButton.addEventListener('click', () => closeOffice(true));
  addEventListener('keydown', (e) => {
    // har Escape redan stängt helskärmskartan (map.js) stannar kontoret öppet
    if (e.key === 'Escape' && state.officeOpen && !e.defaultPrevented) closeOffice(true);
  });
  addEventListener('resize', positionBackButton);
}

/** Kamerans mål vid inzoomning: {x, y, zoom}. */
export const officeView = () => zoomView;

/**
 * Inzoomat på kontoret: zoomen ska rymma personkorten. På desktop breddas korten
 * till innehållets bredd och linjerna från fönstren dras om till kortens mitt.
 * Kortens höjd beror på bredden som beror på zoomen, så beräkningen upprepas
 * tills kortbredden är stabil. Körs vid öppning och när layouten ändrats.
 */
export function layoutOfficeZoom() {
  const vw = innerWidth;
  const vh = innerHeight;
  const oy = officeY();
  // platta med högre byggnad: visa personkorten ovanför och byggnaden ned till gården
  // mobil: korten staplade ovanför byggnaden. Platta och större: zooma in som på desktop.
  const stacked = isCompact() && isMobile();
  // mobil: ramen börjar vid det översta personkortet och lämnar plats för "Tillbaka"-knappen
  const tops = personCards.filter((card) => card.offsetHeight).map((card) => card.offsetTop);
  const y0 = stacked && tops.length ? Math.min(...tops) - 10 : oy + 140;
  const backH = stacked ? 56 : 0;
  for (let round = 0; round < 10; round++) {
    let y1 = oy + 360;
    personCards.forEach((card) => {
      if (card.offsetHeight) y1 = Math.max(y1, card.offsetTop + card.offsetHeight + 10);
    });
    // aldrig mindre än grundzoomen (kameran använder den då ändå, se camera.js)
    const zoom = Math.max(
      baseZoom(),
      Math.min((vw - 40) / (stacked ? OFFICE.w : 560), (vh - HEADER_H - 40 - backH) / (y1 - y0), 3),
    );
    // får allt inte plats (smal mobil): korten överst, byggnaden får gå ut nedtill
    const fits = (y1 - y0) * zoom <= vh - HEADER_H - 40 - backH;
    const ay = HEADER_H + (vh - HEADER_H) / 2;
    zoomView = {
      x: stacked ? OFFICE.x + OFFICE.w / 2 : OFFICE.roadX,
      y: fits ? (y0 + y1) / 2 - backH / 2 / zoom : y0 + (ay - HEADER_H - 20 - backH) / zoom,
      zoom,
    };
    if (stacked || !widenCards(zoom, oy)) return;
  }
}

/**
 * Desktop: tre personkort i rad över innehållets bredd vid zoomen `zoom`.
 * @returns {boolean} true om kortbredden ändrades (höjderna utjämnades på nytt)
 */
function widenCards(zoom, oy) {
  const vw = innerWidth;
  const left = contentLeft() ?? vw * 0.11;
  const right = contentRight() ?? vw - left;
  const gap = 14 / zoom;
  const w = ((right - left) / zoom - 2 * gap) / 3;
  const x0 = OFFICE.roadX + (left - vw / 2) / zoom;
  personCards.forEach((card, i) => {
    card.style.width = w + 'px';
    card.style.left = x0 + i * (w + gap) + 'px';
  });

  // linjer från de tända fönstren ned till respektive kort
  const line = $('.ofline');
  if (line) {
    const windows = officeWindows();
    let d = '';
    OFFICE_LIT_WINDOWS.forEach((i, k) => {
      const cardCenter = x0 + k * (w + gap) + w / 2;
      d += `M${windows.center(i)} ${oy + 236}V${oy + 362}H${cardCenter}V${oy + 396} `;
    });
    line.setAttribute('d', d);
  }

  // utjämna kortens höjd bara när bredden faktiskt ändrats
  const key = Math.round(w * 10);
  if (cardKey === key) return false;
  cardKey = key;
  personCards.forEach((card) => {
    card.style.height = '';
  });
  const h = Math.max(...personCards.map((card) => card.offsetHeight));
  personCards.forEach((card) => {
    card.style.height = h + 'px';
  });
  return true;
}

export function openOffice() {
  positionBackButton();
  if (state.officeOpen) return;
  state.officeOpen = true;
  state.officeBusy = true;
  state.targetS = officeParkS();
  document.body.classList.add('ofz');
  cardKey = null;
  layoutOfficeZoom();
  // vänta tills bilen parkerat, visa sedan korten (ofz2)
  const token = ++state.officeToken;
  (function check() {
    if (token !== state.officeToken || !state.officeOpen) return;
    if (officeParkS() - state.s < 3) {
      state.officeBusy = false;
      // tangentbordsanvändare som kom från Kontakt-kortet får fokus på "Tillbaka"
      const active = document.activeElement;
      const fromContact = active?.closest?.('#c-kontakt') && active.matches(':focus-visible');
      document.body.classList.add('ofz2');
      exposePeople(true);
      if (fromContact) focusWhenVisible(token);
    } else {
      setTimeout(check, 120);
    }
  })();
}

/**
 * Fokuserar "Tillbaka" så snart den är synlig. Med reducerad rörelse blir visibility-övergången
 * 0,01 ms lång och knappen räknas som dold i samma bildruta som ofz2 sätts, så focus() missar.
 */
function focusWhenVisible(token, tries = 10) {
  if (token !== state.officeToken || !state.officeOpen) return;
  if (getComputedStyle(backButton).visibility === 'visible') {
    backButton.focus({ preventScroll: true });
  } else if (tries > 0) {
    requestAnimationFrame(() => focusWhenVisible(token, tries - 1));
  }
}

/** Stänger inzoomningen. back = true: bilen kör tillbaka till Kontakt-stoppet. */
export function closeOffice(back) {
  if (!state.officeOpen) return;
  state.officeOpen = false;
  state.officeBusy = false;
  state.officeToken++;
  driver.classList.remove('on', 'step');
  // fokus på "Tillbaka" eller ett personkort (som nu döljs) går till knappen som öppnade kontoret
  const active = document.activeElement;
  const lostFocus = active === backButton || personCards.some((card) => card.contains(active));
  document.body.classList.remove('ofz', 'ofz2');
  exposePeople(false);
  if (lostFocus) $('[data-act="visit"]')?.focus({ preventScroll: true });
  if (back === true) state.officeReturn = true;
}

/**
 * Personkorten är dolda för skärmläsare och Tab utom när kontoret visas (ofz2).
 * Under tiden döljs i stället skärmläsarlistan i Kontakt-kortet, så att numren inte läses två gånger,
 * och vägskyltarna görs inerta: de ligger mellan korten och "Tillbaka" i tabbordningen och
 * skulle annars flytta kameran bort från kontoret.
 */
function exposePeople(on) {
  // aria-hidden måste vara "true" (ett tomt värde döljer inget)
  const hide = (el, hidden) =>
    hidden ? el.setAttribute('aria-hidden', 'true') : el.removeAttribute('aria-hidden');
  personCards.forEach((card) => hide(card, !on));
  if (srPeople) hide(srPeople, on);
  if (signs) signs.inert = on;
  personLinks.forEach((link) => {
    if (on) link.removeAttribute('tabindex');
    else link.setAttribute('tabindex', '-1');
  });
}
