# Buddhism Interactive Reading Library

An interactive Traditional Chinese reading library for Buddhist sutras, classical prose, poetry, and related stories.

## Features

- Diamond Sutra and Heart Sutra readers
- Sentence-level hover and click explanations
- Chapter navigation and keyboard shortcuts
- Single-chapter and continuous-scroll views
- Collapsible table of contents and explanation panel
- Light, dark, and system themes
- Global Traditional Chinese and Simplified Chinese preference
- Responsive desktop and mobile layout

## Architecture

- `app.js` — shared reader module and interaction logic
- `styles.css` — shared reader design
- `language.js` — shared Traditional/Simplified Chinese preference and conversion
- `data/diamond-sutra.json` — Diamond Sutra content
- `data/heart-sutra.json` — Heart Sutra content
- `diamond-sutra/` and `heart-sutra/` — thin reader entry pages

Serve the directory with a local web server, or visit the GitHub Pages site.

## Kyoto gardens and photo practice

Explore the [live catalogue](https://vibertthio.com/buddhism/kyoto-gardens/) or [photo flashcards](https://vibertthio.com/buddhism/kyoto-gardens/flashcards/) on a phone or desktop. The catalogue has 100 places with kana, sourced dates, schools, Maps links, sortable cards, and a time distribution. Flashcards combine 300 original video images with 26 credited Commons photos, resumable rounds, spaced repetition, and progress backups.

The site publishes from `main` through GitHub Pages. Practice history stays in each browser. Use Export on localhost and Import on the phone to transfer an existing history; it does not sync automatically. See the [catalogue editing guide](kyoto-gardens/README.md) for database and photograph maintenance.

For local development, run `npm start` and open `http://127.0.0.1:8766/kyoto-gardens/`. Run `npm test` and `npm run catalogue:check` before publishing. No build step or API key is required.

## Ryōan-ji in 3D and VR

[Open the interactive garden](https://vibertthio.com/buddhism/ryoan-ji/). Explore the rock garden from the veranda, enter the hōjō and wooden pavilion, or visit the tsukubai court and Kyōyōchi Pond. Drag or pinch to explore on a phone. A headset browser with immersive WebXR can enter the same model at human scale. Trigger presses visit the next station, the left stick moves and the right stick turns.

**Edit garden** changes the stone layout, moss, rake, walls, buildings and grounds. Select a rock in the site plan or double-click one in the 3D scene to edit it. Changes are saved in this browser. The JSON tab imports and exports a complete layout. Load original followed by Apply changes restores the published study.

Each unit is one metre. The gravel bed is centred at the origin, Y is up, positive X points west and positive Z points north toward the veranda. Rotations and rake angles use degrees. Resizing the bed in the form moves the stone centres proportionally. In a JSON layout their coordinates are explicit.

Use the browser console to change the model directly.

```js
const garden = window.ryoanji.getConfig();
garden.sand.pattern = 'waves';
garden.sand.spacing = 0.24;
garden.stones[2].height = 1.45;
garden.wall.pattern = 'strata';
window.ryoanji.setConfig(garden);
window.ryoanji.setView('pavilion');
```

The starting model follows the documented 250 m² gravel bed and the five stone groups. Rock forms, architecture and outer grounds are interpretive, with a compressed route to the pond. The field notes inside the viewer link to the plan and photographic references. The directional and local raking patterns build on [Vibert’s Karesansui experiment](https://github.com/vibertthio/karesansui). The site serves its own copy of Three.js r180 and OrbitControls under their [MIT licence](ryoan-ji/vendor/THREE-LICENSE.txt).
