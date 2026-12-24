/*
 * Byte av stopp (sida): markerar aktivt kort och menyval, meddelar skärmläsare
 * var bilen är och startar olycksscenen första gången.
 */
import { $, $$ } from './util.js';
import { HEADER_H, isCompact, viewHeight } from './config.js';
import { playSceneOnce } from './scene.js';
import { CHOICES, signButtons, setSignClass } from './signs.js';
import { PAGES, pageUrl } from './pages.js';

/** Stoppens namn: läses upp för skärmläsare ("Du är vid: …"). */
export const STOP_NAMES = {
  hem: { name: 'Hem' },
  om: { name: 'Om LEOB' },
  utland: { name: 'Sverige och utlandet' },
  akut: { name: 'Olycka' },
  tjanster: { name: 'Tjänster' },
  fordon: { name: 'Fordon' },
  parkering: { name: 'Parkering' },
  kontakt: { name: 'Kontakt' },
  kontor: { name: 'Kontoret' },
};

/** Fokus till rubriken i stoppets kort, utan scroll (rubriken blir fokuserbar från JS). */
export function focusStopHeading(id) {
  const heading = $(`[data-stop="${id}"] :is(h1, h2)`);
  if (!heading) return;
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
}

const cards = $$('.wcard');
const menuLinks = $$('header nav a');
const status = $('#stopStatus');

/** Hör kortet till stoppet med id `stopId` (eget stopp eller listat i data-lit)? */
const cardBelongsTo = (card, stopId) =>
  card.dataset.stop === stopId || (card.dataset.lit || '').split(' ').includes(stopId);

/** Menyvalets stopp (data-sec) som stoppet hör till, t.ex. akut → [akut, tjanster]. */
const pageOf = (stopId) =>
  (
    menuLinks.find((link) => (link.dataset.sec || '').split(' ').includes(stopId))?.dataset.sec ||
    ''
  )
    .split(' ')
    .filter(Boolean);

/**
 * Skyltar som leder till sidan man redan är på döljs (klass .here). Uppdateras bara vid
 * ett stopp, så skyltarna inte blinkar till under körning.
 */
function hideSignsToCurrentPage(stopId) {
  const page = pageOf(stopId);
  for (const key in CHOICES) {
    const el = signButtons[key];
    if (!el) continue;
    const here = page.includes(CHOICES[key].target);
    setSignClass(key, 'here', here);
    // aria-hidden="" döljer ingenting – värdet måste vara "true"
    if (here) el.setAttribute('aria-hidden', 'true');
    else el.removeAttribute('aria-hidden');
    if (here) el.tabIndex = -1;
    else el.removeAttribute('tabindex');
  }
}

/*
 * Mobil/platta: stoppet börjar långt innan kortet syns, så kortet tänds först när det
 * syns ordentligt (annars hinner upplysningen ske utanför bild).
 */
let currentStop = null;
const inView = new Set();

function updateLit() {
  cards.forEach((card) => {
    const belongs = !!currentStop && cardBelongsTo(card, currentStop.id);
    card.classList.toggle('lit', belongs && (!isCompact() || inView.has(card)));
  });
}

const visibility = new IntersectionObserver(
  (entries) => {
    for (const entry of entries) {
      // räknas själv: i en inbäddad sida (iframe) är entry.rootBounds null och rootMargin gäller inte
      const box = entry.boundingClientRect;
      const shown = Math.min(box.bottom, viewHeight()) - Math.max(box.top, HEADER_H);
      const needed = Math.min(box.height, viewHeight() - HEADER_H) * 0.6;
      if (entry.isIntersecting && shown >= needed) inView.add(entry.target);
      else inView.delete(entry.target);
    }
    updateLit();
  },
  { rootMargin: `-${HEADER_H}px 0px 0px 0px`, threshold: [0, 0.2, 0.4, 0.6, 0.8, 1] },
);
cards.forEach((card) => visibility.observe(card));

/*
 * Sidorna: menyvalen är egna HTML-sidor (pages.js). När bilen kommer till ett stopp på en
 * annan sida byts adressen och titeln utan omladdning, så att bakåtknappen och delade
 * länkar fungerar.
 */
let currentPage = document.documentElement.dataset.page || 'hem';

/** Sidan (menyvalets data-page) som stoppet hör till, t.ex. akut → tjanster. */
export const pageKeyOf = (stopId) =>
  menuLinks.find((link) => (link.dataset.sec || '').split(' ').includes(stopId))?.dataset.page;

/** Sätter aktuell sida utan att lägga till något i historiken (start och bakåtknapp). */
export function setCurrentPage(key) {
  currentPage = key;
  document.title = PAGES[key].title;
}

function updatePage(stopId) {
  const key = pageKeyOf(stopId);
  if (!key || key === currentPage) return;
  setCurrentPage(key);
  history.pushState({ page: key }, '', pageUrl(key));
}

/** Anropas när bilen kommer till ett nytt stopp (eller lämnar alla, stop = null). */
export function onStop(stop) {
  currentStop = stop;
  updateLit();
  menuLinks.forEach((link) => {
    const on = !!stop && (link.dataset.sec || '').split(' ').includes(stop.id);
    link.classList.toggle('on', on);
    if (on) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  });
  if (stop) {
    updatePage(stop.id);
    hideSignsToCurrentPage(stop.id);
    // samma text igen (t.ex. efter en körning tillbaka) läses inte upp på nytt
    const text = `Du är vid: ${STOP_NAMES[stop.id].name}`;
    if (status && status.textContent !== text) status.textContent = text;
    if (stop.id === 'akut') playSceneOnce();
  }
}
