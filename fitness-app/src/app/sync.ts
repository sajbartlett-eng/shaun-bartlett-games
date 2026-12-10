import { mergeData, addsNothing } from '../engine';
import { getMeta, putMeta } from '../storage/db';
import { exportAll, importMerge, parseText } from './backup';
import type { App } from './state';

// Optional sync through a separate PRIVATE data repo. The token stays on this device in `meta`,
// is never exported, never merged, and never leaves this device except to api.github.com.

const FILE = 'daily-exercise-data.json';
const API = 'https://api.github.com';

export interface Connection { repo: string; token: string }

export async function getConnection(app: App): Promise<Connection | null> {
  const repo = await getMeta(app.db, 'sync_repo'), token = await getMeta(app.db, 'sync_token');
  return repo && token ? { repo, token } : null;
}

export async function saveConnection(app: App, repo: string, token: string): Promise<void> {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo.trim())) throw new Error('The repo should look like yourname/your-data-repo.');
  if (token.trim().length < 20) throw new Error('That token looks too short. Paste the whole fine-grained token.');
  await putMeta(app.db, 'sync_repo', repo.trim());
  await putMeta(app.db, 'sync_token', token.trim());
}

export async function disconnect(app: App): Promise<void> {
  await putMeta(app.db, 'sync_repo', '');
  await putMeta(app.db, 'sync_token', '');
}

export const lastSynced = (app: App) => getMeta(app.db, 'last_synced');

// UTF-8 safe base64
const enc = (s: string) => { const b = new TextEncoder().encode(s); let t = ''; for (const x of b) t += String.fromCharCode(x); return btoa(t); };
const dec = (s: string) => { const t = atob(s.replace(/\s/g, '')); return new TextDecoder().decode(Uint8Array.from(t, (c) => c.charCodeAt(0))); };
export const _b64 = { enc, dec };

type Fetch = typeof fetch;

function plainError(status: number): string {
  if (status === 401) return 'GitHub did not accept the token. It may have expired. Make a new one and reconnect.';
  if (status === 403) return 'GitHub refused. The token needs read and write access to contents on that one repo.';
  if (status === 404) return 'GitHub could not find that repo, or the token cannot see it. Check the name and the token access.';
  return `GitHub answered with an error (${status}).`;
}

async function pull(c: Connection, f: Fetch): Promise<{ text: string; sha: string } | null> {
  const r = await f(`${API}/repos/${c.repo}/contents/${FILE}`, { headers: { Authorization: `Bearer ${c.token}`, Accept: 'application/vnd.github+json' }, cache: 'no-store' });
  if (r.status === 404) {
    // 404 also means a wrong repo name. Tell the two apart by asking for the repo itself.
    const repo = await f(`${API}/repos/${c.repo}`, { headers: { Authorization: `Bearer ${c.token}`, Accept: 'application/vnd.github+json' } });
    if (!repo.ok) throw new Error(plainError(repo.status));
    return null; // repo is fine, file just does not exist yet
  }
  if (!r.ok) throw new Error(plainError(r.status));
  const j = (await r.json()) as { content: string; sha: string };
  return { text: dec(j.content), sha: j.sha };
}

async function push(c: Connection, text: string, sha: string | null, f: Fetch): Promise<number> {
  const r = await f(`${API}/repos/${c.repo}/contents/${FILE}`, {
    method: 'PUT', headers: { Authorization: `Bearer ${c.token}`, Accept: 'application/vnd.github+json' },
    body: JSON.stringify({ message: 'Sync', content: enc(text), ...(sha ? { sha } : {}) }),
  });
  return r.status;
}

export interface SyncResult { ok: boolean; message: string }

/** Pull, merge both ways, save locally, push if the remote is missing anything. Local data is never at risk. */
export async function syncNow(app: App, f: Fetch = fetch.bind(globalThis)): Promise<SyncResult> {
  const c = await getConnection(app);
  if (!c) return { ok: false, message: 'Sync is not connected.' };
  try {
    for (let attempt = 0; attempt < 2; attempt++) {
      const remote = await pull(c, f);
      let fresh = 0;
      if (remote) fresh = (await importMerge(app, parseText(remote.text))).logs;
      const merged = mergeData(exportAll(app), remote ? parseText(remote.text) : { schema_version: 0, exported_at: '', logs: [], memory: [] });
      const needsPush = !remote || !addsNothing(parseText(remote.text), exportAll(app));
      if (needsPush) {
        const status = await push(c, JSON.stringify(merged), remote?.sha ?? null, f);
        if (status === 409 || status === 422) continue; // someone else wrote in between: pull again
        if (status >= 300) throw new Error(plainError(status));
      }
      await putMeta(app.db, 'last_synced', new Date().toISOString());
      return { ok: true, message: fresh ? `Synced. ${fresh} new entries came from the other device.` : 'Synced. Both devices match.' };
    }
    return { ok: false, message: 'The other device saved at the same moment. Your data here is safe. Try sync again.' };
  } catch (e) {
    const msg = (e as Error).message;
    return { ok: false, message: msg.startsWith('GitHub') || msg.startsWith('This does not') ? `${msg} Nothing was lost on this device.` : 'Could not reach GitHub. You may be offline. Nothing was lost on this device.' };
  }
}
