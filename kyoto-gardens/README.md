# Kyoto gardens

An expandable catalogue of Kyoto temples and gardens, starting with the 100 entries and 300 video stills from the two supplied HTML exports.

Run `python3 scripts/serve.py --port 8766` from the repository root and open [the catalogue](http://127.0.0.1:8766/kyoto-gardens/). No build step or Google API key is required. Leaflet, its clustering plugin, and OpenStreetMap tiles require an internet connection; the catalogue remains usable if the map scripts fail.

## Views and controls

- **Map**: turn off “合併鄰近標記” to retain individual dots at every zoom. Markers at identical coordinates can overlap. “地圖總覽” fits the filtered results.
- **Sort** (`?view=sort`): compare founding/construction, garden creation, latest recorded rebuilding, current Buddhist school, pronunciation, or video order. Click a column header or use the sidebar controls. Unknown and incomparable years stay last in either direction.
- **Time distribution** (`?view=time`): choose a date field and 50-, 100-, or 200-year bins. Click a bar to filter the other views. Counts represent catalogue entries, including distinct gardens at the same temple, rather than unique temples or all Kyoto temples.
- Drag the divider to resize the right pane. With the divider focused, left/right arrows resize it and Home restores the default width. Narrow screens use a stacked layout.
- Up/down arrows visit adjacent entries in the current filtered order. They leave typing and native select controls alone. A particular entry can be linked as `#garden-54`.
- “↑↓ 固定地圖” is on by default: arrows and the previous/next buttons update the selected gold marker and tooltip without panning or zooming, including when nearby markers are clustered. Turn it off to follow each place. Clicking a catalogue entry still focuses it; use “地圖總覽” to see places outside the current view.
- Kana appears beside names in the list, table, marker tooltip, and details. Search accepts hiragana or katakana. Each imported row has a timestamp linking to its original video segment.
- Width, fixed-map navigation, marker clustering, view, sort, and school preferences are saved in the browser.

## On phones

The catalogue uses one scrolling page on narrow screens. The view tabs stay within reach; “排序與篩選” expands the search options. Sort results and practice progress become labeled cards, and the time chart scrolls sideways. Tapping a place opens its details; previous/next buttons and “清單” support touch navigation. Larger controls, readable form text, and safe-area spacing cover the flashcards and source credits too.

Published pages: [catalogue](https://vibertthio.com/buddhism/kyoto-gardens/) and [flashcards](https://vibertthio.com/buddhism/kyoto-gardens/flashcards/). The Pages site deploys from `main`. To move existing practice progress from localhost to a phone, export it on the old page and import that JSON on the phone; each browser and origin keeps its own progress.

## Photo flashcards

Open [庭園記憶](http://127.0.0.1:8766/kyoto-gardens/flashcards/) or choose “影像卡” from the map's navigation. Guess a place from its image, reveal the Japanese name and kana, then rate the recall. Enter/Space reveals; keys 1–4 grade a revealed card. Choose round size, due-only/due-plus-new/random practice, school, and video/extra/mixed photos.

The initial deck uses all 300 original frames plus **26 curated Wikimedia Commons photographs for 17 places**. Extra photos are stored under `external-photos/` with stable place IDs, author, source page, license, retrieval date, and SHA-256 in `external-photos.json`. They are unmodified, uncropped Wikimedia thumbnails displayed with attribution. The source pages identify the actual place; ambiguous close-ups and mismatched temples were excluded. These are not Google Maps photos. Google Images is available as a discovery link after revealing an answer; search thumbnails are not scraped into the deck.

Add future extra photographs to this manifest with complete source/credit/license fields and a matching place ID. Preserve the images' individual licenses; the flashcards' source page lists all credits. Video-only and extra-only modes restrict the eligible pool, while mixed mode uses extra photos where available. Missing or broken images can be switched or skipped without changing that place's schedule.

`flashcards/repetition.mjs` implements a simple interval scheduler: Again → 10 minutes, plus one retry after up to three other questions in the round; new Good → 1 day; new Easy → 4 days. Later successful recalls grow the interval using a bounded ease factor; Hard grows it slowly and Again resets it. Intervals cap at 365 days. A retry shares the same place record and updates its next due date. Random practice also updates schedules. First-attempt recall counts Hard/Good/Easy, excluding retries and skipped attempts from that percentage.

Progress, typed guesses, completed/partial round logs, current queue, and draft answer persist in localStorage under `kyoto-gardens-practice-v1`. Reloading or pausing preserves the active round. The progress page shows each place's review count, lapses, and next due date. Export/import JSON backups are supported; imports are validated and confirmed before replacing local progress. Nothing is sent to a progress server. Storage is specific to the browser and origin (including port), so keep a consistent URL and export before clearing browser data.

`npm test` covers interval changes, due selection, retry limits, first-attempt scoring, partial rounds, backup validation, kana aliases, and extra-photo provenance and bytes. Browser checks use a separate localhost port so test attempts do not populate the user's practice history.

## Editing the database

`database/catalogue.sqlite3` is the source of truth. `database/schema.sql` documents its schema; `gardens.json` is a generated browser export. The static site needs no database server.

```sh
# After editing the SQLite database:
npm run catalogue:export
npm run catalogue:check
npm test
```

Commit the database and regenerated JSON together. Use SQLite foreign-key checking in any editing connection (`PRAGMA foreign_keys = ON`). Stable place IDs are independent of names or video position. The catalogue number is a unique, stable display/link identifier.

- `places`: names, kana, aliases, coordinates, current affiliation, original notes, and optional parent/site grouping.
- `schools`: broad current school families; `places.denomination` records a more specific branch. Independent temples retain their current classification and explanatory notes. Non-temple places, Shinto shrines, and unresolved affiliations are distinct categories.
- `historical_events`: separately scoped founding/construction (`built`), garden creation (`garden`), and rebuilding/restoration/relocation (`rebuilt`) records.
- `sources`, `place_sources`, `event_sources`: citations for history and affiliations.
- `videos`, `appearances`, `photos`: optional media associated with places. A new place can have no video, photos, or established dates; it will still appear in all applicable views.
- `relationships`: links between places with an explanation.

A minimal new record requires a unique ID and catalogue number, name, kind, coordinates, school ID (use `unknown` if unresolved), a locality-aware Maps query, and review date. Add kana where verified. Store citations and date events when established; do not fill unknown years with zero or a guessed date. `tests/catalogue_db_test.py` exercises a new entry without media or dates.

## Historical dates and sources

`date_text` preserves a source's wording and uncertainty. `scope` states the building, garden, founding, restoration, or relocation concerned: a temple's founding year is not the age of every surviving structure. Rebuilding records are not a complete conservation chronology. An empty rebuilding list means no dated event was established, not that the site was never rebuilt.

Numeric `year_start`, `year_end`, and `precision` support comparison without erasing the display text. Closed ranges use their start year. Period-only dates, disputed dates, open-ended dates, and unknowns are excluded from numerical distributions and placed last when sorting. Estimated and traditional dates can be included or excluded from the histogram. “Latest rebuilding” means the latest comparable event in this database, not a claim about all conservation work.

Every initial entry exposes founding and rebuilding fields and a Google Maps link. The initial historical pass leaves 5 founding dates and 28 sets of dated rebuilding events unconfirmed. Many other dates are periods or qualified estimates. Sources were consulted on 2026-11-03, prioritizing temple, government, cultural heritage, and landscape association publications. A few lesser-documented sites cite secondary on-site reports and retain unknown dates.

Photos remain byte-for-byte copies of the supplied video stills. The original notes are retained as study notes with corrections where established; they are not a fully reverified scholarly catalogue. Corrections include 瑞峯院's spelling, 友禅苑's identity as a Chion-in garden, 圓通寺's imperial-villa origin, and several distinctions between founding, garden creation, and construction. Future corrections should cite an appropriate source and preserve uncertainty.

Most coordinates are inherited from the original map and may be approximate. 鹿王院 was corrected to **35.016477, 135.684627** using the user's approximate location on 2026-11-03, with provenance retained in `location_note`. Google Maps links use place names and parent-temple/locality context rather than treating coordinates as exact entrances.

## Original files and verification

`originals/` preserves both unchanged exports; `originals/sha256.json` records their hashes. They are historical snapshots, separate from the enriched catalogue.

`npm test` checks original entries and all 300 photo bytes against the supplied export, source references and date scopes, relationships, Maps URLs, original-file hashes, sorting, histogram exclusions, kana search, keyboard ordering, corrected coordinates, and database/export consistency. It also verifies that a new entry can be added without a video. The existing listening timeline tests still run.
