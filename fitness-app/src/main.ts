import './styles.css';
import { library, validateLibrary } from './data/library';
import { addLog, loadApp, loadPrefs, remember, savePrefs, uid, type App, type TodayPrefs } from './app/state';
import { cleanClipUrl } from './app/media';
import { planForToday } from './app/plan';
import { draftFromPlan, loadDraft, saveDraft, sessionFromDraft, type Draft } from './app/session';
import { pendingSoreness, skipSoreness, type SorenessAsk } from './app/soreness';
import { checkStepBack, learnFromSession } from './engine';
import { clipsView, exerciseView, todayView, type UiState } from './ui/views';
import { sessionView } from './ui/session';
import { progressView } from './ui/progress';
import { checkView } from './ui/check';
import { ankleView, returnView, type AnkleUi } from './ui/ankle';
import type { AnkleGateEntry, AnkleStatus, BenchmarkResult, EquipmentInventory, MemoryKey, MemoryValueMap, ReadinessLog, SorenessLog } from './types';
import { testById } from './engine';

const root = document.getElementById('app')!;
let app: App;
let prefs: TodayPrefs;
let draft: Draft | null = null;
let sore: SorenessAsk | null = null;
const ui: UiState = { readinessDraft: {}, anklePain: null, editingReadiness: false, notice: null, sorenessDraft: {} };
let frameTimer: number | undefined;
let ankleSide: 'left' | 'right' | null = null;
const au: AnkleUi = { scales: {}, swelling: null, yn: {}, notice: null };

function render() {
  window.clearInterval(frameTimer);
  const hash = location.hash.replace(/^#/, '') || '/';
  if (hash.startsWith('/exercise/')) root.innerHTML = exerciseView(app, hash.slice('/exercise/'.length));
  else if (hash === '/clips') root.innerHTML = clipsView(app, prefs);
  else if (hash === '/session') root.innerHTML = sessionView(draft);
  else if (hash === '/progress') root.innerHTML = progressView(app);
  else if (hash === '/ankle') root.innerHTML = ankleView(app, au);
  else if (hash === '/return') root.innerHTML = returnView(app);
  else if (hash.startsWith('/check')) root.innerHTML = checkView(app, hash.endsWith('full') ? 'full' : 'quick');
  else root.innerHTML = todayView(app, prefs, ui, { draft, sore });
  ui.notice = null; au.notice = null;
  const demo = root.querySelector<HTMLElement>('.demo');
  if (demo?.dataset.frames) {
    const frames = JSON.parse(demo.dataset.frames) as string[];
    const img = demo.querySelector('img')!;
    img.addEventListener('error', () => { demo.innerHTML = '<p class="dim">The picture could not load. Check your connection.</p>'; });
    if (frames.length > 1) { let i = 0; frameTimer = window.setInterval(() => { i = (i + 1) % frames.length; img.src = frames[i]!; }, 900); }
  }
}

async function setPrefs(p: Partial<TodayPrefs>) {
  prefs = { ...prefs, ...p };
  await savePrefs(app, prefs);
  render();
}

const val = (id: string) => document.getElementById(id) as HTMLInputElement | null;
const go = (hash: string) => { if (location.hash === hash) render(); else location.hash = hash; };
const persistDraft = () => saveDraft(app, draft);

async function refreshSore() { sore = await pendingSoreness(app); }

async function saveMemory(updates: { key: MemoryKey; value: unknown }[]) {
  for (const u of updates) await remember(app, u.key, u.value as MemoryValueMap[MemoryKey]);
}

root.addEventListener('click', async (ev) => {
  const el = (ev.target as HTMLElement).closest<HTMLElement>('[data-action]');
  if (!el) return;
  const v = el.dataset.val ?? '';
  const b = Number(el.dataset.b), i = Number(el.dataset.i), s = Number(el.dataset.s);
  switch (el.dataset.action) {
    case 'context': return setPrefs({ context: v as TodayPrefs['context'] });
    case 'minutes': return setPrefs({ minutes: Number(v) });
    case 'format': return setPrefs({ format: v as TodayPrefs['format'] });
    case 'heat': return setPrefs({ heat: v as TodayPrefs['heat'] });
    case 'rd': ui.readinessDraft[el.dataset.key as 'sleep'] = Number(v); return render();
    case 'ankle-pain': ui.anklePain = Number(v); return render();
    case 'readiness-redo': ui.editingReadiness = true; ui.readinessDraft = {}; return render();
    case 'readiness-save': {
      const d = ui.readinessDraft;
      const rec: ReadinessLog = { id: uid(), created_at: new Date().toISOString(), kind: 'readiness',
        sleep: d.sleep!, soreness: d.soreness!, stress: d.stress!, energy: d.energy!, ankle_pain: ui.anklePain };
      await addLog(app, rec);
      ui.editingReadiness = false; ui.readinessDraft = {}; ui.anklePain = null;
      return render();
    }
    case 'side': ankleSide = v as 'left' | 'right'; el.parentElement?.querySelectorAll('.chip').forEach((c) => c.classList.toggle('on', c === el)); return;
    case 'ankle':
      await remember(app, 'ankle_status', v as AnkleStatus);
      if (ankleSide) await remember(app, 'settings', { ...app.learned.settings, injured_side: ankleSide });
      return render();
    case 'equipment-save': {
      const weights = (val('db-weights')?.value ?? '').split(/[,\s]+/).map(Number).filter((n) => n > 0);
      const inv: EquipmentInventory = { confirmed: true, dumbbells_kg: [...new Set(weights)].sort((a, c) => a - c),
        has_step: !!val('eq-step')?.checked, has_bench: !!val('eq-bench')?.checked, has_band: !!val('eq-band')?.checked, has_doorway_bar: !!val('eq-door')?.checked };
      await remember(app, 'equipment', inv);
      return render();
    }
    case 'equipment-none':
      await remember(app, 'equipment', { ...app.learned.equipment, confirmed: true, dumbbells_kg: [] });
      return render();
    case 'clip-save': {
      const url = cleanClipUrl(val(`clip-${v}`)?.value ?? '');
      if (!url) { ui.notice = 'That does not look like a web link. Paste the full link starting with https.'; return render(); }
      await remember(app, `video_clip:${v}`, url);
      ui.notice = 'Clip saved.';
      return render();
    }

    // ---- session logging
    case 'start-session': {
      draft = draftFromPlan(planForToday(app, prefs).plan, prefs);
      await persistDraft();
      return go('#/session');
    }
    case 'set-toggle': {
      const set = draft!.blocks[b]!.items[i]!.sets[s]!;
      set.done = !set.done;
      await persistDraft();
      return render();
    }
    case 'bout-done': {
      const blk = draft!.blocks[b]!;
      const all = blk.items.every((it) => it.sets.every((x) => x.done));
      for (const it of blk.items) for (const x of it.sets) x.done = !all;
      await persistDraft();
      return render();
    }
    case 'finish-open': draft!.finishing = true; await persistDraft(); return render();
    case 'effort': draft!.effort = Number(v); await persistDraft(); return render();
    case 'discard':
      if (confirm('Discard this session? Nothing will be saved.')) { draft = null; await persistDraft(); return go('#/'); }
      return;
    case 'finish-save': {
      const session = sessionFromDraft(draft!);
      const updates = learnFromSession(app.logs, session, library, app.learned);
      await addLog(app, session);
      await saveMemory(updates);
      draft = null; await persistDraft();
      ui.notice = 'Session saved. Tomorrow the app will ask how your muscles feel, so it can learn how fast you recover.';
      return go('#/');
    }

    // ---- soreness
    case 'sore': ui.sorenessDraft[el.dataset.key!] = Number(v); return render();
    case 'sore-save': {
      for (const [muscle, rating] of Object.entries(ui.sorenessDraft)) {
        const rec: SorenessLog = { id: uid(), created_at: new Date().toISOString(), kind: 'soreness', session_id: sore!.session.id, muscle: muscle as SorenessLog['muscle'], rating };
        await addLog(app, rec);
      }
      ui.sorenessDraft = {}; await refreshSore(); ui.notice = 'Thanks. That feeds your recovery times.';
      return render();
    }
    case 'sore-skip': await skipSoreness(app, sore!.session.id); ui.sorenessDraft = {}; await refreshSore(); return render();

    // ---- ankle module
    case 'ag-scale': au.scales[el.dataset.key!] = Number(v); return render();
    case 'ag-swell': au.swelling = v as 'better' | 'same' | 'worse'; return render();
    case 'ag-yn': au.yn[el.dataset.key!] = v === 'yes'; return render();
    case 'ankle-side': await remember(app, 'settings', { ...app.learned.settings, injured_side: v as 'left' | 'right' }); return render();
    case 'ankle-set': await remember(app, 'ankle_status', v as AnkleStatus); au.notice = 'Stage updated.'; return render();
    case 'ankle-up': await remember(app, 'ankle_status', v as AnkleStatus); au.notice = 'Moved up. New exercises can now appear in your plan.'; return render();
    case 'paass-clear': {
      const ticks = [...root.querySelectorAll<HTMLInputElement>('input.paass')];
      if (!ticks.length || !ticks.every((t) => t.checked)) { au.notice = 'Tick all five first. A full return needs every one.'; return render(); }
      await remember(app, 'ankle_status', 'cleared'); au.notice = 'Ankle marked fully cleared. Keep the short ankle block going 2 to 3 times a week.'; return render();
    }
    case 'ankle-save': {
      const pair = (k: string) => {
        const o: Partial<Record<'left' | 'right', number>> = {};
        for (const sd of ['left', 'right'] as const) { const x = val(`ag-${k}-${sd}`)?.value; if (x !== undefined && x !== '') o[sd] = Number(x); }
        return o;
      };
      const now = new Date();
      const rec: AnkleGateEntry = { id: uid(), created_at: now.toISOString(), kind: 'ankle_gate',
        pain_during: au.scales['pain_during'] ?? null, pain_next_morning: au.scales['pain_next_morning'] ?? null, swelling: au.swelling,
        knee_to_wall_cm: pair('ktw'), sl_calf_raises: pair('calf'), eyes_closed_balance_s: pair('bal'), hop_distance_cm: pair('hop'), side_hop_count: pair('side'),
        hop_confident: au.yn['hop_confident'] ?? null, full_practice_ok: au.yn['full_practice_ok'] ?? null };
      await addLog(app, rec);
      const dec = checkStepBack(rec, now);
      if (dec.stepBack && dec.until) {
        await remember(app, 'ankle_step_back_until', dec.until.toISOString());
        au.notice = `${dec.reason}. Your plan steps back one stage for 48 hours. That protects the ankle. It is not a setback.`;
      } else au.notice = 'Check-in saved.';
      au.scales = {}; au.swelling = null; au.yn = {};
      return render();
    }
    case 'rtb-start': await remember(app, 'rtb_program', { start: new Date().toISOString(), active: true }); return render();
    case 'rtb-stop':
      if (confirm('Stop the return-to-basketball plan?')) { await remember(app, 'rtb_program', { start: app.learned.rtb?.start ?? new Date().toISOString(), active: false }); return render(); }
      return;

    // ---- benchmark checks
    case 'check-save': {
      const results: BenchmarkResult[] = [];
      const stamp = new Date().toISOString();
      root.querySelectorAll<HTMLInputElement>('input[data-test]').forEach((inp) => {
        if (inp.value === '') return;
        const def = testById(inp.dataset.test!)!;
        const load = def.withLoad ? Number(root.querySelector<HTMLInputElement>(`input[data-load-for="${def.id}"]`)?.value) || null : null;
        results.push({ id: uid(), created_at: stamp, kind: 'benchmark', area: def.area, test: def.id, side: (inp.dataset.side || null) as BenchmarkResult['side'],
          value: Number(inp.value), unit: def.unit, load_kg: load, heat: prefs.heat, check: v as 'quick' | 'full' });
      });
      if (!results.length) { ui.notice = 'Nothing entered yet.'; return render(); }
      for (const r of results) await addLog(app, r);
      ui.notice = `${results.length} result${results.length === 1 ? '' : 's'} saved.`;
      return go('#/progress');
    }
  }
});

root.addEventListener('change', async (ev) => {
  const el = ev.target as HTMLInputElement;
  if (el.dataset.change === 'minutes') {
    const n = Math.round(Number(el.value));
    if (n >= 5 && n <= 180) void setPrefs({ minutes: n });
  } else if (el.dataset.change === 'field' && draft) {
    const it = draft.blocks[Number(el.dataset.b)]!.items[Number(el.dataset.i)]!;
    const n = el.value === '' ? null : Number(el.value);
    const f = el.dataset.f;
    if (f === 'minutes') it.minutes = n;
    else if (f === 'effort') it.effort = n;
    else { const set = it.sets[Number(el.dataset.s)]!; if (f === 'reps') set.reps = n; else if (f === 'load') set.load = n; else if (f === 'rir') set.rir = n; }
    await persistDraft();
  }
});

window.addEventListener('hashchange', async () => { await refreshSore(); render(); });

async function start() {
  const problems = validateLibrary(library);
  try {
    app = await loadApp();
    prefs = await loadPrefs(app);
    draft = await loadDraft(app);
    await refreshSore();
    if (problems.length) ui.notice = problems.join(' ');
    render();
  } catch (err) {
    root.innerHTML = `<main><h1>Daily Exercise</h1><div class="card">Saving is not available here: ${(err as Error).message}</div></main>`;
  }
}
void start();
