import { doneCounts, type Draft, type DraftItem } from '../app/session';
import { esc } from './words';

const rirOptions = [0, 1, 2, 3, 4];

function setRow(it: DraftItem, b: number, i: number, s: number): string {
  const set = it.sets[s]!;
  const timed = it.unit === 'seconds';
  const field = (f: string, v: number | null, label: string, w = 64) =>
    `<label class="f">${label}<input type="number" inputmode="decimal" step="any" data-change="field" data-f="${f}" data-b="${b}" data-i="${i}" data-s="${s}" value="${v ?? ''}" style="width:${w}px" /></label>`;
  return `<div class="setrow ${set.done ? 'done' : ''}">
    <span class="sn">${s + 1}</span>
    ${field('reps', set.reps, timed ? 'sec' : 'reps')}
    ${field('load', set.load, 'kg')}
    <label class="f">left<select data-change="field" data-f="rir" data-b="${b}" data-i="${i}" data-s="${s}">
      ${rirOptions.map((r) => `<option value="${r}" ${set.rir === r ? 'selected' : ''}>${r}${r === 4 ? '+' : ''}</option>`).join('')}</select></label>
    <button class="tick ${set.done ? 'on' : ''}" data-action="set-toggle" data-b="${b}" data-i="${i}" data-s="${s}" aria-label="Set ${s + 1} done">${set.done ? '&#10003;' : 'Done'}</button>
  </div>`;
}

function itemCard(it: DraftItem, b: number, i: number): string {
  if (it.kind === 'cardio') {
    const done = it.sets[0]!.done;
    return `<div class="logitem ${done ? 'done' : ''}">
      <div class="ih"><strong><a href="#/exercise/${it.exercise_id}">${esc(it.name)}</a></strong><span class="dose">${esc(it.planned)}</span></div>
      <div class="setrow ${done ? 'done' : ''}">
        <label class="f">min each<input type="number" inputmode="decimal" data-change="field" data-f="minutes" data-b="${b}" data-i="${i}" data-s="0" value="${it.minutes ?? ''}" style="width:64px" /></label>
        <label class="f">effort<input type="number" min="1" max="10" inputmode="numeric" data-change="field" data-f="effort" data-b="${b}" data-i="${i}" data-s="0" value="${it.effort ?? ''}" style="width:56px" /></label>
        <button class="tick ${done ? 'on' : ''}" data-action="set-toggle" data-b="${b}" data-i="${i}" data-s="0">${done ? '&#10003;' : 'Done'}</button>
      </div></div>`;
  }
  return `<div class="logitem">
    <div class="ih"><strong><a href="#/exercise/${it.exercise_id}">${esc(it.name)}</a></strong><span class="dose">${esc(it.planned)}</span></div>
    ${it.to_failure_last_set ? '<p class="note">Last set: go until you cannot do another good rep.</p>' : ''}
    ${it.sets.map((_, s) => setRow(it, b, i, s)).join('')}</div>`;
}

export function sessionView(d: Draft | null): string {
  const nav = `<nav class="tabs"><a href="#/">Today</a><a href="#/progress">Progress</a><a href="#/clips">Vet clips</a></nav>`;
  if (!d) return `${nav}<main><h1>No session running</h1><p><a href="#/">Back to today</a></p></main>`;
  const { done, total } = doneCounts(d);
  const spread = d.format === 'spread';
  const blocks = d.blocks.map((blk, b) => `
    <section class="card">
      <div class="bh"><h3>${esc(blk.title)}</h3>${spread ? `<button data-action="bout-done" data-b="${b}">Mark bout done</button>` : ''}</div>
      ${blk.items.map((it, i) => itemCard(it, b, i)).join('')}</section>`).join('');
  const finish = d.finishing ? `
    <section class="card">
      <h2>How hard was the session overall?</h2>
      <div class="scale wrap">${Array.from({ length: 10 }, (_, n) => `<button class="num ${d.effort === n + 1 ? 'on' : ''}" data-action="effort" data-val="${n + 1}">${n + 1}</button>`).join('')}</div>
      <p class="dim small">1 is a stroll. 10 is the hardest you can imagine.</p>
      <button class="primary" data-action="finish-save" ${d.effort ? '' : 'disabled'}>Save session</button>
    </section>` : `<button class="primary wide" data-action="finish-open">Finish session</button>`;
  return `${nav}<main>
    <h1>${spread ? 'Spread day' : 'Session'}</h1>
    <p class="dim">${done} of ${total} done. Saved as you go, so you can close the app and come back.</p>
    <p class="dim small">Boxes are filled in from the plan. Change anything that differs from what you actually did, then tap Done.</p>
    ${blocks}${finish}
    <p><button class="link" data-action="discard">Discard this session</button></p>
  </main>`;
}
