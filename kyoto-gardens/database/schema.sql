PRAGMA foreign_keys = ON;
CREATE TABLE metadata (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE schools (
  id TEXT PRIMARY KEY, label TEXT NOT NULL, buddhist INTEGER NOT NULL CHECK (buddhist IN (0,1)), color TEXT NOT NULL
);
CREATE TABLE sources (id INTEGER PRIMARY KEY, title TEXT NOT NULL, url TEXT NOT NULL, UNIQUE(title,url));
CREATE TABLE places (
  id TEXT PRIMARY KEY, catalogue_number INTEGER NOT NULL UNIQUE,
  name TEXT NOT NULL, kana TEXT NOT NULL DEFAULT '', romaji TEXT NOT NULL DEFAULT '', kind TEXT NOT NULL,
  parent_id TEXT REFERENCES places(id), site_group TEXT NOT NULL DEFAULT '',
  lat REAL NOT NULL CHECK(lat BETWEEN -90 AND 90), lng REAL NOT NULL CHECK(lng BETWEEN -180 AND 180),
  location_note TEXT NOT NULL DEFAULT '',
  approximate INTEGER NOT NULL DEFAULT 1 CHECK(approximate IN (0,1)),
  school_id TEXT NOT NULL REFERENCES schools(id), denomination TEXT NOT NULL DEFAULT '',
  affiliation_note TEXT NOT NULL DEFAULT '',
  styles_json TEXT NOT NULL DEFAULT '[]', aliases_json TEXT NOT NULL DEFAULT '[]',
  era TEXT NOT NULL DEFAULT '', features TEXT NOT NULL DEFAULT '', techniques TEXT NOT NULL DEFAULT '',
  story TEXT NOT NULL DEFAULT '', changes TEXT NOT NULL DEFAULT '',
  maps_query TEXT NOT NULL, reviewed TEXT NOT NULL
);
CREATE TABLE place_sources (
  place_id TEXT NOT NULL REFERENCES places(id) ON DELETE CASCADE,
  source_id INTEGER NOT NULL REFERENCES sources(id), role TEXT NOT NULL CHECK(role IN ('history','affiliation')),
  position INTEGER NOT NULL, PRIMARY KEY(place_id, role, position)
);
CREATE TABLE historical_events (
  id INTEGER PRIMARY KEY, place_id TEXT NOT NULL REFERENCES places(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK(kind IN ('built','garden','rebuilt')), position INTEGER NOT NULL,
  date_text TEXT, scope TEXT NOT NULL, year_start INTEGER, year_end INTEGER,
  precision TEXT NOT NULL CHECK(precision IN ('exact','range','approximate','traditional','multiple','disputed','before','after','period','unknown')),
  CHECK(year_start IS NULL OR year_end IS NULL OR year_start <= year_end),
  UNIQUE(place_id,kind,position)
);
CREATE TABLE event_sources (event_id INTEGER NOT NULL REFERENCES historical_events(id) ON DELETE CASCADE,
  source_id INTEGER NOT NULL REFERENCES sources(id), position INTEGER NOT NULL, PRIMARY KEY(event_id,position));
CREATE TABLE videos (id TEXT PRIMARY KEY, title TEXT NOT NULL, url TEXT NOT NULL);
CREATE TABLE appearances (
  place_id TEXT NOT NULL REFERENCES places(id) ON DELETE CASCADE, video_id TEXT NOT NULL REFERENCES videos(id),
  position INTEGER, seconds INTEGER NOT NULL CHECK(seconds>=0), PRIMARY KEY(place_id,video_id,seconds)
);
CREATE TABLE photos (
  id INTEGER PRIMARY KEY, place_id TEXT NOT NULL REFERENCES places(id) ON DELETE CASCADE,
  path TEXT NOT NULL, position INTEGER NOT NULL, video_id TEXT REFERENCES videos(id), UNIQUE(place_id,position)
);
CREATE TABLE relationships (
  place_id TEXT NOT NULL REFERENCES places(id) ON DELETE CASCADE, target_id TEXT NOT NULL REFERENCES places(id),
  reason TEXT NOT NULL, position INTEGER NOT NULL, PRIMARY KEY(place_id,target_id)
);
CREATE INDEX event_dates ON historical_events(kind,year_start);
CREATE INDEX place_school ON places(school_id);
