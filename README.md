# LEOB AB – webbplats

Webbplatsen för **LEOB AB – linräckesspecialisten**. Sajten är en interaktiv karta där besökaren "kör" en bil längs vägarna genom att scrolla. Innehållet – om företaget, tjänster, fordon och kontakt – ligger som kort längs vägen, och kameran zoomar och panorerar efter bilen.

Det är en **statisk sajt** (HTML, CSS, JavaScript och SVG) utan byggsteg. Node behövs bara för utvecklingsverktygen.

## Kom igång – steg för steg

1. **Installera Node.js LTS** från <https://nodejs.org> (välj "LTS"). Kontrollera i en terminal:
   ```bash
   node -v
   npm -v
   ```
2. **Öppna mappen i VS Code:** _File → Open Folder…_ och välj `leob-ab`.
3. **Installera rekommenderade tillägg:** VS Code frågar automatiskt – klicka _Install All_. (Annars: Kommandopaletten → _Extensions: Show Recommended Extensions_.) Tilläggen är Prettier, ESLint, Stylelint, Live Preview, Playwright Test och Claude Code.
4. **Installera utvecklingsverktygen** (öppna terminalen med _Terminal → New Terminal_):
   ```bash
   npm install
   ```
5. **Ladda ner testwebbläsarna** (en gång per dator):
   ```bash
   npx playwright install
   ```
6. **Starta en lokal server:**
   ```bash
   npm run dev
   ```
   Öppna <http://localhost:8080> i webbläsaren.
7. **Kör testerna** (6 skärmbredder × Chromium, Firefox och WebKit):
   ```bash
   npm test
   ```
   Se rapporten med `npx playwright show-report`.
8. **Formatera och kontrollera koden:**
   ```bash
   npm run format   # Prettier formaterar alla filer
   npm run lint     # ESLint (js/), Stylelint (css/) och Prettier-kontroll
   ```
   Prettier körs även automatiskt när du sparar i VS Code.

## Filstruktur

```
leob-ab/
├── index.html            # Markup: header, kartvärlden med kort, modaler
├── css/                  # Stilar, uppdelade per ansvar
├── js/                   # JavaScript som ES-moduler, uppdelade per ansvar (main.js startar)
├── img/                  # Bilder och SVG-grafik
├── assets/original/      # Originalbilder i full upplösning, används inte direkt av sajten
├── tests/                # Playwright-tester
├── .claude/agents/       # Claude Code-agentteamet
├── .vscode/              # Editorinställningar och rekommenderade tillägg
├── CLAUDE.md             # Riktlinjer för Claude Code: konventioner, brand, arbetssätt
├── package.json          # Skript och utvecklingsberoenden
└── playwright.config.js  # Testkonfiguration
```

## Arbeta med Claude Code och agentteamet

Projektet har ett team av specialiserade agenter i `.claude/agents/`. Claude Code läser `CLAUDE.md` automatiskt och kan delegera till agenterna. Teamet arbetar i cykeln **bygg → testa → granska → åtgärda**.

| Agent              | Ansvar                                          |
| ------------------ | ----------------------------------------------- |
| `arkitekt`         | Samordning, struktur, beroenden                 |
| `html-seo`         | HTML, semantik och SEO                          |
| `css-designsystem` | CSS, designsystem, responsivitet                |
| `javascript`       | Kartmotorn och interaktivitet                   |
| `tillganglighet`   | Tillgänglighet enligt WCAG 2.2 AA               |
| `prestanda`        | Laddtid och bildfrekvens                        |
| `qa-testare`       | Playwright-tester i alla bredder och webbläsare |
| `kodgranskare`     | Granskar ändringar                              |
| `ux-skribent`      | Svenska texter                                  |

Starta Claude Code (via tillägget i VS Code eller `claude` i terminalen) och skriv till exempel:

- "Använd agenten **qa-testare** för att testa alla skärmstorlekar."
- "Låt **arkitekt** planera en ny sektion för referensprojekt och fördela arbetet i teamet."
- "Be **ux-skribent** förbättra texterna på Tjänster-kortet."
- "Använd **tillganglighet** för att granska sajten mot WCAG 2.2 AA och åtgärda fynden."
- "Be **prestanda** mäta laddtiden och optimera bilderna i img/."
- "Låt **css-designsystem** justera mobillayouten för kontaktkortet och **qa-testare** verifiera i 320 och 375 px."
- "Använd **kodgranskare** för att granska mina senaste ändringar."

## Publicera

Sajten är statisk – det som ska publiceras är `index.html` och `robots.txt` samt mapparna `tjanster/`, `fordon/`, `kontakt/`, `css/`, `js/` och `img/`. Den fungerar på **vilken webbhost som helst**: ett vanligt webbhotell (ladda upp via FTP/SFTP), GitHub Pages, Netlify, Cloudflare Pages, Vercel m.fl. Inget byggsteg behövs; `assets/` (originalbilder), `node_modules/`, `tests/` och konfigurationsfilerna behöver inte laddas upp.

Eftersom JavaScript laddas som ES-moduler måste sidan visas via en webbserver (`http://` eller `https://`), inte genom att dubbelklicka på `index.html`.

## Lägga upp projektet på GitHub

1. Skapa ett nytt, tomt repo på <https://github.com/new> (utan README).
2. I projektmappen:
   ```bash
   git init
   git add .
   git commit -m "Första versionen"
   git branch -M main
   git remote add origin https://github.com/<ditt-konto>/leob-ab.git
   git push -u origin main
   ```
   (`node_modules/`, testresultat och zip-filer ignoreras via `.gitignore`.)
