"""Builds data/image_map.json: our exercise id -> free-exercise-db id (images only, no personal data).
Usage: python3 -I scripts/build_image_map.py path/to/free-exercise-db-exercises.json
Reviewed by hand: OVERRIDES wins over fuzzy matching. null means no good match (text fallback)."""
import json, re, sys, difflib
fedb = json.load(open(sys.argv[1]))
seed = json.load(open('data/exercises_seed.json'))['exercises']
names = {e['name']: e for e in fedb}
norm = lambda s: re.sub(r'[^a-z0-9 ]', '', s.lower().replace('-', ' '))
OVERRIDES = json.load(open('scripts/image_overrides.json')) if __import__('os').path.exists('scripts/image_overrides.json') else {}
out, unmatched = {}, []
for ex in seed:
    if ex['id'] in OVERRIDES:
        out[ex['id']] = OVERRIDES[ex['id']]; continue
    q = norm(re.sub(r'\(.*?\)', '', ex['name']))
    best = difflib.get_close_matches(q, [norm(n) for n in names], n=1, cutoff=0.82)
    if best:
        hit = next(e for n, e in names.items() if norm(n) == best[0])
        out[ex['id']] = hit['id']
    else:
        out[ex['id']] = None; unmatched.append((ex['id'], ex['name']))
by_id = {e['id']: e for e in fedb}
out = {k: ({'id': v, 'n': len(by_id[v]['images'])} if v else None) for k, v in out.items()}
json.dump(out, open('data/image_map.json', 'w'), indent=1)
print(len([v for v in out.values() if v]), 'with images,', len([v for v in out.values() if not v]), 'text only')
for u in unmatched: print(' ', u)
