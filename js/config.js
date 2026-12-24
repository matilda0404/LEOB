/*
 * Konstanter som beror på fönsterstorleken.
 * De beräknas EN gång vid sidladdning (precis som i originalet) – vägar, kort och
 * skyltar byggs utifrån dem. Kod som ska reagera på storleksändringar anropar i
 * stället brytpunktsfunktionerna / viewWidth() när den körs.
 */

/*
 * Fönstrets storlek, uppdaterad vid resize. Att läsa innerWidth/innerHeight efter att
 * kartmotorns loop skrivit bilens stil tvingar fram en synkron stilberäkning (mätt: varje
 * bildruta), så brytpunkterna och kameran läser de sparade värdena i stället. Lyssnaren
 * registreras före alla andra (modulen har inga importer och laddas först), så värdena
 * är aktuella när andra moduler reagerar på resize.
 */
const viewSize = { w: innerWidth, h: innerHeight };
function refreshViewSize() {
  viewSize.w = innerWidth;
  viewSize.h = innerHeight;
}
// load/pageshow: Safari (iOS) kan ge andra mått innan sidan laddat klart (se main.js)
for (const type of ['resize', 'load', 'pageshow']) addEventListener(type, refreshViewSize);
/** Fönstrets bredd och höjd (px) utan att tvinga fram layout. */
export const viewWidth = () => viewSize.w;
export const viewHeight = () => viewSize.h;

/*
 * Brytpunkter: mobil < 700, platta 700–899, laptop 900–1199, desktop >= 1200.
 * Stora telefoner på tvären (900–999 px breda, högst 500 px höga) räknas som liggande mobil.
 * Avläses med exakt samma mediafrågor som i CSS (responsive.css). innerWidth är ett
 * heltal, men fönstret kan vara t.ex. 899,2 px brett vid webbläsarzoom – då måste JS och
 * CSS ändå hamna i samma läge. Att läsa .matches tvingar inte fram layout.
 */
const MQ_MOBILE = matchMedia('(max-width: 699.98px)');
const MQ_COMPACT = matchMedia(
  '(max-width: 899.98px), (max-width: 999.98px) and (max-height: 500px) and (orientation: landscape)',
);
const MQ_DESKTOP = matchMedia('(min-width: 1200px)');
/* Liggande mobil: för låg för kontaktkortet ovanpå kontoret (samma mediafråga i components.css) */
const MQ_LOW = matchMedia(
  '(max-width: 999.98px) and (max-height: 500px) and (orientation: landscape)',
);
export const isMobile = () => MQ_MOBILE.matches;
export const isLow = () => MQ_LOW.matches;
/** Mobil eller platta (< 900 px). */
export const isCompact = () => MQ_COMPACT.matches;
export const isLaptop = () => !MQ_COMPACT.matches && !MQ_DESKTOP.matches;
export const isDesktop = () => MQ_DESKTOP.matches;

/** Mobil (<700 px) vid sidladdning. */
export const IS_MOBILE = isMobile();

/** Brytpunktens namn (mobil, platta, laptop, desktop; -low = liggande mobil). */
export const breakpoint = () => {
  if (isMobile()) return isLow() ? 'mobile-low' : 'mobile';
  if (isCompact()) return isLow() ? 'tablet-low' : 'tablet';
  return isDesktop() ? 'desktop' : 'laptop';
};

/** Brytpunkten då sidan laddades – vägar, skyltar och kort byggs för den. */
export const START_BREAKPOINT = breakpoint();

/** Användaren vill ha minimal rörelse: animationer hoppas över. */
const MQ_REDUCE = matchMedia('(prefers-reduced-motion: reduce)');
export const reduceMotion = () => MQ_REDUCE.matches;

/** Mycket låg liggande mobil (Safari med adressfält och flikrad); samma gräns i components.css. */
const MQ_VERY_LOW = matchMedia('(max-height: 345px)');
export const isVeryLow = () => isLow() && MQ_VERY_LOW.matches;

/** Höjden på den fasta sidhuvudsraden (px). */
export const HEADER_H = 66;

/* Mobil: kamerans/kortens vågräta mittlinjer i världen. */
export const MOBILE_HOME_X = 2520;
export const MOBILE_AKUT_X = 3940; // kamerans x vid olyckan så att bilen syns
export const MOBILE_TJANSTER_X = 3940;

/** Kamerans x på Hem-sidan; kort och skyltar där linjeras mot den. */
export const homeCamX = () =>
  isMobile() ? MOBILE_HOME_X : isCompact() ? 2400 : isLaptop() ? 2500 : 2400;

/**
 * Platta: i första vyn (hero) ligger vägen längre åt vänster i förhållande till innehållet, så
 * att skylten "Kontakta nu" får plats. Kameran glider tillbaka till homeCamX på väg mot Om.
 */
const HERO_SHIFT = 120;
export const heroCamX = () =>
  homeCamX() + (isCompact() && !isMobile() && !isLow() ? HERO_SHIFT : 0);

/*
 * Kontoret i slutet av Kontakt-vägen: vänsterkant, bredd, x där vägen slutar
 * framför byggnaden och gårdens nederkant.
 */
// mobil: byggnaden längre åt vänster (linjerar med kontaktkortet) och vägen går rakt under den
// (liggande mobil: kortet står till vänster om byggnaden, som på större skärmar)
export const OFFICE = {
  x: IS_MOBILE && !isLow() ? 3800 : 4110,
  w: 740,
  roadX: 4440,
  yardBottom: 1630,
};

/** Kontorets bottenvåning: sju fönster (tre tända) till vänster om garaget. */
export const OFFICE_LIT_WINDOWS = [1, 3, 5];
export function officeWindows() {
  const garageX = OFFICE.x + OFFICE.w * 0.69;
  const step = (garageX - OFFICE.x - 170) / 7;
  const width = step - 14;
  return {
    garageX,
    step,
    width,
    left: (i) => OFFICE.x + 150 + i * step,
    center: (i) => OFFICE.x + 150 + i * step + width / 2,
  };
}

/*
 * Mobil: världen sträcks ut i höjdled för att rymma de smala korten.
 * Allt nedanför CUT_Y flyttas ned STRETCH_Y (vägen efter Om-svängen förlängs),
 * och allt nedanför FORDON_CUT_Y flyttas ned ytterligare FORDON_STRETCH_Y
 * (Fordon-vägen förlängs efter första svängen).
 */
const CUT_Y = 3500;
export const STRETCH_Y = IS_MOBILE ? 900 : 0;
export const FORDON_CUT_Y = 4450;
const FORDON_STRETCH_Y = IS_MOBILE ? 700 : 0;

/** Översätter en y-koordinat från desktop-världen till aktuell (ev. utsträckt) värld. */
export const Y = (y) => y + (y > CUT_Y ? STRETCH_Y : 0) + (y > FORDON_CUT_Y ? FORDON_STRETCH_Y : 0);

/** Världens storlek i världspixlar. */
export const WORLD_W = 5600;
export const WORLD_H = 6700 + STRETCH_Y + FORDON_STRETCH_Y;

/** Vägbredd – smalare på mobil; fordonen skalas i samma proportion. */
export const ROAD_W = IS_MOBILE ? 56 : 92;
export const VEHICLE_SCALE = ROAD_W / 92;

/*
 * Desktop: innehållsbredden (1100 px, se responsive.css) ska rymma minst lika mycket
 * värld som laptopens 850 px vid zoom 0,7 – annars får Hem (kort, väg och skylt) och
 * Kontakt (kort, kontor och personkort) inte plats mellan innehållets kanter.
 */
const DESKTOP_MAX_ZOOM = (0.7 * 1100) / 850;

/**
 * Grundzoom för aktuell fönsterstorlek.
 * Mobil/platta: hela innehållsbredden (~867 världs-px) ska få plats.
 * Laptop: fast 0,7. Desktop: skalar med bredd/höjd inom 0,7–DESKTOP_MAX_ZOOM (≈0,91).
 */
export function baseZoom() {
  const vw = viewWidth();
  const vh = viewHeight();
  if (isCompact()) return Math.max(0.4, Math.min(0.8, vw / 867, (vh - HEADER_H) / 1150));
  if (!isDesktop()) return 0.7;
  return Math.max(0.7, Math.min(DESKTOP_MAX_ZOOM, vw / 1810, (vh - HEADER_H) / 760));
}

/**
 * Världs-x som hamnar vid skärm-x `screenX` när kameran står på världs-x `camX`
 * med zoom `z`. Används för att linjera kort/skyltar mot logotypen och menyn.
 */
export const screenToWorldX = (camX, screenX, z) => camX + (screenX - innerWidth / 2) / z;
