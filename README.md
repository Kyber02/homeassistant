# Home Assistant cards

A collection of custom dashboard cards for Home Assistant. Each card is a single JavaScript file with no build step and no dependencies.

## Cards

| Card | Description |
|---|---|
| [Litter-Robot Card](cards/litter-robot-card/) | Status, waste drawer and litter levels, per-cat weight and visits, and controls for a Whisker Litter-Robot |

## Installing a card

1. Copy the card's `.js` file to `/config/www/` on your Home Assistant.
2. Go to **Settings → Dashboards → ⋮ → Resources → Add resource**:
   - URL: `/local/<card-file>.js?v=<version>`
   - Type: **JavaScript module**
3. Refresh the browser and add the card to a dashboard. It's listed in the card picker.

When you update a card, bump the `?v=` number in its resource URL so browsers load the new version.

Each card's README has its configuration options and examples.

## Repository layout

```
cards/
  <card-name>/
    <card-name>.js   The card. This is the file you install.
    README.md        Options and examples
    preview.html     The card rendered with mock data, outside Home Assistant
    preview.png      Screenshot used in the README
dev/
  ha-preview.js      Stand-ins for Home Assistant's elements, shared by the previews
  preview.css        Home Assistant's light and dark theme colours
  build-icons.mjs    Collects the icons the cards use into mdi-icons.js
  mdi-icons.js       Generated; lets previews draw icons
```

## Previewing a card

From the repository root:

```bash
npm install
```

```bash
npm run preview
```

Then open `http://localhost:8765/cards/<card-name>/preview.html`, for example <http://localhost:8765/cards/litter-robot-card/preview.html>.

## Adding a card

1. Create `cards/<card-name>/<card-name>.js` defining a custom element named `<card-name>`, and register it in `window.customCards` so it appears in the card picker.
2. Add a `README.md` with the card's options, and a `preview.html` that loads `../../dev/preview.css`, `../../dev/mdi-icons.js` and `../../dev/ha-preview.js`, then calls `HAPreview.mount(...)` with a mock `hass`. The Litter-Robot card's preview is a working example.
3. If the card uses new `mdi:` icons, run `npm run icons`.
4. Add the card to the table above.
