/*
 * Parkeringsplatsens geometri: ytan, platserna och var varje fordon står.
 * Desktop: en rad med sex platser. Mobil: två rader med tre platser, körbana i mitten.
 */
import { IS_MOBILE, Y, baseZoom, isCompact, isMobile, screenToWorldX } from './config.js';
import { byId, contentLeft } from './util.js';
import { PARKING_ORDER } from './vehicles.js';
import { CARDS, placeCard } from './layout.js';

/** Parkeringsytan i världen. */
export const LOT = { x: 1032, y: Y(5150), w: 708, h: 450 };

/** Platsbredd. */
export const STALL_W = IS_MOBILE ? 140 : 112;
/** Mitten på (nedre) raden med platser. */
export const STALL_Y = Y(5432);
/** Kamerans x vid parkeringen (desktop). */
const CAM_X = 1553;

/** Mobil: två rader. */
export const TWO_ROWS = IS_MOBILE;
/** Körbanan genom parkeringen. */
export const AISLE_Y = Y(5290);
/** Mitten på övre raden (spegling av nedre raden kring körbanan). */
export const STALL_Y_UPPER = 2 * AISLE_Y - STALL_Y;

/** Mobil: parkeringens minsta bredd (tre platser). */
const MOBILE_LOT_W = 3 * STALL_W + 20;

if (TWO_ROWS) {
  // rubriken ligger inne i parkeringsytan
  LOT.y = STALL_Y_UPPER - 110 - 250;
  LOT.h = STALL_Y + 160 - LOT.y;
  LOT.w = MOBILE_LOT_W;
}

/** x för första platsens mitt (sätts av alignLot). */
export let firstStallX = 1096;

/** -1 = övre raden (fordonet står vänt), 1 = nedre raden. */
export const stallRow = (id) => (TWO_ROWS && PARKING_ORDER.indexOf(id) < 3 ? -1 : 1);
const stallCol = (id) => (TWO_ROWS ? PARKING_ORDER.indexOf(id) % 3 : PARKING_ORDER.indexOf(id));
export const stallX = (id) => firstStallX + stallCol(id) * STALL_W;
export const stallY = (id) => (stallRow(id) < 0 ? STALL_Y_UPPER : STALL_Y);

/** Linjerar parkeringen (och dess skylt) mot innehållets vänsterkant. */
export function alignLot() {
  if (isMobile()) {
    const left = contentLeft();
    LOT.x = left != null ? Math.round(screenToWorldX(1700, left, baseZoom())) : 1032;
    // lika bred som Fordon-kortet ovanför (platserna centreras i den bredare ytan)
    LOT.w = Math.max(MOBILE_LOT_W, CARDS['c-fordon'][2]);
  } else if (isCompact()) {
    const left = contentLeft();
    LOT.x = left != null ? Math.round(screenToWorldX(1700, left, baseZoom())) : 1032;
  } else {
    const left = contentLeft();
    if (left == null) return;
    LOT.x = Math.round(screenToWorldX(CAM_X, left, baseZoom()));
  }
  firstStallX = LOT.x + 64 + (TWO_ROWS ? (LOT.w - MOBILE_LOT_W) / 2 : 0);

  const sign = byId('c-lot');
  if (!sign) return;
  placeCard('c-lot', { x: LOT.x + 10 });
  if (TWO_ROWS) {
    // mobil: skylten ligger inne i parkeringsytan och texten får radbrytas
    placeCard('c-lot', { y: LOT.y + 12, w: LOT.w - 20 });
    sign.classList.add('wrap');
  }
}
