import './styles.css';
import { library, validateLibrary } from './data/library';
import { addLog, loadApp, loadPrefs, remember, savePrefs, uid, type App, type TodayPrefs } from './app/state';
import { cleanClipUrl } from './app/media';
import { clipsView, exerciseView, todayView, type UiState } from './ui/views';
import type { AnkleStatus, EquipmentInventory, ReadinessLog } from './types';

const root = document.getElementById('app')!;
let app: App;
let prefs: TodayPrefs;
const ui: UiState = { readinessDraft: {}, anklePain: null, editingReadiness: false, notice: null };
let frameTimer: number | undefined;
let ankleSide: 'left' | 'right' | null = null;

function render() {
  window.clearInterval(frameTimer);
  const hash = location.hash.replace(/^#/, '') || '/';
  if (hash.startsWith('/exercise/')) root.innerHTML = exerciseView(app, hash.slice('/exercise/'.length));
  else if (hash === '/clips') root.innerHTML = clipsView(app, prefs);
  else root.innerHTML = todayView(app, prefs, ui);
  ui.notice = null;
  // Animate the two demo frames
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

const val = (id: string) => (document.getElementById(id) as HTMLInputElement | null);

root.addEventListener('click', async (ev) => {
  const el = (ev.target as HTMLElement).closest<HTMLElement>('[data-action]');
  if (!el) return;
  const v = el.dataset.val ?? '';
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
      const inv: EquipmentInventory = { confirmed: true, dumbbells_kg: [...new Set(weights)].sort((a, b) => a - b),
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
  }
});

root.addEventListener('change', (ev) => {
  const el = ev.target as HTMLInputElement;
  if (el.dataset.change === 'minutes') {
    const n = Math.round(Number(el.value));
    if (n >= 5 && n <= 180) void setPrefs({ minutes: n });
  }
});

window.addEventListener('hashchange', render);

async function start() {
  const problems = validateLibrary(library);
  try {
    app = await loadApp();
    prefs = await loadPrefs(app);
    if (problems.length) ui.notice = problems.join(' ');
    render();
  } catch (err) {
    root.innerHTML = `<main><h1>Daily Exercise</h1><div class="card">Saving is not available here: ${(err as Error).message}</div></main>`;
  }
}
void start();
