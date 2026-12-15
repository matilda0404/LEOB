/*
 * Vägskyltarna vid korsningarna: vilka val som finns, hur skyltarna ritas och
 * hur de placeras (linjerade mot innehållet och med stolpen vid vägkanten).
 */
import {
  IS_MOBILE,
  ROAD_W,
  Y,
  baseZoom,
  homeCamX,
  isCompact,
  isLaptop,
  isMobile,
  screenToWorldX,
} from './config.js';
import { COLOR } from './colors.js';
import { $, $$, SVG_NS, byId, contentLeft, contentRight } from './util.js';
import { routes, ROUNDABOUTS, RING_R, MARKS, arcRoute, fullSegment } from './routes.js';
import { ROAD_TYPE, cachedGeometry } from './roads.js';

/** Skyltarna ritas i 75 % av SVG-storleken. */
export const SIGN_SCALE = 0.75;
/** Skyltplattans höjd och standardlängd på stolpen (SVG-enheter). */
const PLATE_H = 88;
const DEFAULT_POLE = 98;

/**
 * Valen vid korsningarna.
 *   node   – korsningen/rondellen där valet görs
 *   at     – stolpens fot i världen (justeras av placeringsfunktionerna)
 *   segs   – körsegment från rondellens arm `arm` till målet
 *   end    – [väg, sträcka] där bilen hamnar
 *   target – stoppet skylten leder till (skylten döljs när man redan är på den sidan)
 * Under körning läggs till: rect, postX, width, height, baseY.
 */
export const CHOICES = {
  K: {
    target: 'kontakt',
    node: 'RB1',
    label: 'Kontakta nu',
    dir: 'right',
    pole: 150,
    at: [isCompact() ? 2860 : 3010, 1338],
    segs: (arm) => [fullSegment(arcRoute('RB1', arm, 'E')), ['K', 0, MARKS.kontakt]],
    end: () => ['K', MARKS.kontakt],
  },
  R2F: {
    target: 'fordon',
    node: 'RB2',
    label: 'Fordon',
    dir: 'left',
    pole: DEFAULT_POLE,
    at: [2310, 3944],
    segs: (arm) => [fullSegment(arcRoute('RB2', arm, 'W')), ['F', 0, MARKS.fordon]],
    end: () => ['F', MARKS.fordon],
  },
  R2T: {
    target: 'akut',
    node: 'RB2',
    label: 'Tjänster',
    dir: 'right',
    pole: DEFAULT_POLE,
    at: [isLaptop() ? 2845 : 2885, 3944],
    segs: (arm) => [fullSegment(arcRoute('RB2', arm, 'E')), ['T', 0, MARKS.akut]],
    end: () => ['T', MARKS.akut],
  },
  R3S: {
    target: 'hem',
    node: 'RB3',
    label: 'Hem',
    dir: 'left',
    pole: DEFAULT_POLE,
    at: [1359, 6085],
    segs: (arm) => [fullSegment(arcRoute('RB3', arm, 'W')), ['ring', 0, routes.ring.length]],
    end: () => ['ring', routes.ring.length],
  },
  R3T: {
    target: 'akut',
    node: 'RB3',
    label: 'Tjänster',
    dir: 'right',
    pole: DEFAULT_POLE,
    at: [1785, 6135],
    segs: (arm) => [
      fullSegment(arcRoute('RB3', arm, 'E')),
      fullSegment('r3t'),
      ['T', MARKS.mergeT, MARKS.akut],
    ],
    end: () => ['T', MARKS.akut],
  },
  J4F: {
    target: 'fordon',
    node: 'J4',
    label: 'Fordon',
    dir: 'left',
    pole: DEFAULT_POLE,
    at: IS_MOBILE ? [3850, 4910] : [3580, 5250],
    segs: () => [
      fullSegment('j4r'),
      fullSegment(arcRoute('RB2', 'S', 'W')),
      ['F', 0, MARKS.fordon],
    ],
    end: () => ['F', MARKS.fordon],
  },
};
if (IS_MOBILE) {
  for (const key in CHOICES) CHOICES[key].at[1] = Y(CHOICES[key].at[1]);
}

/** Skyltknapparna per val. */
export const signButtons = {};

/**
 * SVG för en blå vägvisare (pil åt höger/vänster) på en stolpe.
 * Texten skalas så att den får samma storlek på skärmen oavsett zoom.
 * `key` gör stolpens gradient-id unikt per skylt.
 * @returns {{width:number, postX:number, html:string}} width och postX i världspixlar
 */
function signSvg(key, label, dir, pole = DEFAULT_POLE) {
  const screenSize = isCompact() ? (isMobile() ? 10 : 12) : 18;
  const fontSize = Math.round((screenSize / (SIGN_SCALE * baseZoom())) * 10) / 10;
  const textW = label.length * fontSize * 0.65;
  const bodyW = Math.round(textW + 52);
  const viewW = bodyW + 34 + 16;
  const text = label.toUpperCase();
  let plate;
  let inner;
  let postX;
  if (dir === 'right') {
    plate = `M8 18 H${8 + bodyW} L${8 + bodyW + 34} 54 L${8 + bodyW} 90 H8 Z`;
    inner = `M15 25 H${8 + bodyW - 3} L${8 + bodyW + 25} 54 L${8 + bodyW - 3} 83 H15 Z`;
    postX = 8 + bodyW / 2;
  } else {
    plate = `M${viewW - 8} 18 H42 L8 54 L42 90 H${viewW - 8} Z`;
    inner = `M${viewW - 15} 25 H45 L17 54 L45 83 H${viewW - 15} Z`;
    postX = 42 + bodyW / 2;
  }
  // .glow: skyltens glödkant, som bara tonas med opacity (se components.css)
  return {
    width: viewW * SIGN_SCALE,
    postX: postX * SIGN_SCALE,
    html: `<svg viewBox="0 0 ${viewW} ${PLATE_H + pole}" aria-hidden="true" focusable="false">  <g class="plate"><path d="${plate}" fill="#2a5fb4"/><path class="glow" d="${plate}" fill="none" stroke="${COLOR.accent}" stroke-width="4"/><path d="${inner}" fill="none" stroke="#fff" stroke-width="4"/>
  <text x="${postX}" y="${54 + fontSize * 0.35}" text-anchor="middle" font-family="Barlow,Arial,sans-serif" font-weight="600" font-size="${fontSize}" fill="${COLOR.heading}" letter-spacing=".5">${text}</text></g></svg>`,
  };
}

/** Skapar skyltknapparna. `onChoose(key)` anropas vid klick. */
export function createSigns(onChoose) {
  for (const key in CHOICES) {
    const c = CHOICES[key];
    const sign = signSvg(key, c.label, c.dir, c.pole);
    const w = sign.width;
    const h = (PLATE_H + c.pole) * SIGN_SCALE;
    const button = document.createElement('button');
    button.className = 'sign';
    button.setAttribute('aria-label', c.label);
    button.innerHTML = sign.html;
    Object.assign(button.style, {
      left: c.at[0] - sign.postX + 'px',
      top: c.at[1] - h + 'px',
      width: w + 'px',
    });
    button.addEventListener('click', (e) => {
      e.stopPropagation();
      onChoose(key, e.detail === 0); // detail 0: tangentbord (Enter/Space)
    });
    $('#signs').appendChild(button);
    signButtons[key] = button;
    c.rect = { x: c.at[0] - sign.postX, y: c.at[1] - h, w, h };
    c.postX = sign.postX;
    c.width = w;
    c.height = h;
  }
}

/**
 * Ritar om skyltarna efter en storleksändring: textstorleken räknas ur zoomen, så plattans
 * bredd och stolpens x ändras. Stolpens fot (c.at) står kvar.
 */
export function rerenderSigns() {
  for (const key in CHOICES) {
    const c = CHOICES[key];
    const el = signButtons[key];
    if (!el || !c.rect) continue;
    const sign = signSvg(key, c.label, c.dir, c.pole);
    el.innerHTML = sign.html;
    el.style.width = sign.width + 'px';
    el.style.left = c.at[0] - sign.postX + 'px';
    c.width = sign.width;
    c.postX = sign.postX;
    c.rect.x = c.at[0] - sign.postX;
    c.rect.w = sign.width;
  }
}

/** Högerpilarna (Tjänster, Kontakta nu) slutar vid innehållets högerkant. */
export function alignSigns() {
  const right = contentRight();
  if (right == null) return;
  const z = baseZoom();
  const camX = homeCamX();
  ['R2T', 'K'].forEach((key) => {
    const c = CHOICES[key];
    const el = signButtons[key];
    const sign = signSvg(key, c.label, c.dir, c.pole);
    const tip = (sign.width / SIGN_SCALE - 8) * SIGN_SCALE; // pilspetsens x i skylten
    const left = Math.round(screenToWorldX(camX, right, z) - tip);
    el.style.left = left + 'px';
    c.rect.x = left;
    c.at[0] = left + sign.postX;
  });
}

/** Nedre rondellen: Hem i innehållets vänsterkant, Tjänster i högerkant. */
function placeRoundabout3Signs() {
  const left = contentLeft();
  const right = contentRight();
  if (left == null || right == null) return;
  const z = baseZoom();
  const camX = isCompact() ? 1700 : 1553;
  const leftX = screenToWorldX(camX, left, z);
  const rightX = screenToWorldX(camX, right, z);
  [
    ['R3S', leftX, true],
    ['R3T', rightX, false],
  ].forEach(([key, x, alignLeft]) => {
    const c = CHOICES[key];
    const el = signButtons[key];
    if (!el || !c.rect) return;
    const boxLeft = alignLeft ? x - 8 * SIGN_SCALE : x - (c.width - 8 * SIGN_SCALE);
    c.at[0] = Math.round(boxLeft + c.postX);
    el.style.left = boxLeft + 'px';
    c.rect.x = boxLeft;
  });
}

/** Toppjustera skyltar: förläng stolpen på den som står lägre. */
function topAlign(keys) {
  if (keys.some((key) => !signButtons[key])) return;
  const top = Math.min(
    ...keys.map((key) => CHOICES[key].at[1] - (PLATE_H + DEFAULT_POLE) * SIGN_SCALE),
  );
  keys.forEach((key) => {
    const c = CHOICES[key];
    const el = signButtons[key];
    const pole = Math.round((c.at[1] - top) / SIGN_SCALE - PLATE_H);
    const sign = signSvg(key, c.label, c.dir, pole);
    c.pole = pole;
    el.innerHTML = sign.html;
    c.height = (PLATE_H + pole) * SIGN_SCALE;
    el.style.top = c.at[1] - c.height + 'px';
    c.rect.y = c.at[1] - c.height;
    c.rect.h = c.height;
  });
}

/**
 * En asfaltsform med omslutande ruta. getBBox() gäller bara geometrin, så linjer
 * får en marginal på dubbla linjebredden (täcker även spetsiga hörn, miter-gräns 4).
 */
function asphaltShape(el) {
  const stroke = el.getAttribute('fill') === 'none';
  const box = el.getBBox();
  const pad = stroke ? 2 * (parseFloat(el.getAttribute('stroke-width')) || 1) : 1;
  return {
    el,
    stroke,
    /** Kan formen träffa den lodräta linjen x mellan yTop och yBottom? */
    covers: (x, yTop, yBottom) =>
      x >= box.x - pad &&
      x <= box.x + box.width + pad &&
      box.y - pad <= yBottom &&
      box.y + box.height + pad >= yTop,
  };
}

/**
 * Stolpens fot alltid precis vid vägkanten under skylten: sök översta
 * vägkanten inom ±140 px från skyltens ursprungliga y.
 */
export function snapSigns() {
  placeRoundabout3Signs();
  const GAP = 3;
  const SEARCH = 140;
  const geometries = [];
  for (const key in ROAD_TYPE) {
    if (routes[key]) geometries.push(cachedGeometry(key));
  }
  // när vägarna redan är ritade används asfaltens faktiska form (fyllda ytor och breda linjer);
  // omslutande rutor mäts en gång så att varje skylt bara testar former i närheten
  const asphalt = $$('#roadSvg .asphalt').map(asphaltShape);
  const svg = byId('roadSvg');

  /** Stolpens fot för en skylt: översta vägkanten under den. */
  const snapKey = (key) => {
    const c = CHOICES[key];
    const x = c.at[0];
    const y0 = c.baseY ?? (c.baseY = c.at[1]);
    let best = null;

    // 1) vägkanter (ovansidan) enligt vägarnas geometri
    for (const g of geometries) {
      for (const p of g) {
        for (const side of [1, -1]) {
          const ex = p.x + p.nx * p.hw * side;
          const ey = p.y + p.ny * p.hw * side;
          if (ey > p.y || Math.abs(ex - x) > 10 || ey < y0 - SEARCH || ey > y0 + SEARCH) continue;
          if (best === null || ey < best) best = ey;
        }
      }
    }
    // 2) rondellernas ytterkant
    for (const rb in ROUNDABOUTS) {
      const C = ROUNDABOUTS[rb];
      const outer = RING_R + ROAD_W / 2;
      const dx = x - C.x;
      if (Math.abs(dx) < outer) {
        const ey = C.y - Math.sqrt(outer * outer - dx * dx);
        if (ey >= y0 - SEARCH && ey <= y0 + SEARCH && (best === null || ey < best)) best = ey;
      }
    }
    // 3) ritad asfalt: första träffen uppifrån vinner
    if (asphalt.length) {
      const pt = svg.createSVGPoint ? svg.createSVGPoint() : null;
      if (pt) {
        pt.x = x;
        let hit = null;
        const near = asphalt.filter((shape) => shape.covers(x, y0 - SEARCH, y0 + SEARCH));
        const fills = near.filter((shape) => !shape.stroke).map((shape) => shape.el);
        const strokes = near.filter((shape) => shape.stroke).map((shape) => shape.el);
        for (let y = Math.round(y0 - SEARCH); y <= y0 + SEARCH; y++) {
          pt.y = y;
          if (
            fills.some((e) => e.isPointInFill(pt)) ||
            strokes.some((e) => e.isPointInStroke(pt))
          ) {
            hit = y;
            break;
          }
        }
        if (hit !== null) best = hit;
      }
    }

    if (best === null) return;
    c.at[1] = Math.round(best - GAP);
    const el = signButtons[key];
    if (!el || !c.rect) return;
    el.style.top = c.at[1] - c.height + 'px';
    c.rect.y = c.at[1] - c.height;
  };
  for (const key in CHOICES) snapKey(key);
  topAlign(['R3S', 'R3T']);
  if (isMobile()) topAlign(['R2F', 'R2T']);
  // nedre rondellen: skjut inåt. "Kontakta nu" (hög zoom på platta): skjut utåt, förbi
  // menykanten hellre än att plattan täcker motorvägen, och sätt foten mot vägkanten igen
  keepPlatesOffRoad(
    [
      ['R3S', 4],
      ['R3T', -4],
      // högst till skärmens kant i Hem-vyn
      ['K', 4, screenToWorldX(homeCamX(), innerWidth - 6, baseZoom())],
    ],
    asphalt,
    snapKey,
  );
  syncPoles();
}

/**
 * Plattan får inte täcka en väg (t.ex. den lodräta vägen till höger om nedre rondellen
 * på platta): skjut skylten i sidled (`step` px per steg) tills plattan står fri.
 * `resnap(key)` sätter stolpens fot mot vägkanten igen efter en flytt.
 */
function keepPlatesOffRoad(entries, asphalt, resnap) {
  const svg = byId('roadSvg');
  if (!asphalt.length || !svg.createSVGPoint) return;
  const pt = svg.createSVGPoint();
  const onRoad = (x, y) => {
    pt.x = x;
    pt.y = y;
    return asphalt.some((shape) =>
      shape.stroke ? shape.el.isPointInStroke(pt) : shape.el.isPointInFill(pt),
    );
  };
  entries.forEach(([key, step, maxRight = Infinity]) => {
    const c = CHOICES[key];
    const el = signButtons[key];
    if (!el || !c.rect) return;
    const top = c.rect.y + 18 * SIGN_SCALE;
    const bottom = c.rect.y + 90 * SIGN_SCALE;
    const blocked = (x0) => {
      for (let y = top; y <= bottom; y += 6) {
        for (let x = x0; x <= x0 + c.width; x += 6) {
          if (onRoad(x, y)) return true;
        }
      }
      return false;
    };
    let x = c.rect.x;
    for (let i = 0; i < 80 && blocked(x); i++) x += step;
    if (x === c.rect.x) return;
    // en extra marginal så att plattan inte nuddar vägkanten
    x += step * 3;
    x = Math.min(x, maxRight - c.width);
    c.at[0] = Math.round(x + c.postX);
    el.style.left = x + 'px';
    c.rect.x = x;
    resnap(key);
  });
}

/*
 * Stolparna ritas i vägarnas SVG, under asfalten, så att vägen alltid ligger ovanpå dem och
 * skylten ser ut att stå vid vägkanten. Plattan (knappen) ligger kvar ovanpå allt.
 */
const POLE_W = 10 * SIGN_SCALE;
const POLE_SINK = 14; // stolpen fortsätter en bit in under vägkanten

/** Ritar om alla stolpar efter skyltarnas aktuella lägen (efter varje omritning/placering). */
export function syncPoles() {
  const svg = byId('roadSvg');
  if (!svg) return;
  let group = svg.querySelector('#signPoles');
  if (!group) {
    group = document.createElementNS(SVG_NS, 'g');
    group.id = 'signPoles';
    // direkt efter bakgrunden, före vägarna
    svg.insertBefore(group, svg.firstElementChild ? svg.firstElementChild.nextSibling : null);
  }
  let html =
    '<defs><linearGradient id="poleGrad" x1="0" x2="1"><stop offset="0" stop-color="#8c959a"/><stop offset=".5" stop-color="#e3e7e9"/><stop offset="1" stop-color="#7a8388"/></linearGradient></defs>';
  for (const key in CHOICES) {
    const c = CHOICES[key];
    const el = signButtons[key];
    if (!c.rect || !el) continue;
    const x = c.rect.x + c.postX - POLE_W / 2;
    const top = c.rect.y + PLATE_H * SIGN_SCALE - 2;
    const cls = ['pole', ...['here', 'choose'].filter((name) => el.classList.contains(name))];
    html += `<rect id="pole-${key}" class="${cls.join(' ')}" x="${x.toFixed(1)}" y="${top.toFixed(1)}" width="${POLE_W}" height="${(c.at[1] + POLE_SINK - top).toFixed(1)}" fill="url(#poleGrad)"/>`;
  }
  group.innerHTML = html;
}

/** Sätter/tar bort en tillståndsklass (here, choose) på både skylten och dess stolpe. */
export function setSignClass(key, name, on) {
  signButtons[key]?.classList.toggle(name, on);
  document.getElementById('pole-' + key)?.classList.toggle(name, on);
}
