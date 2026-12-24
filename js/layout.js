/*
 * Innehållskorten i världen: positioner per skärmstorlek och linjering mot
 * logotypen/menyn så att korten hamnar i innehållets kanter på skärmen.
 */
import {
  IS_MOBILE,
  MOBILE_HOME_X,
  MOBILE_AKUT_X,
  MOBILE_TJANSTER_X,
  STRETCH_Y,
  FORDON_CUT_Y,
  OFFICE,
  OFFICE_LIT_WINDOWS,
  Y,
  baseZoom,
  heroCamX,
  homeCamX,
  isCompact,
  isDesktop,
  isLaptop,
  isLow,
  isVeryLow,
  isMobile,
  officeWindows,
  screenToWorldX,
} from './config.js';
import { $$, byId, clamp, contentLeft, contentRight } from './util.js';
import { state, officeY } from './state.js';
import { CHOICES, signButtons, SIGN_SCALE } from './signs.js';

/** Kortens rektanglar i världen: [x, y, bredd, höjd]. Höjden mäts upp efter rendering. */
export const CARDS = {
  'c-hem': [1530, 700, 700, 620],
  'c-om': [2390, 2380, 680, 0],
  'c-utland': [1530, 3240, 640, 440],
  'c-akut': [3280, 3510, 640, 360],
  'c-tjanster': [3750, 4250, 700, 610],
  'c-fordon': [1000, 4240, 780, 0],
  'c-kontakt': [3180, 600, 880, 0],
  'c-lot': [1042, 5160, 620, 84],
};

/**
 * Placerar ett kort: uppdaterar CARDS och kortets stil. Bara angivna värden ändras.
 * minHeight påverkar bara stilen (höjden i CARDS mäts upp separat).
 */
export function placeCard(id, { x, y, w, minHeight }) {
  const rect = CARDS[id];
  const style = byId(id).style;
  if (x !== undefined) {
    rect[0] = x;
    style.left = x + 'px';
  }
  if (y !== undefined) {
    rect[1] = y;
    style.top = y + 'px';
  }
  if (w !== undefined) {
    rect[2] = w;
    style.width = w + 'px';
  }
  if (minHeight !== undefined) style.minHeight = minHeight + 'px';
}

/** Uppdaterar höjden i CARDS från DOM (parkeringsskylten har fast höjd). */
function measureHeights() {
  for (const id in CARDS) {
    const el = byId(id);
    if (id !== 'c-lot' && el.offsetHeight) CARDS[id][3] = el.offsetHeight;
  }
}

/** Grundplacering vid sidladdning (desktop, sedan mobil/platta). */
export function positionCards() {
  for (const id in CARDS) {
    const [x, y, w, h] = CARDS[id];
    placeCard(id, { x, y, w, minHeight: h });
  }
  if (!isCompact()) return;
  // mobil/platta: [x, y, bredd]
  const SMALL = {
    'c-hem': [2040, 700, 480],
    'c-om': [2230, 2420, 600],
    'c-utland': IS_MOBILE ? [2030, 3020, 600] : [1893, 3180, 590], // platta: som laptop men högre upp
    'c-akut': [3780, 2990, IS_MOBILE ? 740 : 520],
    'c-tjanster': [3790, 4130, IS_MOBILE ? 560 : 590],
    'c-fordon': [1280, 4240, 520],
    'c-kontakt': [3600, 600, 470],
    'c-lot': [1042, 5160, 620],
  };
  for (const id in SMALL) {
    const [x, y0, w] = SMALL[id];
    let y = y0;
    if (IS_MOBILE) {
      // mobil: följ den utsträckta världen (några kort har egna lägen)
      if (id === 'c-fordon') y = Y(FORDON_CUT_Y) + 10;
      else if (id === 'c-utland')
        y = 3455; // mitt för kurvans raka del
      else if (id === 'c-akut') y = y0 + STRETCH_Y + 220;
      else y = Y(y0);
    }
    placeCard(id, { x, y, w, minHeight: 0 });
  }
}

/** Laptop (900–1199): egna lägen och bredder för några kort. */
export function applyLaptop() {
  if (!isLaptop()) return;
  const LAPTOP = {
    'c-hem': [1893, 700, 580],
    'c-om': [2390, 2290, 650],
    'c-utland': [1893, 3240, 590],
    'c-kontakt': [3500, 600, 600],
    'c-akut': [3400, 3395, 640],
  };
  for (const id in LAPTOP) {
    const [x, y, w] = LAPTOP[id];
    placeCard(id, { x, y, w });
  }
  // Kontakt: bredden räknas så att kortet börjar i innehållets vänsterkant och slutar vid kontoret
  const left = contentLeft();
  if (left != null) {
    const kontaktLeft = screenToWorldX(4100, left, baseZoom());
    placeCard('c-kontakt', { w: Math.round(OFFICE.x - CONTACT_GAP - kontaktLeft) });
  }
  measureHeights();
  anchorAkut();
}

/** Desktop: kamerans vågräta låsning vid Kontakt (sätts av applyDesktop). */
export const desktopLock = { kontakt: 4016 };

/* Desktop: vägarna som korten inte får gå in i (världs-x). */
const HOME_ROAD_LEFT = 2475; // Hem/Utland slutar före vägen ned från Hem (som laptopens kort)
const OM_ROAD_RIGHT = 2390; // Om-kortet börjar inte förrän efter Om-vägens krök
const TJANSTER_X = 3750;

/**
 * Desktop (>= 1200): som laptop, men räknat ur zoomen – korten linjerar mot innehållets
 * kanter (1100 px) vid respektive kameralåsning.
 */
export function applyDesktop() {
  if (!isDesktop()) return;
  const left = contentLeft();
  const right = contentRight();
  if (left == null || right == null) return;
  const z = baseZoom();
  const leftAt = (camX) => Math.round(screenToWorldX(camX, left, z));
  const rightAt = (camX) => Math.round(screenToWorldX(camX, right, z));
  const home = homeCamX();

  // Hem och Utland: vänsterkant i innehållets vänsterkant, slutar före vägen
  const homeLeft = leftAt(home);
  placeCard('c-hem', { x: homeLeft, w: Math.min(700, HOME_ROAD_LEFT - homeLeft) });
  placeCard('c-utland', { x: homeLeft, w: Math.min(640, HOME_ROAD_LEFT - homeLeft) });

  // Om: högerkant i innehållets högerkant
  const omRight = rightAt(home);
  const omW = Math.min(680, omRight - OM_ROAD_RIGHT);
  placeCard('c-om', { x: omRight - omW, w: omW });

  // Olyckan: vänsterkant i innehållets vänsterkant. Tjänster står kvar (som på laptop)
  // men slutar senast vid innehållets högerkant.
  const lockT = 4016;
  const akutLeft = leftAt(lockT);
  placeCard('c-akut', { x: akutLeft, w: Math.min(640, rightAt(lockT) - akutLeft) });
  placeCard('c-tjanster', { x: TJANSTER_X, w: Math.min(700, rightAt(lockT) - TJANSTER_X) });

  // Kontakt: kortet börjar i innehållets vänsterkant och slutar vid kontoret (layoutPeople).
  // Kameran ställs så att personkorten slutar vid högerkanten, men inte så långt åt
  // vänster att kortet når in i Hem-vyns innehållsbredd (då står personkorten innanför kanten).
  const half = innerWidth / 2;
  const peopleRight = OFFICE.x + OFFICE.w;
  const homeRight = rightAt(home) + 20;
  const camK = Math.round(
    Math.max(peopleRight - (right - half) / z, homeRight + (half - left) / z),
  );
  desktopLock.kontakt = camK;
  placeCard('c-kontakt', { w: OFFICE.x - CONTACT_GAP - leftAt(camK) });

  measureHeights();
  anchorAkut();
}

const UTLAND_RIGHT = 2483; // platta: Utland-kortets högerkant (före vägen)

/** Platta 700–899: hero-texten och Fordon-kortet börjar i innehållets vänsterkant. */
export function applyTablet() {
  if (isMobile() || !isCompact()) return;
  const vw = innerWidth;
  const z = baseZoom();
  placeCard('c-hem', { x: Math.round(heroCamX() + ((vw - 650) / 2 - vw / 2) / z) });
  const left = contentLeft();
  if (left == null) return;
  // Utland: högerkanten före vägen ned från Hem; vänsterkanten tidigast i innehållets kant
  if (isLow()) placeLowAkut();
  const utlandX = Math.max(UTLAND_RIGHT - 590, Math.round(screenToWorldX(homeCamX(), left, z)));
  placeCard('c-utland', { x: utlandX, w: UTLAND_RIGHT - utlandX });
  // Fordon-kortet breddas fram till vägen (x ≈ 1940) så att galleriets bildtexter får plats
  const fordonX = Math.round(screenToWorldX(1700, left, z));
  placeCard('c-fordon', { x: fordonX, w: Math.min(780, 1880 - fordonX) });
}

/*
 * Liggande mobil: olyckskortet står till vänster om pratbubblan, strax ovanför vägen, så att
 * kortet, bubblan och bilen ryms även när webbläsarens fält gör skärmen mycket låg.
 */
const LOW_AKUT = { right: IS_MOBILE ? 3705 : 3810, w: 900, bubbleW: 330 };
const LOW_MAP_SPACE = 92; // minikartan och luft i skärmens högerkant (px)

/** Olyckskortets vänsterkant på skärmen (vid logotypen, eller längre åt vänster på smala skärmar). */
const lowAkutLeft = () => Math.min(contentLeft() ?? 16, 16 + Math.max(0, innerWidth - 640));

function placeLowAkut() {
  const room = (innerWidth - LOW_MAP_SPACE - lowAkutLeft()) / baseZoom() - LOW_AKUT.bubbleW;
  const w = Math.round(Math.min(LOW_AKUT.w, room));
  placeCard('c-akut', { x: LOW_AKUT.right - w, w });
}

/** Liggande mobil: kamerans x vid olyckan. */
export const lowAkutLock = () => CARDS['c-akut'][0] + (innerWidth / 2 - lowAkutLeft()) / baseZoom();

/** Under 1200 px: Om-kortets högerkant linjerar mot menyns högerkant. */
export function applyOm() {
  if (isDesktop()) return;
  let right = contentRight();
  if (right == null) return;
  // liggande mobil: kortet slutar före minikartan
  if (isLow()) right = Math.min(right, innerWidth - LOW_MAP_SPACE);
  const x = screenToWorldX(homeCamX(), right, baseZoom()) - CARDS['c-om'][2];
  placeCard('c-om', { x: Math.round(x) });
}

/** Om-kortet centreras lodrätt kring y=2600 (mobil lite lägre). */
export function centerOm() {
  const el = byId('c-om');
  const h = el.offsetHeight;
  if (!h) return;
  const y = Math.round(2600 - h / 2 + (isMobile() ? 93 : 0));
  el.style.top = y + 'px';
  CARDS['c-om'][1] = y;
  CARDS['c-om'][3] = h;
}

/** Liggande mobil: från vägens mitt vid olyckan upp till kortet (förbi vägräcket). */
const LOW_AKUT_LIFT = IS_MOBILE ? 60 : 84;

/**
 * Olyckskortets nederkant står ovanför vägen: vid y=3878 på desktop/laptop, strax ovanför
 * vägräcket på liggande mobil. Övriga mobiler och plattor har fast överkant.
 */
function anchorAkut() {
  if (isCompact() && !isLow()) return;
  const el = byId('c-akut');
  const h = el.offsetHeight;
  if (!h) return;
  const y = isLow() ? Y(4000) - LOW_AKUT_LIFT - h : 3878 - h;
  el.style.top = y + 'px';
  CARDS['c-akut'][1] = y;
  CARDS['c-akut'][3] = h;
}

/** Mäter alla kort och förankrar de som beror på sin höjd. */
export function measureCards() {
  measureHeights();
  anchorAkut();
  centerOm();
}

/** CSS-variabeln --z (används för att hålla text skarp i rätt storlek). */
export function applyZ() {
  document.documentElement.style.setProperty('--z', baseZoom());
}

/** Från 900 px: Fordon-kortet börjar vid logotypens vänsterkant. */
export function alignFordon() {
  if (isCompact()) return;
  const left = contentLeft();
  if (left == null) return;
  placeCard('c-fordon', { x: Math.round(screenToWorldX(1553, left, baseZoom())) });
}

/* Laptop/desktop: personkorten står i rad ovanpå kontoret med linjer ned till fönstren.
   Avståndet mellan Kontakt-kortet och kontoret är väggap 14 + skugga 16. */
const PEOPLE_GAP = 14; // mellan personkorten
const PEOPLE_LIFT = 40; // från personkortens nederkant ned till byggnadens tak
const CONTACT_GAP = 30;
const OFFICE_H = 250; // byggnadens höjd (proportionerna behålls)
const DESKTOP_OFFICE_Y = 1000; // byggnadens överkant på laptop/desktop (gården slutar ovanför vägen)
const TABLET_CONTACT_BOTTOM = 1305; // kontaktkortets nederkant på platta, strax ovanför vägräcket
/** Liggande mobil: kontaktkortets plats i världen (slutar CONTACT_GAP före kontoret). */
const LOW_KONTAKT = { right: 4080, w: 1050, wideW: 1300, mobileBottom: 1350 };

/** Mycket låg skärm: kortet blir bredare, och därmed lägre, så långt minikartan tillåter. */
function lowKontaktW() {
  if (!isVeryLow()) return LOW_KONTAKT.w;
  const left = Math.min(contentLeft() ?? 16, 16);
  const room = Math.round((innerWidth - LOW_MAP_SPACE - left) / baseZoom());
  return clamp(room, LOW_KONTAKT.w, LOW_KONTAKT.wideW);
}
const LAPTOP_KONTAKT_LOCK = 4100; // kamerans x vid Kontakt på laptop (camera.js)

/** Sätter linjerna till personkorten (ritas i världens SVG, se world.js). */
function setPeopleLines(d) {
  state.peopleLines = d;
  const path = byId('peopleLines');
  if (path) path.setAttribute('d', d);
}

/**
 * Ställer personkorten i rad från x, lika höga och med nederkanten på bottom, och drar
 * linjerna till fönstren.
 * @param {number[]} widths kortens bredder
 * @returns {number} kortens överkant
 */
function placePeople(cards, x, widths, gap, bottom, roofY) {
  const centers = [];
  let left = x;
  cards.forEach((card, i) => {
    card.style.width = widths[i] + 'px';
    card.style.left = left + 'px';
    card.style.minHeight = '0px';
    centers.push(left + widths[i] / 2);
    left += widths[i] + gap;
  });
  setPeopleLines(peopleLines(centers, bottom, roofY));
  const h = Math.max(...cards.map((card) => card.offsetHeight));
  const top = Math.round(bottom - h);
  cards.forEach((card) => {
    card.style.minHeight = h + 'px';
    card.style.top = top + 'px';
  });
  return top;
}

/** Linjer från kortens mitt till personernas fönster. */
function peopleLines(centers, bottom, roofY) {
  const windows = officeWindows();
  const jogY = (bottom + roofY) / 2;
  const windowTop = roofY + OFFICE_H * 0.55 + 18;
  return OFFICE_LIT_WINDOWS.map(
    (win, k) => `M${centers[k]} ${bottom + 3}V${jogY}H${windows.center(win)}V${windowTop}`,
  ).join(' ');
}

/**
 * Kontoret, kontaktkortet och personkorten (.pcard).
 * Mobil: personkorten står i rad mellan kontaktkortet och kontoret (alignKontakt).
 * Platta och liggande mobil: personerna står som en lista i kontaktkortet i stället.
 * Laptop/desktop: tre personkort i rad ovanpå kontoret, från byggnadens vänsterkant till
 * innehållets högerkant; kontaktkortet står till vänster med överkanten i höjd med dem.
 * @returns {boolean} true om kontorets y ändrades (världen behöver ritas om)
 */
export function layoutPeople() {
  const contact = byId('c-kontakt');
  if (contact && contact.offsetHeight) CARDS['c-kontakt'][3] = contact.offsetHeight;
  const cards = $$('.pcard');
  let officeY = null;
  let yardY = null;

  if (isCompact()) {
    state.peopleTop = null;
    if (!isMobile() || isLow()) setPeopleLines('');
    // liggande mobil: brett kort i två spalter till vänster om kontoret, strax ovanför vägen
    if (isLow() && contact) {
      const w = lowKontaktW();
      placeCard('c-kontakt', { x: LOW_KONTAKT.right - w, w });
      const bottom = isMobile() ? LOW_KONTAKT.mobileBottom : TABLET_CONTACT_BOTTOM;
      const top = Math.round(bottom - contact.offsetHeight);
      placeCard('c-kontakt', { y: top });
      CARDS['c-kontakt'][3] = contact.offsetHeight;
      if (!isMobile()) {
        officeY = top;
        yardY = top + OFFICE_H;
      }
    }
    // platta: kontaktkortet i innehållets vänsterkant med nederkanten ovanför vägen;
    // byggnaden flyttas upp så att dess överkant linjerar med kortets överkant
    else if (!isMobile() && contact && contact.offsetHeight) {
      const x = Math.round(screenToWorldX(4016, contentLeft(), baseZoom()));
      const top = Math.round(TABLET_CONTACT_BOTTOM - contact.offsetHeight);
      placeCard('c-kontakt', { x, y: top });
      // byggnaden behåller sina proportioner; gården (och infarten) börjar under den
      officeY = top;
      yardY = top + OFFICE_H;
    }
  } else if (contact && cards.length) {
    officeY = DESKTOP_OFFICE_Y;
    // radens högerkant: byggnadens högerkant, men aldrig utanför innehållets högerkant
    const lock = isDesktop() ? desktopLock.kontakt : LAPTOP_KONTAKT_LOCK;
    const right = contentRight();
    const contentEdge = right == null ? Infinity : screenToWorldX(lock, right, baseZoom());
    const rowRight = Math.min(OFFICE.x + OFFICE.w, contentEdge);
    const w = (rowRight - OFFICE.x - 2 * PEOPLE_GAP) / 3;
    const bottom = officeY - PEOPLE_LIFT;
    const top = placePeople(cards, OFFICE.x, [w, w, w], PEOPLE_GAP, bottom, officeY);
    state.peopleTop = top;
    placeCard('c-kontakt', {
      x: Math.round(OFFICE.x - CONTACT_GAP - contact.offsetWidth),
      y: top,
    });

    // linjer: från kortets mitt ned, i sidled ovanför taket och sedan ned till fönstrets överkant
  }

  const officeMoved = state.officeY !== officeY || state.officeYardY !== yardY;
  state.officeY = officeY;
  state.officeYardY = yardY;
  return officeMoved;
}

/** Mobil: kort och skyltar på vänster sida linjerar mot innehållets vänsterkant (358 px-bredden). */
/**
 * Mobil: hjälteblocket flyttas upp (och kameran med, se camera.js) tills texten
 * slutar strax ovanför skylten "Kontakta nu" – rondellen hamnar då längre ned under texten.
 */
export const mobileHome = { shift: 0 };

const HOME_TEXT_GAP = 22; // luft mellan textens nederkant och skyltens överkant

export function alignHomeText() {
  if (!isMobile()) return;
  const card = byId('c-hem');
  const text = card && card.querySelector('p');
  const k = CHOICES.K && CHOICES.K.rect;
  if (!text || !k) return;
  // grundläge: 32 px luft under menyn i stället för att ligga tryckt mot den
  const baseY = Y(700) + Math.round(32 / baseZoom());
  let bottom = text.offsetHeight + HOME_TEXT_GAP;
  for (let el = text; el && el !== card; el = el.offsetParent) bottom += el.offsetTop;
  const plateTop = k.y + 18 * SIGN_SCALE; // skyltplattan börjar 18 enheter ned i skyltens SVG
  mobileHome.shift = Math.max(0, Math.round(baseY + bottom - plateTop));
  placeCard('c-hem', { y: baseY - mobileHome.shift });
  alignKontakt();
}

/** Mobil: kamerans x vid Kontakt, så att innehållets vänsterkant hamnar vid kontorets vänsterkant. */
export const mobileKontaktLock = () =>
  OFFICE.x + (innerWidth / 2 - (contentLeft() ?? 16)) / baseZoom();

/** Liggande mobil: kamerans x vid Kontakt. Kortet börjar vid logotypen, eller så långt åt
    vänster som krävs för att det ska sluta före minikartan (92 px från högerkanten). */
export function lowKontaktLock() {
  const z = baseZoom();
  const w = lowKontaktW();
  const left = Math.min(contentLeft() ?? 16, innerWidth - LOW_MAP_SPACE - w * z);
  return LOW_KONTAKT.right - w + (innerWidth / 2 - left) / z;
}

/* Mobil: kontaktkortet i full bredd, personkorten i rad under det och sedan kontoret (skärm-px). */
const MOBILE_PEOPLE_GAP = 8; // mellan personkorten
const MOBILE_PEOPLE_SHARE = [32, 36, 32]; // % av bredden; mitten rymmer Arbetskoordinator
const MOBILE_KONTAKT_GAP = 12; // mellan kontaktkortet och personkorten
const MOBILE_PEOPLE_LIFT = 26; // från personkorten ned till byggnadens tak, plats för linjerna

function alignKontakt() {
  const el = byId('c-kontakt');
  if (!el || !el.offsetHeight || isLow()) return;
  const z = baseZoom();
  const [x, , width] = CARDS['c-kontakt'];
  const gap = MOBILE_PEOPLE_GAP / z;
  const share = (width - 2 * gap) / 100;
  const widths = MOBILE_PEOPLE_SHARE.map((part) => part * share);
  const bottom = Math.round(officeY() - MOBILE_PEOPLE_LIFT / z);
  const top = placePeople($$('.pcard'), x, widths, gap, bottom, officeY());
  placeCard('c-kontakt', { y: Math.round(top - MOBILE_KONTAKT_GAP / z - el.offsetHeight) });
}

export function alignMobile() {
  if (!isMobile()) return;
  const left = contentLeft();
  if (left == null) return;
  const z = baseZoom();
  const alignX = (camX) => Math.round(screenToWorldX(camX, left, z));

  [
    ['c-hem', MOBILE_HOME_X],
    ['c-utland', MOBILE_HOME_X],
    ['c-akut', MOBILE_AKUT_X],
    ['c-tjanster', MOBILE_TJANSTER_X],
    ['c-fordon', 1700],
  ].forEach(([id, camX]) => {
    if (!byId(id) || !CARDS[id]) return;
    placeCard(id, { x: alignX(camX) });
  });

  // olyckskortet går ut till menyns högerkant; tjänstekortet slutar före vägen (x=4300)
  const rightWorld = screenToWorldX(MOBILE_TJANSTER_X, contentRight() ?? innerWidth - 16, z);
  const leftWorld = alignX(MOBILE_TJANSTER_X);
  if (isLow()) placeLowAkut();
  else placeCard('c-akut', { w: Math.round(rightWorld - leftWorld) });
  placeCard('c-tjanster', { x: leftWorld, y: Y(4380), w: Math.round(4300 - 75 - leftWorld) });

  // kontaktkortet i innehållets fulla bredd
  const contentW = (contentRight() ?? innerWidth - 16) - left;
  if (!isLow()) placeCard('c-kontakt', { x: OFFICE.x, w: Math.round(contentW / z) });

  // vänsterpilarna (Fordon) linjerar mot samma kant
  [
    ['R2F', MOBILE_HOME_X],
    ['J4F', MOBILE_TJANSTER_X],
  ].forEach(([key, camX]) => {
    const c = CHOICES[key];
    const el = signButtons[key];
    if (!c || !el || !c.rect) return;
    const boxLeft = alignX(camX) - 8 * SIGN_SCALE;
    c.at[0] = Math.round(boxLeft + c.postX);
    el.style.left = boxLeft + 'px';
    c.rect.x = boxLeft;
  });
}
