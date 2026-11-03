import importlib.util
import json
import sqlite3
import tempfile
import unittest
from contextlib import closing
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('catalogue_db',ROOT/'scripts/catalogue_db.py')
module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
class CatalogueDatabaseTest(unittest.TestCase):
    def test_static_export_matches_database(self):
        data=module.read_catalogue(ROOT/'kyoto-gardens/database/catalogue.sqlite3')
        self.assertEqual(data,json.loads((ROOT/'kyoto-gardens/gardens.json').read_text()))
    def test_new_place_without_video_photos_or_dates_can_be_exported(self):
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)/'catalogue.sqlite3'
            with closing(sqlite3.connect(ROOT/'kyoto-gardens/database/catalogue.sqlite3')) as source:
                with closing(sqlite3.connect(path)) as db: source.backup(db)
            with closing(sqlite3.connect(path)) as db, db:
                db.execute('PRAGMA foreign_keys=ON')
                db.execute("INSERT INTO places(id,catalogue_number,name,kana,kind,lat,lng,school_id,maps_query,reviewed) VALUES (?,?,?,?,?,?,?,?,?,?)",('new-independent-place',101,'新項目','しんこうもく','garden',35,135.7,'unknown','新項目 京都','2026-11-03'))
            new=module.read_catalogue(path)[-1]
            self.assertEqual(new['id'],'new-independent-place')
            self.assertEqual(new['appearances'],[])
            self.assertEqual(new['photos'],[])
            self.assertIsNone(new['time'])
            self.assertIsNone(new['history']['built']['yearStart'])
if __name__=='__main__':unittest.main()
