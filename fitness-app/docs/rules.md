# Training rules for the app (from the research report)

Evidence grades: A strong (multiple meta-analyses or large trials agree). B moderate. C weak (observational, consensus, coaching practice). X contested (pick a default, test on his data).

All numbers below are STARTING PRIORS. The app updates them from his logs. Put them in one config file.

Summary: a default week is about 150 to 300 minutes of aerobic work (at least a quarter of it vigorous), two to three short full-body strength sessions taken close to failure, daily ankle and balance work while the ankle heals, and power and plyometric work rebuilt progressively before basketball resumes. Prescribe effort with talk test and effort scale, not heart rate. Count weekly fractional sets per muscle and pattern. Learn his personal recovery and progression from logs.

---

## A. Weekly targets (health first)

Key evidence: highest fitness group had about 80 percent lower mortality than lowest, no upper limit of benefit (B, observational). Muscle strengthening linked to 10 to 17 percent lower risk of death, heart disease, cancer, diabetes; biggest benefit at about 30 to 60 minutes per week (B for doing it, C for exact dose shape). Strength plus aerobic linked to about 40 percent lower all-cause mortality versus neither. Australian guidelines (being updated, core numbers unchanged): 150 to 300 min moderate or 75 to 150 min vigorous per week, plus muscle strengthening on 2 or more days across main muscle groups.

| Component | Weekly default | Grade |
|---|---|---|
| Easy aerobic (Zone 2, conversational) | 90 to 180 min, any bout length | A |
| Vigorous intervals | 1 to 2 sessions, 15 to 30 min total hard time | B |
| Resistance training | 2 to 3 sessions, 30 to 60 min minimum, all major patterns | A doing it, B dose |
| Power / plyometrics | 1 to 2 short exposures (5 to 10 min), ankle permitting | C to B |
| Balance / ankle | Daily 5 to 10 min during rehab, then 2 to 3 times per week | A |
| Mobility | 5 to 10 min, 2 to 4 times per week (ankle dorsiflexion, hips, upper back) | C |
| Exercise snacks | Any day, 2 to 6 bouts of 1 to 2 min vigorous | B |

Rules:
- `WEEKLY_MVPA_TARGET`: 150 to 300 moderate-equivalent min. 1 vigorous minute = 2 moderate minutes. Default 240.
- `VIGOROUS_SHARE_TARGET` >= 25 percent of moderate-equivalent minutes.
- `STRENGTH_DAYS_MIN` = 2. `STRENGTH_MINUTES_TARGET` = 40 to 90 per week (40 is the floor).
- IF it is Thursday or later AND strength days logged < 2, THEN prioritise strength for the next available slot.
- IF moderate-equivalent minutes are more than 30 percent short by day 5, THEN offer snacks or a brisk walk, not a long make-up session.
- Learning: track a monthly fitness proxy (12 minute run distance, or the pace or watts held at "can just talk in sentences"). IF the proxy plateaus 8 or more weeks, THEN raise interval frequency from 1 to 2 per week before adding easy volume.
- He does not work Fridays. Allow the user to mark which days are office, home, gym by default.

---

## B. Resistance training dose per muscle

Evidence: counting indirect work as half a set predicted results best (Pelland 2025, 67 studies). Minimum effective dose about 4 fractional sets per week for detectable muscle gain. Strength rises with sets but with strong diminishing returns. Similar muscle growth across a wide load range if sets go near failure; heavier loads win for maximal strength (A). Frequency matters little once weekly volume is equal; twice per muscle per week is a sensible default for session length (B). No validated per-muscle recovery clock exists (C), so the app must learn it.

Dose tiers (per muscle per week, fractional sets):

| Tier | Sets | Use |
|---|---|---|
| Minimum effective | 1 to 4 | Busy weeks |
| Health default | 4 to 10 (default target 6) | Most weeks |
| Maintenance | about one third of usual, still close to failure | Basketball-heavy weeks, holidays |
| Hypertrophy push | 10 to 20 | Optional block |

Fractional counting: prime mover 1.0, meaningful synergist 0.5, stabiliser 0. Examples: DB bench = chest 1.0, triceps 0.5, front delts 0.5. Row = lats/upper back 1.0, biceps 0.5, rear delts 0.5. Split squat = quads 1.0, glutes 0.5 (glutes 1.0 for long-stride or deficit version).

Effort, reps, tempo defaults:

| Variable | Default | Plain cue | Grade |
|---|---|---|---|
| Rep range | 6 to 20 (up to 30 for light dumbbells) | "Pick a weight you can do 8 to 15 times" | A |
| Proximity to failure | 1 to 3 reps in reserve (RIR) most sets; 0 to 1 RIR on last set of safe isolation or machine moves | "Stop with 1 to 3 good reps left" | B |
| Compound lower body near basketball | 2 to 4 RIR | Keep fatigue low around games | C |
| Rest | 1.5 to 3 min compounds, 1 to 2 min isolation; supersets of non-competing moves to save time | | B |
| Lowering (eccentric) | controlled, 2 to 3 seconds | "Lower under control" | B |
| Lifting (concentric) | intent to move fast while form holds | "Lift with intent" | B |
| Power work | 3 to 6 reps, light to moderate load or bodyweight, stop well before slowing (4+ RIR) | "Fast and crisp, stop before reps slow" | B to C |

Tempo guidance: slow lowering matters with light loads, tendon and rehab work, and learning a movement. Fast intent matters most for power (declines faster than strength with age; matters for jumping and cutting).

Patterns to track (weekly hard sets): squat, hinge, lunge/single-leg, horizontal push, horizontal pull, vertical push, vertical pull, carry, core anti-extension, core anti-rotation/anti-lateral-flexion, calf/ankle (including peroneal/eversion), rotator cuff/scapular. Also track jump contacts (count, not sets) and sprint/change-of-direction efforts.

Muscles to track (fractional sets): quads, glutes, hamstrings, adductors, calves, chest, upper back/lats, front delts, side delts, rear delts, biceps, triceps, trunk.

Rules:
- `WEEKLY_SETS_TARGET[muscle]` = 6 (range 4 to 10). `MIN_SETS[muscle]` = 3.
- `PATTERN_MIN_PER_WEEK`: squat or lunge 1, hinge 1, push 2 (any plane), pull 2 (at least 1 horizontal), carry or anti-rotation 1, calf/ankle 2, rotator cuff 1.
- Due score: `due = (target_sets - sets_done_last_7d) / target_sets + recovery_factor`, where `recovery_factor = min(1, hours_since_last_hard_session / personal_recovery_hours[muscle])`. Priors for `personal_recovery_hours`: 48 upper body, 72 quads/glutes/hamstrings, 72 calves after basketball.
- IF `hours_since_last_hard < 0.6 * personal_recovery_hours` THEN do not prescribe sets within 0 to 2 RIR for that muscle; allow light technique or power work only.
- Learning loop: after each session ask one soreness rating (0 to 10) per muscle trained. Next time that muscle is trained, compare actual reps at prescribed load with predicted reps. IF performance >= prediction AND soreness was 3 or lower at that time point, THEN shorten `personal_recovery_hours[muscle]` by 6 hours (floor 24). IF performance drops by 2 or more reps OR soreness is 6 or more, THEN lengthen by 12 hours (ceiling 120).

---

## C. Splitting exercise across the day

Evidence: accumulated short bouts match continuous sessions for fitness, blood pressure, lipids, insulin, glucose when total time, mode and intensity are matched (A to B). Accumulated bouts had slightly higher dropout (about 20 percent versus 16). Bouts of 1 to 2 minutes of vigorous effort are linked to large mortality reductions in non-exercisers (C to B, observational). The old 10 minute minimum is dropped by Australian, WHO and US guidelines.

Office options (no equipment, no change of clothes):

| Goal | Option | Dose per bout |
|---|---|---|
| Vigorous snack | Stair climb, 2 to 4 flights fast (walk down) | 1 to 2 min, repeat 2 to 3 times |
| Vigorous snack | Brisk "late for the bus" walk | 2 to 3 min |
| Legs | Bodyweight split squats, slow lowering | 1 to 2 sets of 10 to 20 per leg, 1 to 3 RIR |
| Legs/ankle | Single-leg calf raises off a step, slow | 1 to 2 sets of 12 to 25 |
| Legs | Wall sit | 2 x 30 to 60 s |
| Push | Desk or wall incline push-ups | 1 to 2 sets of 10 to 25 |
| Pull/posture | Doorframe isometric row | 2 x 20 to 30 s |
| Balance | Single-leg stance, eyes closed, near a wall | 3 x 20 to 30 s per side |
| Mobility | Knee-to-wall ankle lunge, hip flexor stretch | 1 to 2 min |

Rules:
- `MIN_BOUT_TO_COUNT` = 1 min at vigorous effort (talk test "few words only") OR 3 min at moderate effort.
- IF format = Spread AND context = Office, THEN build 3 to 6 bouts of 2 to 8 minutes, alternating a vigorous snack with a strength or balance mini-circuit, and cap effort at 6 out of 10 unless the user marks "can change clothes".
- Count strength sets from snacks toward weekly sets only if logged at 3 RIR or closer.
- IF completion rate for spread plans falls below 60 percent over 3 weeks, THEN default back to single sessions (adherence beats format).
- Learning: compare weekly minutes achieved under each format and prefer the one he actually completes.

---

## D. Intensity without a heart rate monitor

Talk test is validated against gas analysis (B). Effort scale (Borg) is valid and easy to log. Nasal breathing is a weaker tool (C). Age-predicted max HR: 220 minus age = 185 at 35; Tanaka (208 minus 0.7 x age) = about 184. Individual error about 6 to 12 bpm, so real max could be 170 to 200 (A that formulas are imprecise). If a device is added later, replace the formula with his highest observed HR in a hard session.

| Zone label | Talk test | Breathing | Effort 1 to 10 (CR10) | Use |
|---|---|---|---|---|
| Easy / Zone 2 | Full sentences, comfortably | Could nose-breathe | 3 to 4 | Base volume |
| Steady / tempo | Short sentences | Mouth breathing, rhythmic | 5 to 6 | Occasional |
| Threshold | A few words only | Deep, fast | 7 | 2 x 8 to 10 min |
| VO2max intervals | One or two words | Hard, laboured by end | 8 to 9 | 4x4, 30/30 |
| Sprint | Cannot talk | Max | 10 | Sprint intervals, court sprints |

Approx percent of max HR (only show if device linked): Easy 60 to 75, Steady 75 to 85, Threshold 85 to 90, VO2max 90 to 95.

Interval protocols by effort only:

| Protocol | Structure | Effort | Cue | When |
|---|---|---|---|---|
| 4x4 | 4 x 4 min hard, 3 min easy between | 8 by end of each rep (start at 7) | One or two words by minute 3 | Main VO2max session |
| 30/30 | 10 to 20 x 30 s hard / 30 s easy | 8 to 9 | Cannot chat during hard part | Time-limited days |
| Sprint intervals | 4 to 8 x 20 to 30 s all-out, 2 to 4 min easy | 10 | None | Only when ankle cleared (stage 4+) |
| Threshold | 2 to 3 x 8 to 10 min, 2 to 3 min easy | 7 | A few words | Optional third aerobic day |
| Zone 2 | 30 to 60 min continuous or in 10+ min chunks | 3 to 4 | Full sentences | Most aerobic minutes |

Rules:
- Every cardio block stores `talk_test_target`, `rpe_target`, optional `hr_target` (visible only with device).
- IF he logs effort more than 1 point above target for the same pace on 2 consecutive sessions in similar weather, THEN flag fatigue or heat, not lost fitness.
- Calibration every 4 to 6 weeks: record the pace, speed or watts where full sentences become difficult. Rising pace at the same talk stage means improving fitness. This is the main aerobic progress metric.
- 4x4: IF effort is 9+ before minute 3 of rep 1, THEN reduce pace for remaining reps. IF effort at end of rep 4 is 7 or less, THEN raise pace next time.

---

## E. Dumbbell-only home training

Light loads near failure build muscle comparably to heavy loads (A). Limits: maximal strength and strong lower-body muscles (quads, glutes, calves) may need 30+ reps with two-handed moves. Fix by making the exercise harder, not heavier. Intensifier support is B.

Ways to raise difficulty without heavier weights, simplest first:
1. More reps up to about 30, still finishing within 0 to 2 RIR.
2. Unilateral versions (goblet squat to rear-foot-elevated split squat; RDL to single-leg RDL; calf raise to single-leg calf raise off a step).
3. Slower lowering (3 to 4 s).
4. Pauses (2 s in the hardest position).
5. 1.5 reps (full rep plus half rep in the stretched range counts as one).
6. Rest-pause (set to 1 RIR, rest 15 to 20 s, then 2 to 3 mini-sets to 1 RIR).
7. Mechanical drop set (harder to easier variation without rest, e.g. deficit push-up to flat to incline).
8. Deficits (stand on a plate or step).

Double progression:
- Each exercise has a rep range (e.g. 8 to 12, 12 to 20, 15 to 30).
- IF all sets reach the top of the range at 1 or more RIR, THEN increase load (next dumbbell). IF no heavier dumbbell exists, THEN move one rung up the difficulty ladder (see `ladder` and `rung` in the seed data) and reset to the bottom of the range.
- IF reps fall below the bottom of the range for 2 sessions, THEN drop load or variation one rung.

Rules:
- Store `equipment_inventory` (available dumbbell weights). Until confirmed, default to bodyweight variations and ask on the first Home session.
- IF the heaviest available dumbbell lets him do more than 30 reps on a bilateral exercise, THEN auto-substitute a unilateral or tempo variation.
- `ESTIMATED_1RM = load * (1 + (reps + RIR) / 30)` (Epley with RIR added). Use for comparing across rep ranges and suggesting gym loads.
- Learning: estimate his RIR accuracy by occasionally prescribing a final to-technical-failure set on safe exercises (push-ups, curls). IF actual reps exceed predicted reps by 3 or more, his RIR ratings are conservative; tell him and adjust predictions.
- Known gap: dumbbells alone cannot do true vertical pulling. Use rows and pullovers at home. Suggest a doorway bar or band in the app as an optional tip, once.

---

## F. Ankle rehab and return to basketball

Evidence: criteria-based progression, not time-based (A). Balance training reduces re-sprains by about 36 percent in people with a previous sprain (A). Lace-up braces in basketball cut acute ankle injury rate by about two-thirds (A). The 2021 PAASS consensus lists five return domains: Pain, Ankle impairments (range, strength, endurance, power), Athlete perception (confidence), Sensorimotor control (balance), Sport/functional performance (hopping, jumping, agility, full session). There are no validated numeric cut-offs, so the numbers below are reasonable defaults (C), mostly compared with the other side.

Useful norms: knee-to-wall (weightbearing lunge test) healthy men average about 11 cm; a side difference of 2 cm or more is a clinically relevant impairment. Eyes-closed single-leg stance healthy 18 to 39 year olds about 9 to 15 s, highly variable, so compare to the other side.

Stages and gates:

| Stage | Content | Gate to move on |
|---|---|---|
| 1 Calm and load | Walking as tolerated, ankle circles, isometric eversion/inversion, double-leg calf raises, knee-to-wall mobility, single-leg balance eyes open | Walking pain 2/10 or less; swelling not increasing day to day |
| 2 Strength and balance | Single-leg calf raises (straight and bent knee), banded or wall eversion, single-leg balance eyes closed and on soft surface, single-leg RDL reach, step-downs | Knee-to-wall within 2 cm of other side; 20+ single-leg calf raises; eyes-closed balance within about 80 percent of other side |
| 3 Elastic and hop | Pogo jumps, double then single-leg hops in place, forward hops, lateral hops, skipping, jogging, straight-line runs | Pain 2/10 or less during and next morning; calf raise reps 90 percent+ of other side; confident hops |
| 4 Change of direction and court | Lateral shuffles, 45 then 90 degree cuts, decelerations, defensive slides, layups, reactive drills, then full practice | Single-leg hop for distance and side-hop 90 percent+ of other side; full practice without pain or giving way |
| 5 Full return | Games, with brace or tape, continuing balance work | All PAASS domains satisfied including confidence |

One month return-to-basketball outline (selectable program, gated by stages):

| Week | Aerobic / conditioning | Jump and plyo (ground contacts) | Court work | Strength |
|---|---|---|---|---|
| 1 | Zone 2 bike or walk 3 to 4 x 30 to 45 min; one 4x4 on bike | 0 to 40 low-level (pogo, double-leg in place) if stage 2 gates met | Ball handling, stationary shooting | 2 to 3 full-body sessions, ankle work daily |
| 2 | Zone 2 3x; one 4x4 or 30/30 (bike or run if pain-free) | 60 to 100, add single-leg and forward hops | Form shooting with movement, light lateral work | 2 to 3 sessions; add power (jump squats, med-ball if gym) |
| 3 | 30/30 running intervals; court shuttles (6 to 10 x 28 m and back) | 80 to 120, add lateral and bounding | Change of direction drills, 1-on-1 controlled | 2 sessions, maintain |
| 4 | Basketball-specific intervals (6 to 8 x 2 to 3 min game-like, 1 min rest) | 100 to 140, reactive and multi-directional | Full-speed drills, scrimmage if stage 4 gates met | 2 sessions, heavy legs no later than 48 h before first game |

Progress jump contacts by about 10 to 20 percent per session only if no increase in pain or swelling next morning.

Rules:
- `ANKLE_STATUS` in {acute, stage1, stage2, stage3, stage4, cleared}. Ask on first launch which stage fits, with the gates as a checklist.
- Daily ankle block (5 to 10 min) while status is below cleared; 2 to 3 times per week afterwards for at least 6 months.
- Gate checks are user-entered: pain (0 to 10, during and next morning), swelling (better/same/worse), knee-to-wall cm per side, single-leg calf raise reps per side, eyes-closed balance seconds per side, single-leg hop distance per side.
- IF next-morning pain is 3/10 or more OR swelling is worse, THEN step back one stage for 48 hours.
- Block all sprints, cutting and single-leg plyometrics until stage 3 gates are met. Use `ankle_stage_min` in the seed data to filter exercises.
- Suggest a lace-up brace or tape for basketball.
- Red flags (show once in the ankle module, plainly): marked swelling, bruising, cannot bear weight, bone tenderness, or repeated giving way means see a physio or doctor before progressing.

---

## G. Integrating basketball

A full-intensity hour counts as a big combined dose: vigorous aerobic work, many jumps and cuts, eccentric load on quads, calves, ankles. Cardio does not blunt muscle size or strength gains at health doses (A), but modestly blunts explosive power, mainly when done in the same session (B). Keep power work fresh and separate from long cardio.

| Basketball session | Counts as |
|---|---|
| 60 min full-intensity game or practice | about 30 to 45 vigorous min (60 to 90 moderate-equivalent); one VO2max-type interval session; 100 to 200 jump contacts; hard lower-body exposure (quads, calves, ankles) |
| Shooting or light practice | Moderate minutes only; minimal lower-body load |

Rules:
- Heavy lower-body strength (within 0 to 2 RIR or eccentric-heavy): no closer than 48 h before a game; 24 to 48 h after a game if soreness allows. Upper body anytime.
- Power work: fresh, early in the session, never right after long cardio, ideally 3+ hours from hard cardio.
- `BASKETBALL_SWITCH` = ON adds game and practice days to the calendar.
- On ON: lower-body strength sessions 1 to 2 per week at 2 to 4 RIR for compound leg work; upper-body volume unchanged.
- IF a game is within 48 h, THEN replace heavy lower-body work with upper body, core, ankle and mobility.
- IF two basketball sessions in a week, THEN planned intervals = 0 and planned plyometrics = 0; Zone 2 optional.
- Learning: after each game ask legs soreness the next morning and the morning after. Use it to update `personal_recovery_hours` for quads and calves after basketball specifically.

---

## H. Adaptive logic and autoregulation

Autoregulation (effort or reps-in-reserve based loads) is as good as fixed percentages for strength (B) and adapts to bad sleep, sick kids and missed sessions. Simple self-report (mood, stress, recovery, soreness) tracks load better than common objective markers (B). Deloads are mostly coaching practice (C): common every 4 to 8 weeks, about a week long; reactive deloads are supported. Fitbod-style recovery scores are proprietary and unvalidated and do not learn the individual's true recovery (C), so build the learning model instead.

Daily readiness check (30 s), each 1 to 5: sleep quality, muscle soreness (1 very sore, 5 none), stress (1 high, 5 low), energy and motivation. Plus ankle pain 0 to 10 while rehabbing.

Rules:
- `READINESS` = sum of four items (4 to 20). Once 14+ entries exist, compare to his 28 day rolling mean and SD. Before that, fixed thresholds.
  - 16 or higher (or above his mean): normal plan.
  - 11 to 15 (or within 1 SD below mean): keep exercises, add 1 RIR, cut 1 set per exercise.
  - 10 or lower (or more than 1 SD below): swap to Zone 2, mobility, ankle and balance, or a short minimum-dose session.
- RIR-based load selection: IF achieved reps at target RIR exceed plan by 2 or more, raise load next time. IF short by 2 or more, lower load.
- Reactive deload (5 to 7 days, about half the sets, 3 to 4 RIR, same exercises): trigger IF two or more of these occur over 7 to 10 days: estimated 1RM down 5 percent or more on 2+ key lifts; readiness below his mean on 4+ days; session effort consistently 1+ point above target; persistent joint pain. Also schedule a planned deload if none in 8 weeks.
- Missed sessions: never double up. Re-score by the due formula; the most due patterns come first. After 7 to 13 days off, return at about 75 percent of usual sets and +1 RIR for one session. After 14+ days, return at about 60 percent of sets, about 10 percent lighter loads, +1 to 2 RIR for a week.
- Learning model: maintain per-muscle estimates of (a) recovery time, (b) weekly progression rate in estimated 1RM, (c) his RIR rating bias, updated after each session. Start with the priors here and let data narrow them. A simple fitness-fatigue (impulse-response) model on session effort x duration can later predict good and bad days.

---

## I. Heat (Perth summer)

Sports Medicine Australia's heat guidelines and the free Sports Heat Tool rate hourly risk Low, Moderate, High or Extreme (B). Suspend exercise at Extreme. Heat raises heart rate and effort for the same pace, so effort and the talk test are the right tools. Heat acclimatisation takes roughly 1 to 2 weeks of repeated exposure.

Rules:
- IF risk = Extreme, THEN move indoors (air conditioned) or to a cooler window (before about 8 am or after sunset), or swap to strength or mobility.
- IF risk = High, THEN keep intensity by effort but cut outdoor interval volume by about one third, lengthen rests, schedule early morning.
- IF risk = Moderate, THEN add rest breaks and a fluids reminder.
- Hydration defaults: drink regularly before and during; cool water or an ice slushy before outdoor sessions; optional pre and post weighing, replace about 1.25 to 1.5 L per kg lost.
- Do not read higher effort on a hot day as lost fitness. Tag sessions with heat and exclude hot sessions from fitness trends, or adjust for them.
- Stop rule: dizziness, confusion, nausea, chills or stopping sweating means stop, cool down, get help.

---

## J. Exercise library and demo media

| Source | Offers | Licence | Use |
|---|---|---|---|
| free-exercise-db (github.com/yuhonas/free-exercise-db) | 800+ exercises in JSON with images and instructions | Unlicense (public domain) | Best base for images and fallback text |
| wger | Exercise database with images and some videos, API | Mostly Creative Commons share-alike, check per item | Supplement only, credit and share alike |
| ExRx.net | Large exercise directory | Copyrighted | Link only, never copy |
| YouTube channels from credentialed clinicians and coaches (e.g. Squat University, E3 Rehab, Physiotutors, Renaissance Periodization) | Short technique and rehab demos | Creator owns content | Use the official embed or link; store a vetted video ID per exercise |

Default plan: free-exercise-db image as the fallback for every exercise, plus an optional vetted video the user pastes. Default video link is a YouTube search. Check links quarterly.

Exercise record fields: id, name, patterns, primary and secondary muscles (for fractional sets), equipment contexts, difficulty ladder and rung, default rep range, default tempo, ankle_stage_min, image reference, video url (user-supplied), licence tag.

Substitution rule: IF required equipment is missing for today's context, THEN pick the same-pattern exercise at the nearest difficulty rung.

---

## K. Athletic benchmarks and trajectory (design choice, not from the research report)

Added because his goals are a health trajectory and feeling athletic again. This section is a design proposal (grade C): the research does not prescribe it, so treat the tests and thresholds as starting points that he can change.

Benchmark check every 6 weeks (about 15 minutes, never in a deload week, only tests allowed by his ankle stage):

| Area | Test | Needs ankle stage |
|---|---|---|
| Aerobic | Talk-test pace or watts (section D calibration) or 12 minute run or bike distance | 0 (bike) or 3 (run) |
| Strength | Reps at a fixed load, or estimated 1RM, on rear-foot-elevated split squat, push-up, one-arm row, Romanian deadlift | 2 |
| Power | Standing broad jump distance, vertical jump | 3 |
| Speed and agility | 10 m sprint, 5-10-5 shuttle | 4 |
| Balance and ankle | Eyes-closed single-leg time, side-hop count, single-leg calf raise reps, each side | 0 |
| Mobility | Knee-to-wall distance each side, deep squat hold | 0 |

Rules:
- First check sets his baseline. A former elite athlete may improve quickly early on, so use a short window (4 weeks) for the first trend, then 8 weeks.
- Trend per area compares the last two checks with his own history: Improving, Holding, Declining. Show the words first, numbers behind a details expander.
- Planner nudge: IF an area is Declining, THEN raise its priority in session selection until it holds. IF all areas are Holding or Improving, THEN favour the area with the most room (typically power, speed and agility for a former athlete).
- Overall "athletic profile" is a balance view across strength, power, speed and agility, aerobic, balance, mobility. The aim is evenness, not one big number. No aesthetic targets. Weight and waist are optional and never the headline.
- Skip any test his ankle stage does not allow and show it as "unlocks at stage X".
- Learning: if a test result looks off against recent session logs (large unexplained drop), ask about readiness and heat before calling it Declining.
- CHANGED at the user's request (milestone 4): feedback is not only every 6 weeks. (1) A live scorecard recomputes every time the app opens and grades each area against his weekly targets, in plain and blunt words. Two weeks in a row under target means "failing". (2) A 2 minute quick check every 2 weeks (balance, calf raises, knee-to-wall, push-ups, talk-test pace, broad jump once allowed). (3) The full check stays every 6 weeks. A baseline of any kind starts the 6 week clock. Trends use any result of the same test, so they appear within about 4 weeks.

---

## Caveats (where "it depends")

- Longevity dose figures are observational. Direction is reliable; exact numbers are not.
- Volume figures come mostly from younger, often untrained people and from muscle and strength outcomes, not hard health endpoints. A former elite athlete may respond faster and tolerate more volume.
- Recovery windows, deload timing, basketball load equivalents and ankle thresholds are mostly expert practice (C). This is where the learning loop takes over fast.
- If his ankle has marked swelling, bruising, inability to bear weight, bone tenderness, or repeated giving way, he should see a physio or doctor before following the progression.
- What data changes the defaults: IF estimated 1RM keeps rising at 4 to 6 sets per muscle, do not add volume. IF it stalls 6 to 8 weeks with good readiness, add 2 sets per muscle per week. IF talk-test pace stalls, add a second interval session. IF ankle pain returns with plyometric progression, slow increases to 10 percent and add bracing.
