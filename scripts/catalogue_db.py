#!/usr/bin/env python3
"""Export the local SQLite catalogue for the static views; no server/API is needed."""
import argparse
import json
import sqlite3
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1] / 'kyoto-gardens'

def read_catalogue(path):
    db = sqlite3.connect(f'{Path(path).resolve().as_uri()}?mode=ro', uri=True)
    db.row_factory = sqlite3.Row
    problems = db.execute('PRAGMA foreign_key_check').fetchall()
    if problems: raise ValueError(f'Invalid database references: {problems}')
    integrity = db.execute('PRAGMA integrity_check').fetchone()[0]
    if integrity != 'ok': raise ValueError(integrity)
    sources = {r['id']: {'title':r['title'],'url':r['url']} for r in db.execute('SELECT * FROM sources')}
    schools = {r['id']:dict(r) for r in db.execute('SELECT * FROM schools')}
    numbers = dict(db.execute('SELECT id,catalogue_number FROM places'))
    output = []
    for p in db.execute('SELECT * FROM places ORDER BY catalogue_number').fetchall():
        pid = p['id']
        source_ids = [r[0] for r in db.execute("SELECT source_id FROM place_sources WHERE place_id=? AND role='history' ORDER BY position",(pid,))]
        history = {'built':None,'garden':None,'rebuilt':[], 'sources':[sources[i] for i in source_ids], 'reviewed':p['reviewed']}
        for event in db.execute('SELECT * FROM historical_events WHERE place_id=? ORDER BY kind,position',(pid,)):
            refs = [r[0] for r in db.execute('SELECT source_id FROM event_sources WHERE event_id=? ORDER BY position',(event['id'],))]
            fact = {'date':event['date_text'],'scope':event['scope'],'sources':[source_ids.index(i) for i in refs],
                    'yearStart':event['year_start'],'yearEnd':event['year_end'],'precision':event['precision']}
            if event['kind']=='rebuilt': history['rebuilt'].append(fact)
            else: history[event['kind']]=fact
        unknown={'date':None,'scope':'尚未建立年代紀錄。','sources':[],'yearStart':None,'yearEnd':None,'precision':'unknown'}
        history['built']=history['built'] or unknown.copy(); history['garden']=history['garden'] or unknown.copy()
        affiliation_sources=[sources[r[0]] for r in db.execute("SELECT source_id FROM place_sources WHERE place_id=? AND role='affiliation' ORDER BY position",(pid,))]
        appearances=[{'videoId':r['video_id'],'title':r['title'],'url':r['url'],'position':r['position'],'seconds':r['seconds']} for r in db.execute('SELECT a.*,v.title,v.url FROM appearances a JOIN videos v ON v.id=a.video_id WHERE a.place_id=? ORDER BY v.id,a.seconds',(pid,))]
        # Compatibility fields describe the first video appearance only; new places may have none.
        first = appearances[0] if appearances else None
        seconds = first['seconds'] if first else None
        from urllib.parse import urlencode
        output.append({'id':pid,'n':p['catalogue_number'],'name':p['name'],'kana':p['kana'],'romaji':p['romaji'], 'kind':p['kind'],
            'parentId':p['parent_id'],'siteGroup':p['site_group'], 'lat':p['lat'],'lng':p['lng'],'approx':bool(p['approximate']),'locationNote':p['location_note'],
            'style':'・'.join(json.loads(p['styles_json'])),'aliases':json.loads(p['aliases_json']),
            **{k:p[k] for k in ('era','features','techniques','story','changes')},
            'history':history,'affiliation':{'schoolId':p['school_id'],'school':schools[p['school_id']]['label'],
                'buddhist':bool(schools[p['school_id']]['buddhist']),'color':schools[p['school_id']]['color'],
                'denomination':p['denomination'],'note':p['affiliation_note'],'sources':affiliation_sources},
            'photos':[r[0] for r in db.execute('SELECT path FROM photos WHERE place_id=? ORDER BY position',(pid,))],
            'appearances':appearances,'tsec':seconds,'time':f'{seconds//60}:{seconds%60:02}' if first else None,
            'mapsQuery':p['maps_query'],'mapsUrl':'https://www.google.com/maps/search/?'+urlencode({'api':1,'query':p['maps_query']}),
            'rels':[{'n':numbers[r['target_id']],'id':r['target_id'],'why':r['reason']} for r in db.execute('SELECT * FROM relationships WHERE place_id=? ORDER BY position',(pid,))]})
    db.close()
    return output

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('command', choices=['export','check'])
    parser.add_argument('--database',type=Path,default=ROOT/'database/catalogue.sqlite3')
    parser.add_argument('--output',type=Path,default=ROOT/'gardens.json')
    args=parser.parse_args()
    text=json.dumps(read_catalogue(args.database),ensure_ascii=False,indent=2)+'\n'
    if args.command=='export':
        args.output.write_text(text); print(f'Exported {args.output}')
    elif args.output.read_text()!=text:
        raise SystemExit('The browser JSON is out of date. Run scripts/catalogue_db.py export.')
    else: print('Database integrity, references, and browser export are valid.')
if __name__=='__main__': main()
