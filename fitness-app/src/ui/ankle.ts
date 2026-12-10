import { CONFIG } from '../config';
import { evaluateGate, nextJumpTarget, nextStatus, RTB_WEEKS, rtbStatus } from '../engine';
import type { App } from '../app/state';
import { stageNow } from '../app/plan';
import type { AnkleGateEntry, AnkleStatus } from '../types';
import { tabs } from './progress';
import { esc } from './words';

export const STAGE_NAME: Record<AnkleStatus, string> = {
  unknown: 'Not set yet', acute: 'Rest and protect', stage1: 'Stage 1: calm and load', stage2: 'Stage 2: strength and balance',
  stage3: 'Stage 3: elastic and hop', stage4: 'Stage 4: change of direction and court', cleared: 'Fully cleared',
};

const STAGE_CONTENT: Partial<Record<AnkleStatus, string>> = {
  stage1: 'Walking as tolerated, ankle circles, gentle in and out holds, double-leg calf raises, knee-to-wall stretch, balance on one leg with eyes open.',
  stage2: 'Single-leg calf raises (straight and bent knee), band or wall eversion, balance with eyes closed and on a soft surface, single-leg reach, step-downs.',
  stage3: 'Pogo jumps, double then single-leg hops in place, forward and sideways hops, skipping, jogging, straight-line runs.',
  stage4: 'Side shuffles, 45 then 90 degree cuts, braking, defensive slides, layups, reactive drills, then full practice.',
  cleared: 'Keep a short ankle block 2 to 3 times a week for at least 6 months. Balance work cuts re-sprains.',
};

const latestGate = (app: App): AnkleGateEntry | null => {
  const g = app.logs.filter((l): l is AnkleGateEntry => l.kind === 'ankle_gate');
  return g.length ? g[g.length - 1]! : null;
};

const num = (id: string, label: string, w = 76) =>
  `<label class="f">${label}<input type="number" inputmode="decimal" step="any" id="${id}" style="width:${w}px" /></label>`;
const pairRow = (key: string, label: string, hint: string) => `
  <div class="q"><div class="qh">${label} <span class="dim small">${hint}</span></div>
    <div class="row">${num(`ag-${key}-left`, 'left')}${num(`ag-${key}-right`, 'right')}</div></div>`;
const scale = (key: string, label: string, ui: Record<string, number | null>) => `
  <div class="q"><div class="qh">${label}</div><div class="scale wrap">${Array.from({ length: 11 }, (_, n) =>
    `<button class="num ${ui[key] === n ? 'on' : ''}" data-action="ag-scale" data-key="${key}" data-val="${n}">${n}</button>`).join('')}</div></div>`;
const yn = (key: string, label: string, cur: boolean | null | undefined) => `
  <div class="q"><div class="qh">${label}</div><div class="row">
    <button class="chip ${cur === true ? 'on' : ''}" data-action="ag-yn" data-key="${key}" data-val="yes">Yes</button>
    <button class="chip ${cur === false ? 'on' : ''}" data-action="ag-yn" data-key="${key}" data-val="no">No</button></div></div>`;

export interface AnkleUi {
  scales: Record<string, number | null>;
  swelling: 'better' | 'same' | 'worse' | null;
  yn: Record<string, boolean | undefined>;
  notice: string | null;
}

function checklist(app: App, entry: AnkleGateEntry | null): string {
  const status = app.learned.ankleStatus;
  if (status === 'cleared' || status === 'unknown') return '';
  const res = evaluateGate(status, entry ?? emptyEntry(), app.learned.settings.injured_side);
  const icon = (ok: boolean | null) => (ok === null ? '○' : ok ? '✓' : '✗');
  const cls = (ok: boolean | null) => (ok === null ? 'dim' : ok ? 'ok' : 'bad');
  const next = nextStatus(status);
  const paass = status === 'stage4' && res.met ? `
    <p class="small"><strong>Last step before full return.</strong> Tick each one honestly.</p>
    ${['Pain: none or minimal in play', 'Ankle strength and movement match the other side', 'Confidence: you trust it', 'Balance: steady on one leg, eyes closed', 'Sport performance: full practice without trouble']
      .map((t, i) => `<label class="check"><input type="checkbox" class="paass" data-i="${i}" /> ${t}</label>`).join('')}
    <p><button class="primary wide" data-action="paass-clear">Mark ankle fully cleared</button></p>` : '';
  const up = status !== 'stage4' && res.met ? `<p><button class="primary wide" data-action="ankle-up" data-val="${next}">Move up to ${esc(STAGE_NAME[next])}</button></p>` : '';
  return `<section class="card">
    <h2>To leave this stage</h2>
    ${res.checks.map((c) => `<div class="${cls(c.ok)}">${icon(c.ok)} ${esc(c.label)}</div>`).join('')}
    ${res.met ? '<p><strong>All gates met.</strong></p>' : `<p class="dim small">${entry ? 'Log a new check-in as you improve.' : 'Do a check-in below to see where you stand.'}</p>`}
    ${up}${paass}
  </section>`;
}

const emptyEntry = (): AnkleGateEntry => ({
  id: '', created_at: '', kind: 'ankle_gate', pain_during: null, pain_next_morning: null, swelling: null, knee_to_wall_cm: {},
  sl_calf_raises: {}, eyes_closed_balance_s: {}, hop_distance_cm: {}, side_hop_count: {}, hop_confident: null, full_practice_ok: null,
});

export function ankleView(app: App, au: AnkleUi): string {
  const L = app.learned;
  const now = new Date();
  const stage = stageNow(app, now);
  const stepped = L.ankleStepBackUntil && L.ankleStepBackUntil > now;
  const entry = latestGate(app);
  const status = L.ankleStatus;
  const opt = (v: AnkleStatus, t: string) => `<button class="chip ${status === v ? 'on' : ''}" data-action="ankle-set" data-val="${v}">${t}</button>`;
  const side = L.settings.injured_side;
  const sideChip = (v: 'left' | 'right') => `<button class="chip ${side === v ? 'on' : ''}" data-action="ankle-side" data-val="${v}">${v === 'left' ? 'Left' : 'Right'}</button>`;
  return `${tabs('ankle')}<main>
    <h1>Ankle</h1>
    ${au.notice ? `<div class="card notice">${esc(au.notice)}</div>` : ''}
    <section class="card">
      <h2>${esc(STAGE_NAME[status])}</h2>
      ${stepped ? `<p class="bad"><strong>Short step back until ${L.ankleStepBackUntil!.toLocaleString('en-AU', { weekday: 'short', hour: 'numeric', minute: '2-digit' })}.</strong> Today's plan treats you as stage ${stage}.</p>` : ''}
      <p>${esc(STAGE_CONTENT[status] ?? 'Pick the stage that fits you best below. It decides which exercises can show up.')}</p>
      <p class="dim small">${status === 'cleared' ? 'Ankle block: 2 to 3 times a week.' : 'Ankle block: every day, 5 to 10 minutes. It sits at the start of your plan.'}</p>
      <p class="dim small">Injured side: ${sideChip('left')} ${sideChip('right')}</p>
      <details><summary>Change stage</summary><div class="row wrap">
        ${opt('stage1', 'Stage 1')}${opt('stage2', 'Stage 2')}${opt('stage3', 'Stage 3')}${opt('stage4', 'Stage 4')}${opt('cleared', 'Cleared')}</div></details>
    </section>

    <details class="card" ${entry ? '' : 'open'}><summary><strong>When to see a physio or doctor</strong></summary>
      <p>Stop and get it checked before you progress if you have marked swelling, bruising, you cannot put weight on it, the bone is tender to touch, or the ankle keeps giving way.</p>
    </details>

    ${checklist(app, entry)}

    <section class="card">
      <h2>Check-in</h2>
      <p class="dim small">Fill in what you can. Leave the rest. Do it every few days, and the morning after harder sessions.</p>
      ${scale('pain_during', 'Pain during exercise or walking (0 to 10)', au.scales)}
      ${scale('pain_next_morning', 'Pain the next morning (0 to 10)', au.scales)}
      <div class="q"><div class="qh">Swelling compared with yesterday</div><div class="row">
        ${(['better', 'same', 'worse'] as const).map((s) => `<button class="chip ${au.swelling === s ? 'on' : ''}" data-action="ag-swell" data-val="${s}">${s[0]!.toUpperCase() + s.slice(1)}</button>`).join('')}</div></div>
      ${pairRow('ktw', 'Knee-to-wall', 'cm, toes to wall')}
      ${pairRow('calf', 'Single-leg calf raises', 'reps in a row')}
      ${pairRow('bal', 'Eyes-closed balance', 'seconds')}
      ${pairRow('hop', 'Single-leg hop distance', 'cm')}
      ${pairRow('side', 'Side hops in 30 seconds', 'count')}
      ${yn('hop_confident', 'Do hops feel confident?', au.yn['hop_confident'])}
      ${yn('full_practice_ok', 'Full practice without pain or giving way?', au.yn['full_practice_ok'])}
      <p><button class="primary wide" data-action="ankle-save">Save check-in</button></p>
      <p class="dim small">If pain next morning is ${CONFIG.ankle.stepBackPain} or more, or swelling is worse, the plan steps you back a stage for ${CONFIG.ankle.stepBackHours} hours. That is protection, not failure.</p>
    </section>

    <section class="card">
      <h2>Basketball</h2>
      <p>Wear a lace-up brace or tape on court. It cuts new ankle injuries by about two thirds.</p>
      <p><a href="#/return">Return-to-basketball plan</a></p>
    </section>
  </main>`;
}

export function returnView(app: App, now = new Date()): string {
  const L = app.learned;
  const stage = stageNow(app, now);
  const st = rtbStatus(L.rtb, now, stage);
  const weekRow = (w: (typeof RTB_WEEKS)[number]) => `
    <div class="arow"><div class="ah"><strong>Week ${w.week}</strong><span class="dim small">needs stage ${w.minStage}</span></div>
      <div class="small">${esc(w.aerobic)}</div>
      <div class="small">Jumps: ${w.contacts[0]} to ${w.contacts[1]} contacts. ${esc(w.jumps)}</div>
      <div class="small">Court: ${esc(w.court)}</div>
      <div class="small">Strength: ${esc(w.strength)}</div></div>`;
  let body: string;
  if (st.state === 'off') {
    body = `<section class="card"><h2>Four weeks back to the court</h2>
      <p>Each week unlocks only when your ankle stage allows it, so it can run slower than the calendar. That is the point.</p>
      <p>${stage >= 2 ? 'Your ankle is ready to begin week 1.' : 'Week 1 needs ankle stage 2. You are at stage ' + stage + '. You can start the clock later.'}</p>
      <p><button class="primary wide" data-action="rtb-start" ${stage >= 2 ? '' : 'disabled'}>Start the plan</button></p></section>
      <section class="card"><h2>The four weeks</h2>${RTB_WEEKS.map(weekRow).join('')}</section>`;
  } else {
    const w = st.week;
    const gate = latestGate(app);
    const flare = !!gate && ((gate.pain_next_morning ?? 0) >= CONFIG.ankle.stepBackPain || gate.swelling === 'worse');
    const used = app.logs.filter((l) => l.kind === 'session').reduce((a, l) => {
      const s = l as { jump_contacts?: number; created_at: string };
      return new Date(s.created_at).getTime() > now.getTime() - 7 * 86_400_000 ? a + (s.jump_contacts ?? 0) : a;
    }, 0);
    const target = w ? nextJumpTarget(used, !flare, w.contacts) : 0;
    body = `<section class="card"><h2>${st.state === 'finished' ? 'Plan complete' : st.state === 'blocked' ? 'On hold' : esc(st.message)}</h2>
      ${st.state !== 'active' ? `<p>${esc(st.message)}</p>` : st.heldBack ? `<p class="bad">${esc(st.message)}</p>` : ''}
      ${w ? `<div class="arow"><div class="small">${esc(w.aerobic)}</div>
        <div class="small">Jumps: ${w.contacts[0]} to ${w.contacts[1]} contacts this week. ${esc(w.jumps)}</div>
        <div class="small">Court: ${esc(w.court)}</div>
        <div class="small">Strength: ${esc(w.strength)}</div></div>
        <p>Jump contacts in the last 7 days: <strong>${used}</strong>. ${flare ? 'Your last check-in showed a flare-up, so hold the count steady.' : `Next session aim for about <strong>${target}</strong>.`}</p>` : ''}
      <p><button class="chip" data-action="rtb-stop">Stop the plan</button></p></section>
      <section class="card"><h2>All four weeks</h2>${RTB_WEEKS.map(weekRow).join('')}</section>`;
  }
  return `${tabs('ankle')}<main><h1>Return to basketball</h1>${body}
    <p class="dim small"><a href="#/ankle">Back to ankle</a></p></main>`;
}
