import { library } from '../data/library';
import { CONFIG } from '../config';
import { AREA_LABEL, areaTrends, checkDue, coverageWord, computeTrainingState, recoveryPrior, type AreaRow, type Scorecard } from '../engine';
import type { App } from '../app/state';
import { scorecardNow } from '../app/plan';
import type { BenchmarkResult, Muscle } from '../types';
import { esc, muscleWord } from './words';

export const tabs = (active: 'today' | 'progress' | 'ankle' | 'clips' | 'settings') => `
  <nav class="tabs">
    <a href="#/" class="${active === 'today' ? 'on' : ''}">Today</a>
    <a href="#/progress" class="${active === 'progress' ? 'on' : ''}">Progress</a>
    <a href="#/ankle" class="${active === 'ankle' ? 'on' : ''}">Ankle</a>
    <a href="#/clips" class="${active === 'clips' ? 'on' : ''}">Clips</a>
    <a href="#/settings" class="${active === 'settings' ? 'on' : ''}">Settings</a>
  </nav>`;

const STATUS_WORD: Record<string, string> = { on_track: 'On track', behind: 'Behind', failing: 'Failing', building: 'Building', locked: 'Locked' };
const VERDICT_WORD: Record<string, string> = { improving: 'Improving', holding: 'Holding', declining: 'Declining', building: 'Too early to tell' };

export function verdictBanner(sc: Scorecard, link = true): string {
  return `<section class="card verdict v-${sc.verdict}">
    <div class="vword">${VERDICT_WORD[sc.verdict]}</div>
    <p>${esc(sc.verdictText)}</p>
    ${sc.topFix ? `<p class="fix"><strong>Do this:</strong> ${esc(sc.topFix)}</p>` : ''}
    ${link ? '<a href="#/progress">See the full picture</a>' : ''}
  </section>`;
}

const rowHtml = (r: AreaRow) => `
  <div class="arow s-${r.status}">
    <div class="ah"><strong>${esc(r.label)}</strong><span class="pill p-${r.status}">${STATUS_WORD[r.status]}</span></div>
    <p>${esc(r.headline)}</p>
    ${r.fix ? `<p class="fix">${esc(r.fix)}</p>` : ''}
    ${r.details.length ? `<details><summary>Numbers</summary>${r.details.map((d) => `<div class="dim small">${esc(d)}</div>`).join('')}</details>` : ''}
  </div>`;

const REGIONS: { name: string; muscles: Muscle[] }[] = [
  { name: 'Legs', muscles: ['quads', 'glutes', 'hamstrings', 'calves', 'adductors'] },
  { name: 'Pushing', muscles: ['chest', 'front_delts', 'side_delts', 'triceps'] },
  { name: 'Pulling', muscles: ['upper_back_lats', 'rear_delts', 'biceps'] },
  { name: 'Core', muscles: ['trunk'] },
];

export function progressView(app: App): string {
  const now = new Date();
  const sc = scorecardNow(app, now);
  const state = computeTrainingState(app.logs, library, now);
  const bench = app.logs.filter((l): l is BenchmarkResult => l.kind === 'benchmark');
  const due = checkDue(bench, now);
  const dueText = due === 'baseline' ? 'Set your baseline. It takes about 2 minutes for the quick version.'
    : due === 'full' ? 'A full benchmark check is due (about 15 minutes).' : due === 'quick' ? 'A 2 minute quick check is due.' : 'Your next check is not due yet.';

  const regions = REGIONS.map((r) => {
    const avg = r.muscles.reduce((a, m) => a + (state.setsDone7d[m] ?? 0), 0) / r.muscles.length;
    const word = avg >= CONFIG.dose.weeklySetsTarget * 0.8 ? 'well covered' : avg >= CONFIG.dose.minSets ? 'okay' : 'behind';
    return `<div class="reg"><span>${r.name}</span><span class="pill p-${word === 'behind' ? 'behind' : word === 'okay' ? 'building' : 'on_track'}">${word}</span></div>`;
  }).join('');
  const muscleRows = library.muscles.filter((m) => !['rotator_cuff', 'forearms_grip', 'tibialis_peroneals'].includes(m))
    .map((m) => `<div class="dim small">${muscleWord(m)}: ${(state.setsDone7d[m] ?? 0).toFixed(1)} sets in 7 days (${coverageWord(m, state)})</div>`).join('');

  const learnedLines: string[] = [];
  for (const [m, h] of Object.entries(app.learned.recoveryHours)) {
    const prior = recoveryPrior(m as Muscle);
    learnedLines.push(`${muscleWord(m as Muscle)} now need about ${Math.round(h as number)} hours between hard sessions (started at ${prior}).`);
  }
  for (const [m, b] of Object.entries(app.learned.rirBias)) {
    const v = b as number;
    if (Math.abs(v) >= 1) learnedLines.push(v > 0 ? `On ${muscleWord(m as Muscle).toLowerCase()} you can do about ${v.toFixed(0)} more reps than you think you can. Push closer to the limit.` : `On ${muscleWord(m as Muscle).toLowerCase()} you tend to overrate how much is left. Leave a bit more in the tank.`);
  }

  const trends = areaTrends(bench).filter((t) => t.tests.length);
  const results = trends.map((t) => `<div class="dim small"><strong>${AREA_LABEL[t.area]}</strong>: ${t.trend}</div>${t.tests.map((x) => `<div class="dim small">&nbsp;&nbsp;${esc(x.def.label)}${x.side ? ` (${x.side})` : ''}: ${x.result.from === null ? 'baseline set' : `${x.result.from.toFixed(1)} to ${x.result.to!.toFixed(1)} ${x.def.unit} (${x.result.trend})`}${x.result.askContext ? ' - big drop, was it a bad day?' : ''}</div>`).join('')}`).join('');

  return `${tabs('progress')}<main>
    <h1>Progress</h1>
    <p class="dim">Straight talk on whether you are declining, holding or improving. It checks itself every time you open the app.</p>
    ${verdictBanner(sc, false)}
    <section class="card"><h2>By area</h2>${sc.rows.map(rowHtml).join('')}</section>
    <section class="card"><h2>This week, body by body</h2>${regions}
      <details><summary>Numbers</summary>${muscleRows}</details></section>
    <section class="card"><h2>Benchmark checks</h2>
      <p>${dueText}</p><a class="btn" href="#/check">Do a check</a>
      ${results ? `<details><summary>Results so far</summary>${results}</details>` : ''}</section>
    ${learnedLines.length ? `<section class="card"><h2>What the app has learned about you</h2>${learnedLines.map((l) => `<p>${esc(l)}</p>`).join('')}</section>` : ''}
  </main>`;
}
