# Step 31, fix 4j: each two-step route names its own answers. Report

**On branch `step-31`. Not merged. The exam was not run.**

- **Kind 3 is rebuilt the way races work, in both engines.** Each two-step route names its own answers, and fix 4h's test of every movement against every route is gone. Kinds 1 and 2 are as they were.
- **The new answer equals the exact answer on all 21 R and P boards.** No gap, so no miss to explain. Both engines read the same.
- **It's much cheaper than fix 4h's test.** A turn takes 29 s (24 s warm), against 63 s in fix 4i, and makes the same decision. The defence setup takes 2.9 minutes, against 6.7, with the same decision. The offence setup finished for the first time since fix 4h: 29 minutes.

## 1. Changes to the printed game

None.

## 2. What was built (D-321)

**A two-step route** is a look the number turns on whose worth reads its fake's follow-up. Its shot isn't up yet. The look's own worth gives the route: who closes out (the closer), to which square, and what follows the fake. That's the shooter's drive, or a pass to a teammate.

**Each route names:**
1. **The closeout square.**
2. **The squares in front of the drive after the fake,** and their neighbours nearer the rim.
   - When the drive is to a look of his, the squares on the way there and the square itself.
   - When the drive is the fake's own race from his square, the squares in front of him.
3. **The helpers who reach those in time.** A square a defender reaches now from which, by the race kit's movement rules, he gets to one of the drive's squares within the phases before the route's shot. This is the same rule kind 1 uses for a race.
4. **A step into its passing lane,** when a pass follows the fake: the squares between the shooter and the receiver.

**How they're read.** A Move to a route's square faces the shooter; a Quick Step or Sprint keeps its own arrows. Every named movement is read in full like the races' ones, with the floor in front.

## 3. The proof: the new answer against the exact one

All 21 boards, read live (`docs/runs/step31/fix4j_proof.txt`). The exact answer is fix 4g's recorded run; nothing it reads has changed since.

| | Boards that miss | Total gap |
|---|---|---|
| With the routes (fix 4j) | **0** | **0** |
| Without kind 3 (kinds 1 and 2 only) | 3: P2 two off +1.5, P4 +1.5, P4 two off +1.88 | 4.88 |

**What the routes named, on the three boards they close:**
- **P4: X2 to D6, 30.** A helper: from D6, X2 reaches the drive squares of O2's route at A5 in time. That route is closeout to B4, fake, drive toward C9. D7, one of the route's own drive squares, reads the same 30; D6 comes first by the usual order for a tie.
- **P4 two off: X2 to D7, 29.63.** A drive square of the same route at A5.
- **P2 two off: X1 to K2, then X2 to D9, 30.** K2 is kind 1's switch (X5 takes the ball). D9 is where O2's drive after the fake goes, on his route at H10 (closeout to G11).

**No miss to explain:** on every board, a route or a race named the movement the exact number needs. Where the movements differ from the exact answer's, the number is the same:
- R4 and R4c: X4 to F4, X2 to C7;
- P1 two off: X3 to J6;
- P2: I2 facing S;
- P5 control, two off: no movement.

**Both engines:**
- In the build check, Python ran on all 21 boards: the same number and answer as JavaScript on every one.
- In the proof, it ran on 8 (R1, R5 control, P3, P4 two off, P5, P5 two off, P2 two off, P4), all the same. The other 13 were skipped there to fit the time.

## 4. Times

Four cores, the engine and each worker held to 256 MB (`docs/runs/step31/fix4j_times.txt`):

| Reading | Fix 4i (kind 3 by testing every movement) | Fix 4j (routes name their answers) | Target |
|---|---|---|---|
| A turn on E13 | 62.7 s | **29.1 s (23.9 s warm)** | about 20 s |
| Defence setup (E1) | 404.8 s | **171.7 s** | about a minute |
| Offence setup (E15b) | over 20 min (cut off) | **28.9 min** | about a minute |
| One reading of all 21 boards, one core | 61 to 70 s | 34 s | |

- **The same decisions as fix 4h and 4i** on the turn and E1. The offence setup hadn't finished inside 30 minutes since fix 4h, so there's nothing to compare it with.
- **The setups are reported only,** as you asked: they're rebuilt next as "The setup is the math".
- **The turn is 9 s over its target** (4 s warm). Its readings now spend most of their time reading the named movements' races, as before kind 3.

## 5. The checks

| Check | Result | Time |
|---|---|---|
| The proof (`tools/step_31_fix4j_proof.py`): with the routes and without kind 3, against the exact answer, all 21 boards; Python on 8 | section 3: no gap with the routes; Python the same on its 8 | 3.6 min |
| Both engines, all 21 boards (the build check) | the same number and answer on all 21 | (before the proof) |
| Fix 4j's test: P4 two off and P2 two off reach the exact number with the routes, and miss without kind 3 | passed | lane D |
| Fix 4f's (four cores against one), 4g's, 4h's and 4i's tests | 7 passed | lane D (9 min) |
| Engine equality (40 random positions) | 0 mismatches | lane C |
| Fix 2's, 3's, 4's and 4c's tests | 7 passed | lane C (21 min side by side; fix 4c's Python boards are the slow ones) |
| The rules, memory and golden game | 33 passed | lane A (2 min) |

**Over the 10 minutes, and skipped:**
- The proof took 3.6 minutes. The lanes took 21 minutes side by side, lane C the longest.
- **Python in the proof ran on 8 of 21 boards.** The other 13 were skipped there, but it read all 21 in the build check, the same as JavaScript.
- **Not run:**
  - fix 4e's tests (the exact answer, unchanged);
  - the value's guards;
  - fix 1's test and the P held searches;
  - the exam, as asked.

## 6. For Shaun to decide

Nothing new to rule. The two-step routes now name their answers as the design says, and on these boards they find everything the exact answer does. Next is "The setup is the math".

## 7. Model for the next step

Claude Opus 5.5, effort high. The setup rebuild.
