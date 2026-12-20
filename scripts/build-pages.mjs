// Skriver sajtens undersidor (tjanster/, fordon/, kontakt/) från index.html.
// Alla sidor har samma innehåll och kod (världen med alla kort); de skiljer sig bara i
// titel, beskrivning, startstopp (data-page) och <base href="../"> så att alla relativa
// adresser pekar på sajtens rot. Sidornas uppgifter finns i js/pages.js.
// Redigera bara index.html och kör: npm run stamp (som också kör detta skript).
// `--check` avslutar med fel om någon undersida är inaktuell.
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PAGES } from '../js/pages.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const source = readFileSync(root + 'index.html', 'utf8');
const check = process.argv.includes('--check');

/** Byter ett attributvärde i den enda taggen som matchar `pattern` (fel om den saknas). */
function replaceOnce(html, pattern, replacement, what) {
  if (!pattern.test(html)) throw new Error(`build-pages: hittar inte ${what} i index.html`);
  return html.replace(pattern, replacement);
}

const attr = (text) => text.replace(/&/g, '&amp;').replace(/"/g, '&quot;');

let stale = false;
for (const [key, page] of Object.entries(PAGES)) {
  if (key === 'hem') continue;
  let html = source;
  html = replaceOnce(
    html,
    /<!doctype html>\n/,
    '<!doctype html>\n<!-- Genererad från index.html av scripts/build-pages.mjs – redigera index.html och kör npm run stamp -->\n',
    'doctype',
  );
  html = replaceOnce(
    html,
    /<html lang="sv" data-page="hem">/,
    `<html lang="sv" data-page="${key}">`,
    'html-taggen',
  );
  html = replaceOnce(html, /<base href="\.\/" \/>/, '<base href="../" />', 'base-taggen');
  html = replaceOnce(html, /<title>[^<]*<\/title>/, `<title>${attr(page.title)}</title>`, 'title');
  html = replaceOnce(
    html,
    /(name="description"\s+content=")[^"]*(")/,
    `$1${attr(page.description)}$2`,
    'meta description',
  );
  html = replaceOnce(
    html,
    /(property="og:title" content=")[^"]*(")/,
    `$1${attr(page.title)}$2`,
    'og:title',
  );
  html = replaceOnce(
    html,
    /(property="og:description"\s+content=")[^"]*(")/,
    `$1${attr(page.description)}$2`,
    'og:description',
  );

  const file = `${root}${page.path}index.html`;
  const before = existsSync(file) ? readFileSync(file, 'utf8') : '';
  if (html === before) continue;
  if (check) {
    console.error(`${page.path}index.html är inaktuell – kör: npm run stamp`);
    stale = true;
  } else {
    mkdirSync(root + page.path, { recursive: true });
    writeFileSync(file, html);
    console.log(`${page.path}index.html: skriven`);
  }
}
if (stale) process.exit(1);
