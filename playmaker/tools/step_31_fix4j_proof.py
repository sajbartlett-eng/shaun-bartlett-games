"""Step 31, fix 4j: each two-step route names its own answers (docs/reports/STEP31_FIX4J_REPORT.md).

On R1 to R5 and P1 to P5: the answer in play with kind 3 as rebuilt (the routes name their answers), and without kind 3
(kinds 1 and 2 only), against the exact answer (fix 4g's recorded run, docs/runs/step31/fix4g_proof.json: nothing it
reads has changed since). Both engines: Python on the boards it reads fastest (PY), the rest listed as skipped.

    python3 tools/step_31_fix4j_proof.py [out.json]
"""
import json
import os
import sys
import time
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
sys.path.insert(0, os.path.join(ROOT, 'tools'))
sys.path.insert(0, os.path.join(ROOT, 'tests'))
import step_31 as T                                      # noqa: E402

B = ['R1', 'R2', 'R3', 'R4', 'R4c', 'R5a', 'R5b', 'R5c', 'R5ctl',
     'P1', 'P1off', 'P2', 'P2off', 'P3', 'P3off', 'P4', 'P4off', 'P5', 'P5off', 'P5ctl', 'P5ctloff']
PY = ['R1', 'R5ctl', 'P3', 'P4off', 'P5', 'P5off', 'P2off', 'P4']   # (Python's share; the rest skipped to fit the time)


def run(env):
    out = T.js([T.req(n, dict(only='value')) for n in B], timeout=3000, env_extra=env)
    return {r['name']: dict(v=r['res']['play_on'], a=r['res']['answer'], ms=r['ms']) for r in out}


def main(path):
    import exam_boards as X
    from playmaker_engine import value as V, board as BD
    ex = {r['board']: r for r in json.load(open(os.path.join(ROOT, 'docs', 'runs', 'step31', 'fix4g_proof.json')))}
    t0 = time.time()
    with ThreadPoolExecutor(4) as e:
        fj = [e.submit(run, {}), e.submit(run, dict(PM_KINDS='2'))]
        py = dict(zip(PY, e.map(lambda n: V.poss_parts(X.get(n)), PY)))
        k3, k2 = fj[0].result(), fj[1].result()
    rows = []
    for n in B:
        e_ = ex[n]['exact']
        r = dict(board=n, exact=e_, exact_answer=ex[n]['exact_answer'], k3=k3[n], gap3=round(k3[n]['v'] - e_, 4), k2=k2[n], gap2=round(k2[n]['v'] - e_, 4))
        if n in py:
            pp = py[n]
            r['python'] = dict(v=round(pp['V'], 4), answer=[[d, BD.sq(q), a] for d, q, a in pp['moves']])
            r['engines_same'] = r['python']['v'] == k3[n]['v'] and r['python']['answer'] == k3[n]['a']
        rows.append(r)
        print(f"{n:9} exact {e_:8} | routes (kind 3) {k3[n]['v']:8} ({r['gap3']:+}) {k3[n]['a']} | without kind 3 {k2[n]['v']:8} ({r['gap2']:+})"
              + (f" | Python {'same' if r['engines_same'] else 'DIFFERENT'}" if n in py else ''), flush=True)
    for key in ('gap3', 'gap2'):
        print(f"{'with the routes' if key == 'gap3' else 'without kind 3'}: boards with a gap {sum(1 for r in rows if r[key] > 1e-4)}, total gap {round(sum(r[key] for r in rows), 4)}")
    print(f"JavaScript {sum(k3[n]['ms'] for n in B)} ms with the routes, {sum(k2[n]['ms'] for n in B)} ms without; Python on {len(PY)} boards ({', '.join(PY)}), "
          f"{'the same as JavaScript on all' if all(r.get('engines_same', True) for r in rows) else 'DIFFERENT somewhere'}, skipped {len(B) - len(PY)}; {round(time.time() - t0)} s")
    json.dump(dict(boards=rows, python_boards=PY), open(path, 'w'), indent=1)


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'docs', 'runs', 'step31', 'fix4j_proof.json'))
