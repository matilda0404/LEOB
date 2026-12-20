/*
 * Sajtens fyra sidor. Varje sida är en egen HTML-fil som scripts/build-pages.mjs skriver
 * från index.html; alla laddar samma värld men börjar vid sitt eget stopp.
 * Läses både av webbläsaren (adress och titel vid sidbyte) och av byggskriptet (Node),
 * så filen får inte röra DOM:en när den laddas.
 */
export const PAGES = {
  hem: {
    path: './',
    start: 'hem',
    title: 'LEOB AB – Linräckesspecialisten i Gamleby, Västervik',
    description:
      'LEOB AB i Gamleby utanför Västervik bygger, monterar och reparerar vägräcken och linräcken sedan 1999 – i hela Sverige och utomlands, med egen TMA-bil för en säker arbetsplats.',
  },
  tjanster: {
    path: 'tjanster/',
    start: 'akut',
    title: 'Tjänster – vägräcken, linräcken och reparationer | LEOB AB',
    description:
      'Nya vägräcken, linräcken, reparation av påkörda räcken och säker arbetsplats med TMA-bil. LEOB AB utför uppdrag i hela Sverige och utomlands.',
  },
  fordon: {
    path: 'fordon/',
    start: 'fordon',
    title: 'Fordon och maskiner | LEOB AB',
    description:
      'LEOB AB:s egna fordon och maskiner för montage och reparation av vägräcken och linräcken: montagebilar, prylbil, TMA-bil, lastbilssläp och lastmaskin.',
  },
  kontakt: {
    path: 'kontakt/',
    start: 'kontakt',
    title: 'Kontakta oss | LEOB AB',
    description:
      'Kontakta LEOB AB i Gamleby utanför Västervik om vägräcken, linräcken och reparationer. Ring Niclas, Björn eller Anders direkt.',
  },
};

/** Sidans adress, räknad från sajtens rot (undersidorna har <base href="../">). */
export const pageUrl = (key) => new URL(PAGES[key].path, document.baseURI).href;

/** Sidan som adressen i webbläsaren pekar på (okänd adress: Hem). */
export function pageFromLocation() {
  const path = location.pathname.replace(/index\.html$/, '');
  for (const key in PAGES) {
    if (new URL(pageUrl(key)).pathname === path) return key;
  }
  return 'hem';
}
