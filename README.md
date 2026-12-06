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

After editing either viewer’s JavaScript, run `python3 scripts/garden_modules.py --write` and commit the updated module URLs in both pages. `npm test` checks them before publication.

[Open the interactive garden](https://vibertthio.com/buddhism/ryoan-ji/). Explore the rock garden from the veranda, enter the hōjō and wooden pavilion, or visit the tsukubai court and Kyōyōchi Pond. Drag or pinch to explore on a phone. A headset browser with immersive WebXR can enter the same model at human scale. Trigger presses visit the next station, the left stick moves and the right stick turns.

The **Garden studio** generates repeatable studies of sanzon triads, receding ridges, open gravel and dry cascades. Choose a recipe and **Generate variation**, or enter a seed. In **Stones & groups**, select a stone on the plan, double-click one in 3D, or use the selector. You can add a companion, extend a group, place a triad or reclining pair, thin a group, or clear a whole group to open space. Undo and redo work across the studio and precision editor.

**Surface** offers six rakes and four moss treatments. The reference rake wraps the tines around the moss and low bare stones, cuts a separate outer furrow around each group and turns along the perimeter. **Restore reference** returns the original bed, stones and surface. **Dimensions & JSON** also edits walls, buildings and grounds, and imports or exports an entire layout. Both temples save edits locally in your browser.

Each unit is one metre. The gravel bed is centred at the origin, Y is up, positive X points west and positive Z points north toward the veranda. Rotations and rake angles use degrees. Resizing the bed in the form moves the stone centres proportionally. In a JSON layout their coordinates are explicit.

Use the browser console to change the model directly.

```js
window.ryoanji.generate('sanzon', 604);
window.ryoanji.edit('companion', 0, 125); // operation, zero-based working stone, seed
const garden = window.ryoanji.getConfig();
garden.sand.pattern = 'waves';
garden.sand.spacing = 0.24;
garden.stones[2].height = 1.45;
garden.wall.pattern = 'strata';
window.ryoanji.setConfig(garden);
window.ryoanji.setView('pavilion');
```

The starting model follows the documented 250 m² gravel bed and the five stone groups. Rock forms, architecture and outer grounds are interpretive, with a compressed route to the pond. The field notes inside the viewer link to the plan and photographic references. The directional and local raking patterns build on [Vibert’s Karesansui experiment](https://github.com/vibertthio/karesansui). The site serves its own copy of Three.js r180 and OrbitControls under their [MIT licence](ryoan-ji/vendor/THREE-LICENSE.txt).

## Kennin-ji in 3D and VR

[Explore Kennin-ji](https://vibertthio.com/buddhism/kennin-ji/). Walk the galleries around Chōon-tei and the ○△□ Garden, look out over Daiō-en from the hōjō, then visit the Tōyōbō tea garden, Dharma hall and Sanmon gate. The temple overview and clickable precinct plan connect the viewpoints. Desktop, touch and immersive navigation share the same scene.

Use **Dimensions & JSON** to adjust the gardens, galleries, tea room and main buildings. Coordinates here use +X east and +Z south, in metres. The field notes credit the temple map, visitor plan and the Smithsonian’s public-domain Sōtatsu paintings adapted for the model’s Dharma hall ceiling. Kennin-ji’s actual ceiling is Junsaku Koizumi’s 2002 twin-dragon painting. The precinct dimensions are interpretive.

```js
const temple = window.kenninji.getConfig();
temple.choon.season = 'autumn';
temple.forms.ringRadius = 1.8;
window.kenninji.setConfig(temple);
window.kenninji.setView('forms');
```

### Seasons and weather at both temples

**Season** changes the deciduous trees and **Weather** sets the sky and precipitation. With **Seasonal** weather, selecting winter brings snow. You can also choose clear skies, overcast, mist, rain or snow in any season. Rain and snowfall can be paused, and start paused for visitors who prefer reduced motion.

The address bar and the link to the other temple carry your chosen season and weather. Try [snow at Ryōan-ji](https://vibertthio.com/buddhism/ryoan-ji/?season=winter&weather=snow) or [autumn rain at Kennin-ji](https://vibertthio.com/buddhism/kennin-ji/?season=autumn&weather=rain). Both viewers also accept `setClimate` in the browser console.

```js
window.ryoanji.setClimate({ season: 'winter', weather: 'snow' });
window.kenninji.setClimate({ season: 'summer', weather: 'mist' });
```
