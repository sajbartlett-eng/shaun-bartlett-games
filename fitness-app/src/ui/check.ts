import { CONFIG } from '../config';
import { AREA_LABEL, checkDue, testsForStage, type TestDef } from '../engine';
import type { App } from '../app/state';
import { stageNow } from '../app/plan';
import type { BenchmarkResult } from '../types';
import { tabs } from './progress';
import { esc } from './words';

const input = (t: TestDef, side: string | null) =>
  `<label class="f">${side ? side : t.unit}<input type="number" inputmode="decimal" step="any" data-test="${t.id}" data-side="${side ?? ''}" style="width:84px" /></label>`;

export function checkView(app: App, mode: 'quick' | 'full'): string {
  const stage = stageNow(app);
  const { allowed, locked } = testsForStage(stage, mode === 'quick');
  const bench = app.logs.filter((l): l is BenchmarkResult => l.kind === 'benchmark');
  const due = checkDue(bench, new Date());
  const rows = allowed.map((t) => `
    <div class="card">
      <strong>${esc(t.label)}</strong> <span class="dim small">${AREA_LABEL[t.area]}</span>
      <p class="dim small">${esc(t.how)}</p>
      <div class="row">${t.perSide ? input(t, 'left') + input(t, 'right') : input(t, null)}
        ${t.withLoad ? `<label class="f">weight kg<input type="number" inputmode="decimal" step="any" data-load-for="${t.id}" style="width:84px" /></label>` : ''}</div>
    </div>`).join('');
  const lockedRows = locked.length ? `<details><summary>${locked.length} tests locked by your ankle stage</summary>${locked.map((t) => `<div class="dim small">${esc(t.label)}: unlocks at stage ${t.minStage}</div>`).join('')}</details>` : '';
  return `${tabs('progress')}<main>
    <h1>${mode === 'quick' ? 'Quick check' : 'Full check'}</h1>
    <p class="dim">${due ? `A ${due === 'baseline' ? 'baseline' : due} check is due.` : 'Not due yet, but you can log one any time.'} Fill in what you do today. Skip the rest. Not on a hot day if you can help it: hot results are kept out of your trend.</p>
    <div class="row">
      <a class="chip ${mode === 'quick' ? 'on' : ''}" href="#/check/quick">Quick (2 min)</a>
      <a class="chip ${mode === 'full' ? 'on' : ''}" href="#/check/full">Full (15 min)</a></div>
    ${rows}${lockedRows}
    <p><button class="primary wide" data-action="check-save" data-val="${mode}">Save results</button></p>
    <p class="dim small">Every ${CONFIG.benchmarks.quickCheckIntervalWeeks} weeks for a quick check, every ${CONFIG.benchmarks.intervalWeeks} weeks for a full one.</p>
  </main>`;
}
