"""Step 31, fix 4j (Shaun, 29 Nov 2026): each two-step route names its own answers, as a race does.

A route is a look the number turns on whose worth reads its fake's follow-up: the closer closes out to a square, then
the shooter drives, or passes. It names the closeout square, the squares in front of the drive after the fake and their
neighbours nearer the rim, the helpers who reach those in time, and a step into its passing lane. Fix 4h's test of
every movement against every route is gone.

On P4 two off and P2 two off the routes find the exact answer's number and movement (X2 to D7; X1 to K2, then X2 to
D9); without kind 3 (kinds 1 and 2 only) the answer misses both. Both engines take the same answer: the proof
(tools/step_31_fix4j_proof.py) and tests/test_fix4h_named.py (P4 and P2 two off in Python).
"""
import os
import shutil
import sys

import pytest

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
sys.path.insert(0, ROOT)
sys.path.insert(0, os.path.join(ROOT, 'tools'))

import step_31 as T                           # noqa: E402

needs_node = pytest.mark.skipif(shutil.which('node') is None, reason='needs Node for the JavaScript engine')

EXACT = {'P4off': (29.625, [[1, 'D7', 7]]), 'P2off': (30, None)}


@needs_node
def test_the_routes_name_the_answers_the_races_dont():
    names = list(EXACT)
    with_routes = T.js([T.req(n, dict(only='value')) for n in names])
    without = T.js([T.req(n, dict(only='value')) for n in names], env_extra=dict(PM_KINDS='2'))
    for n, a, b in zip(names, with_routes, without):
        v, ans = EXACT[n]
        assert a['res']['play_on'] == v, (n, a['res']['play_on'])
        if ans is not None:
            assert a['res']['answer'] == ans, (n, a['res']['answer'])
        assert b['res']['play_on'] > v + 1e-4, (n, 'without kind 3', b['res']['play_on'])
