import { byId, library } from '../data/library';
import { CONFIG } from '../config';
import type { Plan, PlanExplanation, PlanItem } from '../engine';
import { usesDumbbell } from '../engine';
import { clipLength, demoVideo, imageInfo, imageUrls, plainSearch, shortDemoSearch, suggestedClip } from '../app/media';
import { explainToday, planForToday } from '../app/plan';
import type { App, TodayPrefs } from '../app/state';
import { tabs, verdictBanner } from './progress';
import { scorecardNow } from '../app/plan';
import { checkDue } from '../engine';
import { HEAT_SEARCH_URL } from './settings';
import { plain } from '../data/plain';
import type { Draft } from '../app/session';
import { doneCounts } from '../app/session';
import type { SorenessAsk } from '../app/soreness';
import type { BenchmarkResult } from '../types';
import { bandWords, doseWords, esc, loadWords, modeWords, muscleWord, restWords } from './words';

export interface UiState {
  readinessDraft: Partial<Record<'sleep' | 'soreness' | 'stress' | 'energy', number>>;
  anklePain: number | null;
  editingReadiness: boolean;
  notice: string | null;
  sorenessDraft: Record<string, number>;
}

export interface TodayExtra { draft: Draft | null; sore: SorenessAsk | null }

const nav = (active: 'today' | 'clips') => tabs(active);

const chip = (action: string, val: string | number, label: string, on: boolean) =>
  `<button class="chip ${on ? 'on' : ''}" data-action="${action}" data-val="${val}">${label}</button>`;

// ------------------------------------------------------------ Today

export function todayView(app: App, prefs: TodayPrefs, ui: UiState, extra: TodayExtra): string {
  const { learned } = app;
  const today = planForToday(app, prefs);
  const { plan, readiness } = today;
  const needsEquipment = prefs.context === 'home' && !learned.equipment.confirmed;
  const needsAnkle = learned.ankleStatus === 'unknown';
  const custom = !CONFIG.defaults.timePresets.includes(prefs.minutes as never);
  const dateLabel = new Date().toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long' });

  return `${nav('today')}
  <main>
    <h1>Today</h1><p class="dim">${esc(dateLabel)}</p>
    ${ui.notice ? `<div class="card notice">${esc(ui.notice)}</div>` : ''}
    ${draftCard(extra.draft)}
    ${verdictBanner(scorecardNow(app))}

    <section class="card">
      ${extra.draft ? '<p class="note">You have a workout in progress. Changing these settings only changes the next plan, not the workout you started.</p>' : ''}
      <h2>Where are you?</h2>
      <div class="row">${(['home', 'office', 'gym'] as const).map((c) => chip('context', c, { home: 'Home', office: 'Office', gym: 'Gym' }[c], prefs.context === c)).join('')}</div>
      <p class="dim small">${{ home: 'Dumbbells only.', office: 'No equipment, no sweating through your clothes.', gym: 'Full equipment.' }[prefs.context]}</p>

      <h2>How long?</h2>
      <div class="row">${CONFIG.defaults.timePresets.map((m) => chip('minutes', m, `${m}`, prefs.minutes === m)).join('')}
        <label class="chip custom ${custom ? 'on' : ''}">Other <input type="number" inputmode="numeric" min="5" max="180" data-change="minutes" value="${custom ? prefs.minutes : ''}" placeholder="min" /></label></div>

      <h2>How?</h2>
      <div class="row">${chip('format', 'block', 'One block', prefs.format === 'block')}${chip('format', 'spread', 'Spread through the day', prefs.format === 'spread')}</div>

      <h2>Heat today</h2>
      <div class="row">${(['low', 'moderate', 'high', 'extreme'] as const).map((h) => chip('heat', h, h[0]!.toUpperCase() + h.slice(1), prefs.heat === h)).join('')}</div>
      <p class="dim small"><a href="${esc(app.learned.settings.heat_tool_url || HEAT_SEARCH_URL)}" target="_blank" rel="noopener">Check the Sports Heat Tool</a></p>
    </section>

    ${sorenessCard(extra.sore, ui)}
    ${checkCard(app)}
    ${needsAnkle ? ankleCard() : ''}
    ${needsEquipment ? equipmentCard() : ''}
    ${readinessCard(app, ui, readiness?.band ?? null)}
    ${planView(plan, app, prefs, !extra.draft, explainToday(app, today))}
  </main>`;
}

function draftCard(d: Draft | null): string {
  if (!d) return '';
  const c = doneCounts(d);
  const started = new Date(d.started_at);
  const old = started.toDateString() !== new Date().toDateString();
  const when = started.toLocaleString('en-AU', { weekday: 'short', hour: 'numeric', minute: '2-digit' });
  return `<section class="card notice"><h2>Workout in progress</h2>
    <p>${c.done} of ${c.total} sets done. Started ${esc(when)}. Everything you ticked is saved.</p>
    ${old ? '<p>This was started on an earlier day. Finish it to save what you did, or discard it to start fresh.</p>' : ''}
    <a class="btn primary" href="#/session">Continue workout</a></section>`;
}

/** Plain bar showing where the minutes go. */
function splitBar(x: PlanExplanation): string {
  if (!x.split.length) return '';
  return `<div class="splitbar">${x.split.map((p) => `<span class="sb-${p.key}" style="flex:${p.min}"></span>`).join('')}</div>
    <div class="splitkey">${x.split.map((p) => `<span><i class="sb-${p.key}"></i>${esc(p.label)} ${p.min} min</span>`).join('')}</div>`;
}

function whyCard(x: PlanExplanation): string {
  const word = (r: PlanExplanation['week'][number]) => `<span class="pill p-${r.word === 'behind' ? 'behind' : r.word === 'okay' ? 'building' : 'on_track'}">${r.word}</span>`;
  const c = x.cardio;
  return `<div class="why">
    <h3>Why this plan</h3>
    <p class="big">${esc(x.headline)}</p>
    <h4>Where your time goes</h4>
    ${splitBar(x)}
    ${x.ankle ? `<p>${esc(x.ankle)}</p>` : ''}
    <h4>Your week after today</h4>
    ${x.week.map((r) => `<div class="reg"><span>${r.name}${r.today ? ' <span class="dim small">(trained today)</span>' : ''}</span>${word(r)}</div>`).join('')}
    <div class="reg"><span>Cardio</span><span class="dim small">${c.before + c.today} of ${c.target} min this week</span></div>
    ${x.advice.length ? `<h4>What to do about it</h4><ul class="advice">${x.advice.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>` : ''}
    <details><summary>How the app chose this</summary>
      ${x.how.map((h) => `<p class="small">${esc(h)}</p>`).join('')}
      <p class="small dim">Hard sets in the last 7 days, before and after today: ${x.week.map((r) => `${r.name.toLowerCase()} ${r.before} to ${r.after}`).join(', ')}. Target about ${CONFIG.dose.weeklySetsTarget} each.</p>
    </details>
  </div>`;
}

function checkCard(app: App): string {
  const due = checkDue(app.logs.filter((l): l is BenchmarkResult => l.kind === 'benchmark'), new Date());
  if (!due) return '';
  const text = { baseline: 'Set your baseline so the app can tell you if you are improving. About 2 minutes.', quick: 'Quick check due. About 2 minutes, and it keeps your trend honest.', full: 'Full benchmark check due. About 15 minutes.' }[due];
  return `<section class="card"><h2>Checks</h2><p>${text}</p><a class="btn" href="#/check/${due === 'full' ? 'full' : 'quick'}">Do the check</a></section>`;
}

function sorenessCard(ask: SorenessAsk | null, ui: UiState): string {
  if (!ask) return '';
  const when = new Date(ask.session.created_at).toLocaleDateString('en-AU', { weekday: 'long' });
  const complete = ask.muscles.every((m) => ui.sorenessDraft[m] !== undefined);
  return `<section class="card"><h2>How do you feel after ${when}?</h2>
    <p class="dim small">0 is nothing, 10 is very sore. This teaches the app how long you really need to recover.</p>
    ${ask.muscles.map((m) => `<div class="q"><div class="qh">${muscleWord(m)}</div><div class="scale wrap">${Array.from({ length: 11 }, (_, n) => `<button class="num ${ui.sorenessDraft[m] === n ? 'on' : ''}" data-action="sore" data-key="${m}" data-val="${n}">${n}</button>`).join('')}</div></div>`).join('')}
    <div class="row"><button class="primary" data-action="sore-save" ${complete ? '' : 'disabled'}>Save</button><button data-action="sore-skip">Skip</button></div></section>`;
}

function ankleCard(): string {
  const opt = (v: string, t: string, d: string) => `<button class="choice" data-action="ankle" data-val="${v}"><strong>${t}</strong><span>${d}</span></button>`;
  return `<section class="card">
    <h2>Your ankle</h2>
    <p>Pick the line that fits best. It decides which exercises can show up. You can change it any time.</p>
    <div class="stack">
      ${opt('stage1', 'Calming down', 'Walking is okay, still some pain or swelling')}
      ${opt('stage2', 'Building strength', 'Walking is fine, strength and balance still short of the other side')}
      ${opt('stage3', 'Ready for hops', 'Strong and steady, starting to hop and jog')}
      ${opt('stage4', 'Changing direction', 'Hopping well, building up to cuts and court work')}
      ${opt('cleared', 'Fully cleared', 'No ankle problem now')}
    </div>
    <p class="dim small">Which side? ${chip('side', 'left', 'Left', false)}${chip('side', 'right', 'Right', false)}</p>
    <p class="dim small">See a physio or doctor before progressing if you have marked swelling, bruising, cannot bear weight, bone tenderness, or the ankle keeps giving way.</p>
  </section>`;
}

function equipmentCard(): string {
  return `<section class="card">
    <h2>Your dumbbells</h2>
    <p>Which weights do you have at home, in kg? Until you tell me, home sessions use bodyweight moves.</p>
    <input type="text" id="db-weights" placeholder="e.g. 8, 12, 16, 20" inputmode="decimal" />
    <div class="row checks">
      <label><input type="checkbox" id="eq-step" /> A step</label>
      <label><input type="checkbox" id="eq-bench" /> A bench or couch</label>
      <label><input type="checkbox" id="eq-band" /> A band</label>
      <label><input type="checkbox" id="eq-door" /> A doorway bar</label>
    </div>
    <div class="row"><button class="primary" data-action="equipment-save">Save</button>
      <button data-action="equipment-none">Bodyweight only for now</button></div>
  </section>`;
}

function readinessCard(app: App, ui: UiState, band: string | null): string {
  if (band && !ui.editingReadiness)
    return `<section class="card"><h2>Check-in done</h2><p>${esc(bandWords[band]!)}.</p><button data-action="readiness-redo">Redo</button></section>`;
  const q = (k: 'sleep' | 'soreness' | 'stress' | 'energy', label: string, lo: string, hi: string) => `
    <div class="q"><div class="qh">${label}</div>
      <div class="scale">${[1, 2, 3, 4, 5].map((n) => `<button class="num ${ui.readinessDraft[k] === n ? 'on' : ''}" data-action="rd" data-key="${k}" data-val="${n}">${n}</button>`).join('')}</div>
      <div class="ends"><span>${lo}</span><span>${hi}</span></div></div>`;
  const rehab = app.learned.ankleStatus !== 'cleared';
  const complete = (['sleep', 'soreness', 'stress', 'energy'] as const).every((k) => ui.readinessDraft[k]);
  return `<section class="card">
    <h2>30 second check-in</h2>
    ${q('sleep', 'Sleep', 'poor', 'great')}${q('soreness', 'Muscles', 'very sore', 'fresh')}${q('stress', 'Stress', 'high', 'low')}${q('energy', 'Energy', 'flat', 'buzzing')}
    ${rehab ? `<div class="q"><div class="qh">Ankle pain right now (optional)</div><div class="scale wrap">${Array.from({ length: 11 }, (_, n) => `<button class="num ${ui.anklePain === n ? 'on' : ''}" data-action="ankle-pain" data-val="${n}">${n}</button>`).join('')}</div></div>` : ''}
    <button class="primary" data-action="readiness-save" ${complete ? '' : 'disabled'}>Save check-in</button>
  </section>`;
}

// ------------------------------------------------------------ plan

function planView(plan: Plan, app: App, prefs: TodayPrefs, canSwap: boolean, x: PlanExplanation): string {
  const hr = app.learned.settings.heart_rate_device;
  const dumbbellsKnown = app.learned.equipment.confirmed;
  const blocks = plan.blocks.map((b) => `
    <div class="block"><div class="bh"><h3>${esc(b.title)}</h3><span class="dim">about ${b.est_min} min</span></div>
      ${b.items.map((it) => itemCard(it, hr, dumbbellsKnown, canSwap)).join('')}</div>`).join('');
  return `<section class="card plan">
    <h2>Your plan</h2>
    <p class="mode">${esc(modeWords[plan.mode]!)}</p>
    <p class="reason">${esc(plan.reason)}</p>
    ${plan.notes.map((n) => `<p class="note">${esc(n)}</p>`).join('')}
    ${plan.blocks.length ? whyCard(x) : ''}
    ${blocks || '<p>Nothing fits those settings. Try more time or a different place.</p>'}
    <p class="dim small">About ${plan.est_total_min} min in total.${canSwap && plan.blocks.length ? ' Not feeling one? Tap Swap and the plan picks something else for the same job.' : ''}</p>
    ${prefs.swapped?.length ? '<p><button class="chip" data-action="swap-undo">Put swapped exercises back</button></p>' : ''}
    ${!plan.blocks.length ? '' : canSwap ? '<button class="primary wide" data-action="start-session">Start session</button>'
      : '<a class="btn primary wide" href="#/session">Continue your workout in progress</a><p class="dim small">This plan is a preview. To start it instead, finish or discard the workout in progress first.</p>'}
  </section>`;
}

function itemCard(it: PlanItem, showHr: boolean, _db: boolean, canSwap: boolean): string {
  const ex = byId.get(it.exercise_id)!;
  const load = loadWords(it, usesDumbbell(ex));
  const rest = it.kind === 'cardio' ? '' : restWords(it.rest_s);
  const lines = [
    it.effort_cue ? `${esc(it.effort_cue)} <span class="dim">(effort ${it.effort} of 10)</span>` : '',
    it.talk_test ? `Talk test: ${esc(it.talk_test)}` : '',
    it.tempo ? `Speed: ${esc(it.tempo)}` : '',
    rest ? `Rest ${rest}` : '',
    load ? `Load: ${load}` : '',
    showHr && it.hr_target ? `Heart rate: ${it.hr_target[0]} to ${it.hr_target[1]}` : '',
    it.load_note ? `<em>${esc(it.load_note)}</em>` : '',
    it.note ? `<em>${esc(it.note)}</em>` : '',
  ].filter(Boolean);
  return `<div class="itemrow"><a class="item" href="#/exercise/${it.exercise_id}">
    <div class="ih"><strong>${esc(it.name)}</strong><span class="dose">${esc(doseWords(it))}</span></div>
    <div class="whatline">${esc(plain(it.exercise_id, ex.cue).what)}</div>
    ${it.why ? `<div class="whyline">Why: ${esc(it.why)}</div>` : ''}
    <div class="lines">${lines.map((l) => `<div>${l}</div>`).join('')}</div></a>
    ${canSwap ? `<button class="chip swap" data-action="swap" data-val="${it.exercise_id}">Swap this exercise</button>` : ''}</div>`;
}

// ------------------------------------------------------------ exercise detail

export function exerciseView(app: App, id: string): string {
  const ex = byId.get(id);
  if (!ex) return `${nav('today')}<main><p>That exercise was not found.</p><a href="#/">Back</a></main>`;
  const clip = app.memory.get(`video_clip:${id}`)?.value as string | undefined;
  const muscles = [...ex.primary.map((m) => `<strong>${muscleWord(m)}</strong>`), ...ex.secondary.map(muscleWord)].join(', ');
  return `${nav('today')}
  <main>
    <p><a href="#/">&larr; Back to today</a></p>
    <h1>${esc(ex.name)}</h1>
    ${demoMedia(id, ex.name) || '<div class="card dim">No picture for this one yet. Use the demo links below.</div>'}
    <section class="card">
      <p class="big">${esc(plain(id, ex.cue).what)}</p>
      ${plain(id, ex.cue).how.length ? `<h3>How to do it</h3><ol class="how">${plain(id, ex.cue).how.map((h) => `<li>${esc(h)}</li>`).join('')}</ol>` : ''}
      ${ex.tempo ? `<p>Speed: ${esc(ex.tempo)}</p>` : ''}
      ${muscles ? `<p>Works: ${muscles}</p>` : ''}
      ${ex.needs.length ? `<p>You need: ${esc(ex.needs.join(', '))}</p>` : ''}
    </section>
    <section class="card">
      <h2>Short demo</h2>
      ${clip ? `<p><a class="btn" href="${esc(clip)}" target="_blank" rel="noopener">Watch your clip</a></p><p class="dim small">This is the clip you saved.</p>` : '<p class="dim">No clip saved yet.</p>'}
      ${clip ? '' : suggestBlock(id)}
      <p><a class="btn" href="${shortDemoSearch(ex.video_query)}" target="_blank" rel="noopener">Find a short demo (under 4 min)</a></p>
      <p><a href="${plainSearch(ex.video_query)}" target="_blank" rel="noopener" class="small">Plain search if that list looks wrong</a></p>
      ${clipForm(id)}
    </section>
  </main>`;
}

/** Video if there is one, else the picture frames, with credit and any variation note. Shared with the guided session. */
export function demoMedia(id: string, name: string): string {
  const v = demoVideo(id);
  const imgs = imageUrls(id);
  const info = imageInfo(id);
  if (v) return `<figure class="demo-video"><video src="${v.file}" poster="${v.poster}" controls muted loop playsinline preload="none" aria-label="${esc(name)} demonstration"></video>
    <figcaption class="dim small">${v.secs ? `${v.secs} second clip. ` : ''}${v.note ? `<strong>${esc(v.note)}</strong> ` : ''}${esc(v.credit)}</figcaption></figure>`;
  if (!imgs.length) return '';
  return `<div class="demo" data-frames='${esc(JSON.stringify(imgs))}'><img src="${imgs[0]}" alt="${esc(name)} demonstration" /></div>
    <p class="dim small">${info?.note ? `<strong>${esc(info.note)}</strong> ` : ''}${esc(info?.credit ?? '')}</p>`;
}

function suggestBlock(id: string): string {
  const s = suggestedClip(id);
  if (!s) return '';
  return `<div class="suggest"><p><a class="btn" href="${s.url}" target="_blank" rel="noopener">Suggested clip (${clipLength(s.secs)})</a></p>
    <p class="dim small">"${esc(s.title)}". Picked automatically, not checked by you. If it is good, keep it.</p>
    <button class="chip" data-action="clip-use" data-val="${id}">Keep this clip</button></div>`;
}

function clipForm(id: string): string {
  return `<div class="clipform"><input type="url" id="clip-${id}" placeholder="Paste a clip link (ideally under 90 seconds)" />
    <button class="primary" data-action="clip-save" data-val="${id}">Save clip</button></div>`;
}

// ------------------------------------------------------------ vet clips

export function clipsView(app: App, prefs: TodayPrefs): string {
  const { plan } = planForToday(app, prefs);
  const todayIds = new Set(plan.blocks.flatMap((b) => b.items.map((i) => i.exercise_id)));
  const missing = library.exercises.filter((e) => !app.memory.has(`video_clip:${e.id}`));
  missing.sort((a, b) => Number(todayIds.has(b.id)) - Number(todayIds.has(a.id)) || a.name.localeCompare(b.name));
  const saved = library.exercises.length - missing.length;
  return `${nav('clips')}
  <main>
    <h1>Vet clips</h1>
    <p class="dim">${saved} of ${library.exercises.length} exercises have a clip you saved. Pick short ones that get to the movement fast. Clips in today's plan come first.</p>
    ${missing.map((e) => `<div class="card">
      <strong>${esc(e.name)}</strong>${todayIds.has(e.id) ? ' <span class="tag">in today\'s plan</span>' : ''}
      ${suggestBlock(e.id)}
      <p><a href="${shortDemoSearch(e.video_query)}" target="_blank" rel="noopener">Search for a short demo</a></p>
      ${clipForm(e.id)}</div>`).join('') || '<p>Every exercise has a clip.</p>'}
  </main>`;
}
