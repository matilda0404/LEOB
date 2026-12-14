/*
 * Minikartan (#minimap) och helskärmskartan (#mapModal).
 * Kartbilden är en kopia av världens SVG, med fordon och olyckan förenklade.
 */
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
const outside = $$('header.top, #view, #minimap, #ofBack');

let miniWidth = 0; // minikartans bredd (mäts om efter storleksändring)
let miniSizeKey = '';
let mapUrl = null; // blob-adressen till kartbilden (släpps när en ny skapas)
let opener = null; // elementet som hade fokus när kartan öppnades

/*
 * Ljuskäglorna i världen är PNG-filer (<image href="img/…">). En SVG som visas via
 * <img> får inte ladda externa filer, så i kartkopian bäddas de in som data-URI:er
 * – en gång per bild (<use> pekar på den), annars blir kartfilen flera MB.
 */
const embeddedImages = {}; // filnamn → data-URI
let imagesLoading = null;

/** Hämtar världens bilder som data-URI:er (en gång). */
function loadEmbeddedImages() {
  if (imagesLoading) return imagesLoading;
  const files = [...new Set($$('#roadSvg image').map((img) => img.getAttribute('href')))];
  imagesLoading = Promise.all(
    files.map(async (file) => {
      const blob = await (await fetch(file)).blob();
      embeddedImages[file] = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
    }),
  );
  return imagesLoading;
}

/** Byter kopians <image> mot <use> som pekar på en inbäddad bild i <defs>. */
function embedImages(copy) {
  const defs = document.createElementNS(SVG_NS, 'defs');
  const ids = {};
  copy.querySelectorAll('image').forEach((img) => {
    const file = img.getAttribute('href');
    const data = embeddedImages[file];
    if (!data) return;
    // alla bilder med samma fil har samma läge och storlek (ljuskäglorna)
    const box = ['x', 'y', 'width', 'height'].map((a) => `${a}="${img.getAttribute(a)}"`).join(' ');
    const key = file + box;
    if (!ids[key]) {
      ids[key] = 'emb' + Object.keys(ids).length;
      const image = document.createElementNS(SVG_NS, 'image');
      image.setAttribute('id', ids[key]);
      image.setAttribute('href', data);
      for (const a of ['x', 'y', 'width', 'height']) image.setAttribute(a, img.getAttribute(a));
      defs.appendChild(image);
    }
    const use = document.createElementNS(SVG_NS, 'use');
    use.setAttribute('href', '#' + ids[key]);
    img.replaceWith(use);
  });
  copy.prepend(defs);
}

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

/** Skapar kartbilden från världens SVG. */
export function makeMap() {
  const copy = $('#roadSvg').cloneNode(true);
  copy.removeAttribute('id');
  copy.setAttribute('xmlns', SVG_NS);
  // kontorets inzoomningslager (dämpning och linjer) styrs av CSS som inte följer med kopian
  copy.querySelectorAll('.ofdim, .ofline').forEach((el) => el.remove());
  const extras = document.createElementNS(SVG_NS, 'g');
  extras.innerHTML =
    PARKING_ORDER.map((id) => {
      const fill = id === 'slap' ? '#9aa0a4' : id === 'lastmaskin' ? COLOR.accent : '#eef0ec';
      return `<rect x="${stallX(id) - 18}" y="${stallY(id) - 40}" width="36" height="80" rx="6" fill="${fill}"/>`;
    }).join('') +
    `<rect x="${SCENE.x - 140}" y="${SCENE.y - 60}" width="280" height="14" fill="${COLOR.accent}"/>`;
  copy.appendChild(extras);
  if (Object.keys(embeddedImages).length) {
    embedImages(copy);
  } else if (!imagesLoading) {
    // första gången: rita om kartan när bilderna hämtats
    loadEmbeddedImages()
      .then(makeMap)
      .catch(() => {});
  }
  if (mapUrl) URL.revokeObjectURL(mapUrl);
  mapUrl = URL.createObjectURL(
    new Blob([new XMLSerializer().serializeToString(copy)], { type: 'image/svg+xml' }),
  );
  miniImg.src = mapUrl;
  fullImg.src = mapUrl;
}

/** Centrerar minikartan på bilen och vrider bilsymbolen. */
export function updateMini(p) {
  if (!miniWidth) miniWidth = minimap.clientWidth;
  const scale = miniWidth / (state.compact ? 1500 : 1100); // kartan visar 1100 (mobil 1500) världs-px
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
