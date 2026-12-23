/*
 * Minikartan (#minimap) och helskärmskartan (#mapModal).
 * Kartbilden är en kopia av världens SVG, med fordon och olyckan förenklade.
 */
import { conesReady } from './lights.js';
import { WORLD_W, WORLD_H } from './config.js';
import { COLOR } from './colors.js';
import { $, $$, SVG_NS } from './util.js';
import { PARKING_ORDER } from './vehicles.js';
import { stallX, stallY } from './parkingLot.js';
import { CARDS } from './layout.js';
import { SCENE } from './scene.js';
import { viewport } from './camera.js';
import { goStop } from './driving.js';
import { STOP_NAMES } from './stops.js';
import { state } from './state.js';

const minimap = $('#minimap');
const miniImg = $('#mmImg');
const miniCar = $('#mmCar');
const modal = $('#mapModal');
const closeButton = $('#mapClose');
const fullImg = $('#fmImg');

/** Allt utanför dialogen görs inert medan kartan är öppen (fokus stannar i dialogen). */
const outside = $$('header.top, #view, #minimap');

let miniWidth = 0; // minikartans bredd (mäts om efter storleksändring)
let miniSizeKey = '';
let miniUrl = null; // minikartans färdigritade bild
let mapUrl = null; // blob-adressen till kartbilden (släpps när en ny skapas)
let opener = null; // elementet som hade fokus när kartan öppnades

/** Kopplar klick på minikartan, stängknappen, bakgrunden och Escape. */
export function initMap() {
  addEventListener('resize', () => {
    miniWidth = 0;
  });
  minimap.addEventListener('click', openMap);
  closeButton.addEventListener('click', () => closeMap());
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeMap();
  });
  addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !isMapOpen()) return;
    e.preventDefault(); // markerar att Escape är använd (kontoret stängs inte samtidigt)
    closeMap();
  });
}

/** Är helskärmskartan öppen? */
export const isMapOpen = () => !modal.hidden;

/** Skapar kartbilden från världens SVG, när lyktornas ljus är klart. */
export function makeMap() {
  conesReady.then(drawMap);
}

function drawMap() {
  const copy = $('#roadSvg').cloneNode(true);
  copy.removeAttribute('id');
  copy.setAttribute('xmlns', SVG_NS);
  const extras = document.createElementNS(SVG_NS, 'g');
  extras.innerHTML =
    PARKING_ORDER.map((id) => {
      const fill = id === 'slap' ? '#9aa0a4' : id === 'lastmaskin' ? COLOR.accent : '#eef0ec';
      return `<rect x="${stallX(id) - 18}" y="${stallY(id) - 40}" width="36" height="80" rx="6" fill="${fill}"/>`;
    }).join('') +
    `<rect x="${SCENE.x - 140}" y="${SCENE.y - 60}" width="280" height="14" fill="${COLOR.accent}"/>`;
  copy.appendChild(extras);
  if (mapUrl) URL.revokeObjectURL(mapUrl);
  mapUrl = URL.createObjectURL(
    new Blob([new XMLSerializer().serializeToString(copy)], { type: 'image/svg+xml' }),
  );
  drawMini(mapUrl);
  if (isMapOpen()) fullImg.src = mapUrl; // annars först när kartan öppnas
}

/**
 * Minikartan visar en färdigritad bild av kartan. Som SVG ritades den om av webbläsaren
 * medan den flyttades (mätt i WebKit: ungefär en femtedel av rittiden vid scroll).
 */
async function drawMini(url) {
  const svg = new Image();
  svg.src = url;
  let src = url; // reserv: SVG:n direkt
  try {
    await svg.decode();
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(WORLD_W * miniScale() * Math.min(devicePixelRatio, 3));
    canvas.height = Math.ceil((canvas.width * WORLD_H) / WORLD_W);
    canvas.getContext('2d').drawImage(svg, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve));
    if (blob) src = URL.createObjectURL(blob);
  } catch {
    // t.ex. om bilden inte får läsas tillbaka: visa SVG:n
  }
  if (url !== mapUrl) {
    // en nyare karta har ritats under tiden
    if (src !== url) URL.revokeObjectURL(src);
    return;
  }
  if (miniUrl) URL.revokeObjectURL(miniUrl);
  miniUrl = src === url ? null : src;
  miniImg.src = src;
}

/** Minikartans skala: den visar 1100 (mobil 1500) världs-px. */
function miniScale() {
  if (!miniWidth) miniWidth = minimap.clientWidth;
  return miniWidth / (state.compact ? 1500 : 1100);
}

/** Centrerar minikartan på bilen och vrider bilsymbolen. */
export function updateMini(p) {
  const scale = miniScale();
  const sizeKey = WORLD_W * scale + '|' + WORLD_H * scale;
  if (sizeKey !== miniSizeKey) {
    miniSizeKey = sizeKey;
    miniImg.style.width = WORLD_W * scale + 'px';
    miniImg.style.height = WORLD_H * scale + 'px';
  }
  miniImg.style.transform = `translate(${(miniWidth / 2 - p.x * scale).toFixed(1)}px,${(miniWidth / 2 - p.y * scale).toFixed(1)}px)`;
  miniCar.style.transform = `rotate(${p.rot.toFixed(1)}deg)`;
}

/** Öppnar helskärmskartan med klickbara platser, bilens läge och synfältet. */
function openMap() {
  opener = document.activeElement;
  modal.hidden = false;
  if (mapUrl) fullImg.src = mapUrl;
  document.body.classList.add('map-open');
  outside.forEach((el) => {
    el.inert = true;
  });
  layoutMap();
  closeButton.focus({ preventScroll: true });
}

/** Kartans skala, platsetiketter, bilens läge och synfältet (vid öppning och storleksändring). */
function layoutMap() {
  const availW = innerWidth - 32 - 52;
  const availH = innerHeight - 80 - 16 - modal.querySelector('.map-head').offsetHeight - 40;
  const scale = Math.min(availW / WORLD_W, availH / WORLD_H);
  const mapWorld = $('#fmWorld');
  mapWorld.style.width = WORLD_W * scale + 'px';
  mapWorld.style.height = WORLD_H * scale + 'px';

  const labels = $('#fmLabels');
  labels.innerHTML = '';
  const addLabel = (text, x, y, onClick) => {
    const el = document.createElement('button');
    el.className = 'mlabel';
    el.textContent = text;
    el.style.left = x * scale + 'px';
    el.style.top = y * scale + 'px';
    el.addEventListener('click', () => {
      closeMap(false);
      setTimeout(onClick, 120);
    });
    labels.appendChild(el);
  };
  const cardCenter = (id) => {
    const [x, y, w, h] = CARDS[id];
    return [x + w / 2, y + h / 2];
  };
  // en etikett per huvudsida (samma fyra som i menyn): åk dit och flytta fokus till kortets rubrik
  for (const link of $$('header.top nav .links a')) {
    const id = link.dataset.go || link.dataset.act;
    if (!STOP_NAMES[id]) continue;
    const [x, y] = cardCenter(`c-${id}`);
    addLabel(link.textContent.trim(), x, y, () => {
      goStop(id, true);
    });
  }

  const p = state.carPos;
  const pin = $('#fmCar');
  const you = $('#fmYou');
  for (const el of [pin, you]) {
    el.style.left = p.x * scale + 'px';
    el.style.top = p.y * scale + 'px';
  }
  // "Du är här" står ovanför bilen, annars under, till höger eller till vänster om en platsetikett är i vägen.
  // Lägena räknas fram i stället för att mätas: med reducerad rörelse har transform en kort övergång,
  // så getBoundingClientRect() direkt efter klassbytet ger fortfarande det gamla läget.
  const origin = you.offsetParent.getBoundingClientRect();
  const cx = origin.left + p.x * scale;
  const cy = origin.top + p.y * scale;
  const w = you.offsetWidth;
  const h = you.offsetHeight;
  const spots = [
    ['', cx - w / 2, cy - 1.5 * h],
    ['below', cx - w / 2, cy + 0.5 * h],
    ['right', cx + 16, cy - h / 2],
    ['left', cx - w - 16, cy - h / 2],
  ];
  const labelRects = [...labels.children].map((label) => label.getBoundingClientRect());
  // täckt yta mot etiketterna; på en liten karta kan alla lägen krocka, då väljs det minst täckta
  const covered = ([, x, y]) =>
    labelRects.reduce(
      (sum, l) =>
        sum +
        Math.max(0, Math.min(x + w, l.right) - Math.max(x, l.left)) *
          Math.max(0, Math.min(y + h, l.bottom) - Math.max(y, l.top)),
      0,
    );
  const best = spots.reduce((a, b) => (covered(b) < covered(a) ? b : a));
  you.classList.remove('below', 'right', 'left');
  if (best[0]) you.classList.add(best[0]);

  // rektangel som visar vad som syns på skärmen just nu
  const v = viewport();
  const view = $('#fmView').style;
  view.left = (state.cam.x - v.ax / v.z) * scale + 'px';
  view.top = (state.cam.y - v.ay / v.z) * scale + 'px';
  view.width = (v.vw / v.z) * scale + 'px';
  view.height = (v.vh / v.z) * scale + 'px';
}

// storleksändring med kartan öppen: räkna om skalan (fokus på en etikett behålls)
addEventListener('resize', () => {
  if (modal.hidden) return;
  const labels = [...$('#fmLabels').children];
  const focused = labels.indexOf(document.activeElement);
  layoutMap();
  if (focused >= 0) $('#fmLabels').children[focused]?.focus({ preventScroll: true });
});

/** Stänger kartan. restoreFocus = false när fokus flyttas någon annanstans (val av plats). */
function closeMap(restoreFocus = true) {
  modal.hidden = true;
  document.body.classList.remove('map-open');
  outside.forEach((el) => {
    el.inert = false;
  });
  if (restoreFocus && opener && opener.isConnected) opener.focus({ preventScroll: true });
  opener = null;
}
