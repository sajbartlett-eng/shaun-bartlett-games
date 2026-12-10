import './styles.css';
import { library, validateLibrary } from './data/library';
import { openDb, requestPersistentStorage, getMeta } from './storage/db';
import { SCHEMA_VERSION } from './storage/schema';

// Milestone 1 placeholder. The real screens arrive in milestone 3.
async function start() {
  const root = document.getElementById('app')!;
  const problems = validateLibrary(library);
  const counts = { none: 0, dumbbell: 0, gym: 0 };
  for (const e of library.exercises) for (const c of e.contexts) counts[c]++;

  let storage = 'not ready';
  try {
    const db = await openDb();
    const persistent = await requestPersistentStorage();
    const saved = await getMeta(db, 'last_saved');
    storage = `ready${persistent ? ', persistent' : ''}, last saved: ${saved ?? 'nothing yet'}`;
  } catch (err) {
    storage = `problem: ${(err as Error).message}`;
  }

  root.innerHTML = `
    <main>
      <h1>Daily Exercise</h1>
      <p class="dim">Setup stage. The screens come next.</p>
      <div class="card">
        <strong>${library.exercises.length} exercises loaded</strong><br />
        Bodyweight or office: ${counts.none}, dumbbells: ${counts.dumbbell}, gym: ${counts.gym}
      </div>
      <div class="card">Saved data: ${storage}</div>
      <div class="card">${problems.length ? problems.join('<br />') : 'Exercise library checks passed.'}</div>
      <details><summary>Details</summary><p class="dim">Storage version ${SCHEMA_VERSION}.</p></details>
    </main>`;
}
start();
