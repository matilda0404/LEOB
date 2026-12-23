/*
 * Gatlyktornas ljus: två små bilder som räknas fram en gång och sträcks över hela världen.
 *   night – mörkret där lamporna inte når + ett svagt, utspritt sken (överallt)
 *   road  – lite mer mörker + ett tydligt varmt sken (klipps till vägarna)
 * Tidigare låg mörkret i en SVG-mask, som räknades om medan kameran rörde sig: i Firefox
 * sjönk scrollen till under 20 bilder per sekund.
 */
import { WORLD_W, WORLD_H } from './config.js';
import { COLOR } from './colors.js';
import { toRad } from './util.js';

const SCALE = 1 / 8; // ljuset är suddigt, så en åttondel av världens storlek räcker
const NIGHT = 0.47; // hur mörkt det är utanför lampornas sken
const ROAD_SHADE = 0.36; // extra skugga på vägen
const GROUND_GLOW = 0.28; // skenets styrka bredvid vägen
const RING_GLOW = 0.6; // rondellerna har flera lyktor som överlappar

/* Förrenderade, suddiga ljuskäglor: "hal" är hålet i mörkret, "varm" är skenet. */
let cones = null;

async function loadCone(name) {
  const blob = await (await fetch(`img/${name}.png`)).blob();
  const image = new Image();
  image.src = URL.createObjectURL(blob);
  await image.decode();
  return image;
}

/** Klar när ljuskäglorna är hämtade (även om det misslyckades – då blir det jämnt mörker). */
export const conesReady = Promise.all([loadCone('lampkagla-hal'), loadCone('lampkagla-varm')])
  .then(([hole, warm]) => {
    cones = { hole, warm };
  })
  .catch(() => {});

function paint(lamps, darkness, glow, holes = []) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(WORLD_W * SCALE);
  canvas.height = Math.round(WORLD_H * SCALE);
  const ctx = canvas.getContext('2d');
  ctx.globalAlpha = darkness;
  ctx.fillStyle = COLOR.bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const cone = (lamp, image, scale, alpha) => {
    ctx.setTransform(SCALE, 0, 0, SCALE, lamp.hx * SCALE, lamp.hy * SCALE);
    ctx.rotate(toRad(lamp.rot));
    ctx.scale(scale, scale);
    ctx.globalAlpha = alpha;
    ctx.drawImage(image, -110, -235, 490, 470);
  };
  ctx.imageSmoothingQuality = 'high';
  ctx.globalCompositeOperation = 'destination-out';
  for (const lamp of lamps) cone(lamp, cones.hole, 1.4, 1);
  ctx.globalCompositeOperation = 'source-over';
  for (const lamp of lamps) glow((scale, alpha) => cone(lamp, cones.warm, scale, alpha), lamp);
  ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
  for (const { x, y, w, h } of holes) ctx.clearRect(x, y, w, h);
  return canvas.toDataURL();
}

/**
 * SVG för mörkret och skenet. `clip` är attribut som begränsar vägens del till vägarna och
 * `buildings` rutor där den inte syns (i bilden i stället för ett klipp till: billigare att rita).
 */
export function lightsSvg(lamps, buildings, clip) {
  const size = `width="${WORLD_W}" height="${WORLD_H}"`;
  const layer = (darkness, glow, holes) =>
    cones
      ? `<image ${size} preserveAspectRatio="none" href="${paint(lamps, darkness, glow, holes)}"/>`
      : `<rect ${size} fill="${COLOR.bg}" opacity="${darkness}"/>`;
  return `${layer(NIGHT, (cone) => cone(2, GROUND_GLOW))}<g ${clip}>${layer(ROAD_SHADE, (cone, lamp) => cone(1.4, lamp.ring ? RING_GLOW : 1), buildings)}</g>`;
}
