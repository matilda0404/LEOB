# CLAUDE.md – LEOB AB:s webbplats

Riktlinjer för Claude Code (och människor) som arbetar i det här projektet.

## Projektöversikt

Webbplats för **LEOB AB – linräckesspecialisten**. Sajten är en **interaktiv karta**: besökaren "kör" en bil längs vägar genom att scrolla (eller svepa). Innehållet (Hem, Om, Utland, Akut, Tjänster, Fordon, Parkering, Kontakt) ligger som kort i en stor "värld" (`#world`) som kameran zoomar och panorerar över. Vid korsningar väljer besökaren väg via skyltar. Det finns även en minikarta och en helskärmskarta för att hoppa direkt till en plats, samt en animerad vägarbetsscen.

Sajten är **statisk** – ren HTML, CSS och JavaScript utan byggsteg. Node används bara för utvecklingsverktyg (server, formatering, lint, test).

### Brytpunkter

Layoutlogiken skiljer sig i både CSS och JS och måste hållas i synk:

| Läge    | Bredd      |
| ------- | ---------- |
| Mobil   | `< 700 px` |
| Platta  | `700–899`  |
| Laptop  | `900–1199` |
| Desktop | `>= 1200`  |

Stora telefoner på tvären (900–999 px breda, högst 500 px höga) räknas som liggande mobil (`isLow` i `js/config.js`), inte som laptop.

## Filstruktur

```
leob-ab/
├── index.html            # All markup: header/nav, världen med kort, modaler (= sidan Hem)
├── tjanster/ fordon/ kontakt/
│                         # index.html i varje: GENERERADE från index.html av
│                         # scripts/build-pages.mjs – redigera aldrig dem direkt
├── scripts/              # stamp-assets.mjs (versionsstämplar), build-pages.mjs (undersidor)
├── css/                  # Stilar uppdelade per ansvar (tokens, bas, layout,
│                         # komponenter, responsivitet)
├── js/                   # ES-moduler uppdelade per ansvar (konfiguration,
│                         # vägar/geometri, bil, kamera, inmatning, UI …)
│                         # med main.js som startpunkt
├── img/                  # Bilder som sajten använder (logotyp, foton i WebP, ljuskäglor)
├── assets/original/      # Originalbilder i full upplösning, används inte direkt av sajten
│                         # (publiceras inte; skala om härifrån vid behov)
├── tests/                # Playwright-tester (responsive.spec.js m.fl.)
├── .claude/agents/       # Agentteamet (en fil per expert)
├── .vscode/              # Rekommenderade tillägg och editorinställningar
├── package.json          # Skript och utvecklingsberoenden
├── playwright.config.js  # Testkonfiguration (3 motorer, lokal server)
├── eslint.config.js      # Lint för JS
├── .stylelintrc.json     # Lint för CSS
└── .prettierrc           # Formatering
```

Exakt fil-för-fil-indelning av `css/` och `js/` framgår av mapparna själva. Uppdatera denna sektion om strukturen ändras.

## Teknikval – vad används till vad, och varför

| Teknik         | Används till                                                     | Varför                                                                 |
| -------------- | ---------------------------------------------------------------- | ---------------------------------------------------------------------- |
| **HTML**       | Struktur och semantik: rubriker, sektioner, navigation, knappar  | Ger tillgänglighet, SEO och fungerar utan JS                           |
| **CSS**        | Layout, färger, typografi, responsivitet, animationer/övergångar | Snabbast och mest robust; animationer på GPU via `transform`/`opacity` |
| **JavaScript** | Bara interaktivitet och kartmotorn (scroll → bil, kamera, val)   | Används där HTML/CSS inte räcker; håller koden liten                   |
| **SVG**        | Grafik: vägar, logotyp, skyltar, scener, ikoner                  | Skarp i alla storlekar, liten, stylbar och animerbar                   |

Inga ramverk och inga onödiga beroenden. Lägg bara till ett beroende efter avstämning med `arkitekt`.

## Kodkonventioner

- **En deklaration/sats per rad** – i JS (`const a = 1;` på egen rad) och i CSS (en egenskap per rad).
- **Kommentarer på svenska**, korta, där logiken inte är självklar (förklara _varför_, t.ex. `/* mobil: bildtext under bilden */`).
- **ES-moduler** (`import`/`export`, `<script type="module">`). Inga globala variabler.
- **Versionsstämplar:** `index.html` laddar css/js med `?v=<hash>` och en import map, så att webbläsarens cache aldrig blandar gamla och nya filer. Kör `npm run stamp` efter varje ändring i `css/` eller `js/` (`npm run lint` failar annars).
- **Fyra sidor:** Hem (`/`), Tjänster (`/tjanster/`), Fordon (`/fordon/`) och Kontakt (`/kontakt/`). Alla laddar samma värld men börjar vid sitt eget stopp; titel, beskrivning och startstopp står i `js/pages.js`. När bilen når en annan menydel byts adressen med `history.pushState` (ingen omladdning), och bakåtknappen kör tillbaka. Alla sidor har `<base>` mot sajtens rot så relativa adresser håller efter adressbytet. Undersidorna skrivs av `npm run stamp` – redigera bara `index.html`.
- **Ny modul i `js/`** kräver en `<link rel="modulepreload" href="js/<fil>.js" />`-rad i `index.html` (och en borttagen modul att raden tas bort), annars laddas modulen sent i en kedja. `tests/modulepreload.spec.js` kontrollerar att listan stämmer med filerna i `js/`.
- **Beskrivande namn** på engelska eller svenska, konsekvent inom en fil. `const` före `let`, aldrig `var`.
- **Behåll id, klasser och `data-*`** som andra delar är beroende av (`#car`, `#world`, `data-stop`, `data-go` …).
- Två mellanslag indrag, LF-radslut, UTF-8 (se `.editorconfig`). Prettier formaterar, ESLint och Stylelint kontrollerar.
- Respektera `prefers-reduced-motion`.

## Brand

### Färger

| Roll             | Färg      | Regel                                                          |
| ---------------- | --------- | -------------------------------------------------------------- |
| Bakgrund         | `#010E0E` |                                                                |
| Display / accent | `#FFEA00` | **Bara** display, utmärkning och telefon – aldrig löpande text |
| Rubrik           | `#F1F1E9` |                                                                |
| Label            | `#96ADC5` |                                                                |
| Brödtext         | `#CACAC9` |                                                                |
| Asfalt           | `#3A3F44` | Vägar på kartan                                                |

### Typsnitt

Typsnitten ligger i `fonts/` och deklareras i `css/fonts.css` (inte Google Fonts), så att texten visas direkt.

- **Kororo** (finns ej som fil → fallback **Barlow**) – rubriker och labels.
- **EB Garamond 400** – brödtext. Brandguiden anger 300, men EB Garamond börjar på 400 (lättaste vikten som finns), så brödtexten använder 400 (`--font-weight-body` i `css/tokens.css`).
- **Barlow 600, VERSALER** – knappar och meny.

## Teamets arbetssätt

Arbetet sker i cykeln **bygg → testa → granska → åtgärda**:

1. **Bygg** – ägande agent gör ändringen.
2. **Testa** – `qa-testare` kör `npm test` (alla bredder och motorer) och `npm run lint`.
3. **Granska** – `kodgranskare`, och vid behov `tillganglighet` och `prestanda`.
4. **Åtgärda** – fynd går tillbaka till ägaren; upprepa tills allt är grönt och godkänt.

Varje agent ändrar bara de filer den äger. `arkitekt` samordnar större uppgifter.

### Agenter (`.claude/agents/`)

| Agent              | Äger / ansvarar för                                           |
| ------------------ | ------------------------------------------------------------- |
| `arkitekt`         | Struktur, beroenden, verktyg, samordning, CLAUDE.md/README    |
| `html-seo`         | `index.html`, semantik, metadata, strukturerad data           |
| `css-designsystem` | `css/`, tokens, layout, responsivitet, animationer            |
| `javascript`       | `js/`, kartmotorn och all interaktivitet                      |
| `tillganglighet`   | WCAG 2.2 AA – granskning och åtgärder                         |
| `prestanda`        | Core Web Vitals, bilder, typsnitt, 60 fps i kartmotorn        |
| `qa-testare`       | `tests/`, Playwright i 320/375/768/1024/1440/1920 × 3 motorer |
| `kodgranskare`     | Granskar diffar (ändrar inte kod)                             |
| `ux-skribent`      | Alla svenska texter, alt-texter, mikrotexter                  |

## Kommandon och test

```bash
npm install              # installera utvecklingsverktyg
npx playwright install   # ladda ner Chromium, Firefox och WebKit (en gång per dator)
npm run dev              # lokal server på http://localhost:8080
npm test                 # Playwright: 6 bredder × Chromium/Firefox/WebKit
npm run test:chromium    # snabbare körning i bara Chromium
npm run lint             # ESLint (js/) + Stylelint (css/) + Prettier-kontroll
npm run format           # Prettier skriver om alla filer
npm run stamp            # versionsstämplar css/js i index.html och skriver undersidorna – kör efter varje ändring
```

Testerna i `tests/responsive.spec.js` kontrollerar för varje bredd att sidan laddar utan `pageerror`, att `body` inte har horisontellt överflöde, att header och logotyp syns, att scroll flyttar bilen (`#car` byter `transform`) och att hamburgarmenyn fungerar under 700 px. `tests/modulepreload.spec.js` kontrollerar att `index.html` förladdar exakt modulerna i `js/`. `tests/pages.spec.js` kontrollerar de fyra sidornas adress, titel och startstopp samt menyklick och bakåtknapp.

Innan en ändring anses klar: `npm run lint` och `npm test` ska vara gröna.
