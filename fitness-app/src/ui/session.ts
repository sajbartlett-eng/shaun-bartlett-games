import { byId } from '../data/library';
import { plain, repWord } from '../data/plain';
import { imageUrls } from '../app/media';
import { doneCounts, flatItems, itemDone, type Draft, type DraftItem } from '../app/session';
import { esc, restWords } from './words';

const rirChoices: [number, string][] = [[0, '0 (all out)'], [1, '1'], [2, '2'], [3, '3'], [4, '4 or more']];

const NAV = `<nav class="tabs"><a href="#/">Today</a><a href="#/progress">Progress</a><a href="#/ankle">Ankle</a><a href="#/clips">Clips</a><a href="#/settings">Settings</a></nav>`;

const repLabel = (it: DraftItem) => {
  if (it.unit === 'seconds') return 'Seconds';
  const w = repWord(it.exercise_id, 2);
  return w[0]!.toUpperCase() + w.slice(1);
};

function setRow(it: DraftItem, b: number, i: number, s: number, withTitle: boolean): string {
  const set = it.sets[s]!;
  const side = plain(it.exercise_id).side;
  const field = (f: string, v: number | null, label: string, w = 76) =>
    `<label class="f">${label}<input type="number" inputmode="decimal" step="any" data-change="field" data-f="${f}" data-b="${b}" data-i="${i}" data-s="${s}" value="${v ?? ''}" style="width:${w}px" /></label>`;
  const hasLoad = it.has_load ?? set.load !== null;
  const rirOn = it.rir_input ?? set.rir !== null;
  return `<div class="setrow ${set.done ? 'done' : ''}">
    ${withTitle ? `<div class="settitle">Set ${s + 1} of ${it.sets.length}${side ? ' (do both sides)' : ''}</div>` : `<span class="sn">${s + 1}</span>`}
    ${field('reps', set.reps, `${repLabel(it)} done`)}
    ${hasLoad ? field('load', set.load, 'Weight kg', 84) : ''}
    ${rirOn ? `<label class="f">Reps still in the tank<select data-change="field" data-f="rir" data-b="${b}" data-i="${i}" data-s="${s}">
      ${rirChoices.map(([r, t]) => `<option value="${r}" ${set.rir === r ? 'selected' : ''}>${t}</option>`).join('')}</select></label>` : ''}
    <button class="tick ${set.done ? 'on' : ''}" data-action="set-toggle" data-b="${b}" data-i="${i}" data-s="${s}" aria-label="Set ${s + 1} done">${set.done ? '&#10003; Done' : 'Done'}</button>
  </div>`;
}

function cardioRow(it: DraftItem, b: number, i: number): string {
  const done = it.sets[0]!.done;
  return `<div class="setrow ${done ? 'done' : ''}">
    <label class="f">Minutes each<input type="number" inputmode="decimal" data-change="field" data-f="minutes" data-b="${b}" data-i="${i}" data-s="0" value="${it.minutes ?? ''}" style="width:84px" /></label>
    <label class="f">Effort, 1 to 10<input type="number" min="1" max="10" inputmode="numeric" data-change="field" data-f="effort" data-b="${b}" data-i="${i}" data-s="0" value="${it.effort ?? ''}" style="width:72px" /></label>
    <button class="tick ${done ? 'on' : ''}" data-action="set-toggle" data-b="${b}" data-i="${i}" data-s="0">${done ? '&#10003; Done' : 'Done'}</button>
  </div>`;
}

const TERMS = (it: DraftItem) => {
  const w = repWord(it.exercise_id, 1);
  const ranged = it.sets.length > 1;
  return `<details class="terms"><summary>What do "sets" and "reps" mean?</summary>
    <p><strong>Rep</strong> is one go at the movement${w !== 'rep' ? `. Here one rep is one ${esc(w)}` : ''}.</p>
    <p><strong>Set</strong> is a group of reps done in a row. Then you rest, then do the next set.${ranged ? ` So ${esc(it.dose ?? it.planned)} means the whole thing is done ${it.sets.length} times with a rest between.` : ''}</p>
    ${it.rir_input ? `<p><strong>Reps still in the tank</strong> is how many more good reps you could have done when you stopped. 3 means you stopped with about 3 to spare, so the set felt tough but not a struggle. 0 means you could not do another. A best guess is fine.</p>` : ''}
    ${it.unit === 'seconds' ? '<p>For holds, you count seconds instead of reps.</p>' : ''}
  </details>`;
};

function targetCard(it: DraftItem): string {
  const lines = [
    it.tempo ? `Speed: ${esc(it.tempo)}` : '',
    it.rest_s ? `Rest between sets: ${restWords(it.rest_s)}` : '',
    it.talk ? `Talk test: ${esc(it.talk)}` : '',
    it.effort_cue ? esc(it.effort_cue) : '',
    it.to_failure_last_set ? 'On the last set, keep going until you cannot do another good rep.' : '',
  ].filter(Boolean);
  return `<section class="card"><h2>Your target</h2>
    <p class="big">${esc(it.dose ?? it.planned)}</p>
    ${lines.map((l) => `<div>${l}</div>`).join('')}${TERMS(it)}</section>`;
}

function guided(d: Draft): string {
  const flat = flatItems(d);
  const step = Math.min(Math.max(d.step ?? 0, 0), flat.length - 1);
  const pos = flat[step]!;
  const it = d.blocks[pos.b]!.items[pos.i]!;
  const blk = d.blocks[pos.b]!;
  const p = plain(it.exercise_id, byId.get(it.exercise_id)?.cue ?? '');
  const imgs = imageUrls(it.exercise_id);
  const last = step === flat.length - 1;
  const done = itemDone(it);
  const cardio = it.kind === 'cardio';
  return `${NAV}<main class="guided">
    <div class="steps-head"><span>Exercise ${step + 1} of ${flat.length}</span><span class="pill">${esc(blk.title)}</span></div>
    <div class="progressbar"><div style="width:${Math.round((step / flat.length) * 100)}%"></div></div>
    <h1>${esc(it.name)}</h1>
    <p class="what">${esc(p.what)}</p>
    ${imgs.length ? `<div class="demo" data-frames='${esc(JSON.stringify(imgs))}'><img src="${imgs[0]}" alt="${esc(it.name)} demonstration" /></div>` : ''}
    ${p.how.length ? `<section class="card"><h2>How to do it</h2><ol class="how">${p.how.map((h) => `<li>${esc(h)}</li>`).join('')}</ol>
      <p class="dim small"><a href="#/exercise/${it.exercise_id}">More help and a video link</a></p></section>` : ''}
    ${cardio ? `<section class="card"><h2>Your target</h2><p class="big">${esc(it.dose ?? it.planned)}</p>
      ${it.talk ? `<div>Talk test: ${esc(it.talk)}</div>` : ''}${it.effort_cue ? `<div>${esc(it.effort_cue)}</div>` : ''}</section>` : targetCard(it)}
    <section class="card"><h2>Log it</h2>
      <p class="dim small">The boxes are filled in from the plan. Change anything that differs from what you did, then tap Done.</p>
      ${cardio ? cardioRow(it, pos.b, pos.i) : it.sets.map((_, s) => setRow(it, pos.b, pos.i, s, true)).join('')}
    </section>
    <div class="navrow">
      <button data-action="step" data-val="back" ${step === 0 ? 'disabled' : ''}>Back</button>
      <button class="${done ? 'primary' : ''}" data-action="step" data-val="next">${last ? 'Finish' : done ? 'Next exercise' : 'Skip to next'}</button>
    </div>
    <p class="dim small">${doneCounts(d).done} of ${doneCounts(d).total} sets done. Saved as you go, so you can close the app and come back.</p>
    <p><button class="link" data-action="view" data-val="list">See all exercises</button> <button class="link" data-action="discard">Discard this session</button></p>
  </main>`;
}

function listItem(it: DraftItem, b: number, i: number): string {
  const head = `<div class="ih"><strong><a href="#/exercise/${it.exercise_id}">${esc(it.name)}</a></strong><span class="dose">${esc(it.dose ?? it.planned)}</span></div>`;
  if (it.kind === 'cardio') return `<div class="logitem ${itemDone(it) ? 'done' : ''}">${head}${cardioRow(it, b, i)}</div>`;
  return `<div class="logitem ${itemDone(it) ? 'done' : ''}">${head}
    ${it.to_failure_last_set ? '<p class="note">Last set: go until you cannot do another good rep.</p>' : ''}
    ${it.sets.map((_, s) => setRow(it, b, i, s, false)).join('')}</div>`;
}

function finishCard(d: Draft): string {
  return d.finishing ? `
    <section class="card">
      <h2>How hard was the session overall?</h2>
      <div class="scale wrap">${Array.from({ length: 10 }, (_, n) => `<button class="num ${d.effort === n + 1 ? 'on' : ''}" data-action="effort" data-val="${n + 1}">${n + 1}</button>`).join('')}</div>
      <p class="dim small">1 is a stroll. 10 is the hardest you can imagine.</p>
      <button class="primary" data-action="finish-save" ${d.effort ? '' : 'disabled'}>Save session</button>
      <button data-action="finish-back">Back to exercises</button>
    </section>` : '';
}

function list(d: Draft): string {
  const { done, total } = doneCounts(d);
  const spread = d.format === 'spread';
  const blocks = d.blocks.map((blk, b) => `
    <section class="card">
      <div class="bh"><h3>${esc(blk.title)}</h3>${spread ? `<button data-action="bout-done" data-b="${b}">Mark bout done</button>` : ''}</div>
      ${blk.items.map((it, i) => listItem(it, b, i)).join('')}</section>`).join('');
  return `${NAV}<main>
    <h1>${spread ? 'Spread day' : 'Session'}: all exercises</h1>
    <p class="dim">${done} of ${total} sets done. Saved as you go, so you can close the app and come back.</p>
    <p><button data-action="view" data-val="guided">One exercise at a time</button></p>
    ${blocks}
    ${d.finishing ? finishCard(d) : '<button class="primary wide" data-action="finish-open">Finish session</button>'}
    <p><button class="link" data-action="discard">Discard this session</button></p>
  </main>`;
}

export function sessionView(d: Draft | null): string {
  if (!d) return `${NAV}<main><h1>No session running</h1><p><a href="#/">Back to today</a></p></main>`;
  if (d.finishing && !d.list) return `${NAV}<main><h1>Nice work</h1><p class="dim">${doneCounts(d).done} of ${doneCounts(d).total} sets done.</p>${finishCard(d)}</main>`;
  return d.list ? list(d) : guided(d);
}
