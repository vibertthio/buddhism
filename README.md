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
