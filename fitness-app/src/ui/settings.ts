import type { App } from '../app/state';
import type { Snapshot } from '../storage/db';
import type { DayKind } from '../types';
import { tabs } from './progress';
import { esc } from './words';

export interface SettingsData {
  lastSaved: string | null;
  lastSynced: string | null;
  syncRepo: string | null;
  snapshots: Snapshot[];
}
export interface SettingsUi { notice: string | null; syncMsg: string | null; busy: boolean }

export const HEAT_SEARCH_URL = 'https://www.google.com/search?q=Sports+Medicine+Australia+Sports+Heat+Tool';
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const when = (iso: string | null) => {
  if (!iso) return 'never';
  const d = new Date(iso);
  return d.toLocaleString('en-AU', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
};

export const statusLine = (d: SettingsData, persistent: boolean) =>
  `Saved on this device: ${when(d.lastSaved)}${persistent ? '' : ' (browser may clear it, see Settings)'}. ${d.syncRepo ? `Synced: ${when(d.lastSynced)}.` : 'Sync is off.'}`;

const toggle = (action: string, on: boolean, label: string, hint = '') => `
  <div class="q"><button class="chip ${on ? 'on' : ''}" data-action="${action}">${on ? 'On' : 'Off'}</button> <strong>${label}</strong>
    ${hint ? `<div class="dim small">${hint}</div>` : ''}</div>`;

export function settingsView(app: App, su: SettingsUi, d: SettingsData): string {
  const L = app.learned, s = L.settings, eq = L.equipment;
  const today = new Date().toISOString().slice(0, 10);
  const upcoming = [...L.schedule].sort((a, b) => a.date.localeCompare(b.date));
  const dayChip = (wd: number, k: DayKind) => `<button class="chip ${s.day_defaults[wd] === k ? 'on' : ''}" data-action="day-default" data-i="${wd}" data-val="${k}">${k[0]!.toUpperCase() + k.slice(1)}</button>`;
  return `${tabs('settings')}<main>
    <h1>Settings</h1>
    ${su.notice ? `<div class="card notice">${esc(su.notice)}</div>` : ''}

    <section class="card"><h2>Your data</h2>
      <p>Everything saves the moment you do something. There is no save button.</p>
      <p class="small">Last saved on this device: <strong>${when(d.lastSaved)}</strong><br>
        ${d.syncRepo ? `Last synced: <strong>${when(d.lastSynced)}</strong>` : 'Sync: off'}<br>
        Protected from the browser clearing it: <strong>${app.persistent ? 'yes' : 'not yet'}</strong></p>
      ${app.persistent ? '' : '<p class="dim small">Your browser has not agreed to keep this data permanently. Installing the app to your home screen usually fixes it. Export a backup now and then.</p>'}
      <div class="row"><button class="chip" data-action="export">Export all data</button>
        <label class="chip">Import a file <input type="file" accept="application/json,.json" data-change="import" hidden /></label></div>
      <p class="dim small">Export makes one file with your logs and what the app has learned. Importing never deletes anything. It adds what is new and keeps the newer learned value. Use these two to move data between phone and laptop. The sync token is never included.</p>
    </section>

    <section class="card"><h2>Sync between phone and laptop (optional)</h2>
      ${d.syncRepo ? `
        <p>Connected to <strong>${esc(d.syncRepo)}</strong>.</p>
        <div class="row"><button class="primary" data-action="sync-now" ${su.busy ? 'disabled' : ''}>${su.busy ? 'Syncing' : 'Sync now'}</button><button class="chip" data-action="sync-off">Disconnect</button></div>`
      : `
        <p class="small">Use a separate private GitHub repo just for your data, never this app's repo. Make a fine-grained token limited to that one repo, with Contents set to read and write. The token stays on this device only.</p>
        <label class="f">Repo (yourname/repo)<input type="text" id="sync-repo" autocomplete="off" style="width:100%" /></label>
        <label class="f">Token<input type="password" id="sync-token" autocomplete="off" style="width:100%" /></label>
        <p><button class="primary" data-action="sync-connect">Connect and sync</button></p>`}
      ${su.syncMsg ? `<p>${esc(su.syncMsg)}</p>` : ''}
      <p class="dim small">If sync fails, nothing is lost here. The app works fully without it.</p>
    </section>

    <section class="card"><h2>Basketball</h2>
      ${toggle('bb-toggle', s.basketball_switch, 'Basketball switch', 'Off while you are on a break. When on, add game and practice days below and the plan protects your legs around them.')}
      ${s.basketball_switch ? `
        <div class="q"><div class="qh">Add a game or practice</div>
          <div class="row"><input type="date" id="bb-date" value="${today}" />
            <select id="bb-type"><option value="game">Game</option><option value="practice">Practice</option><option value="shooting">Shooting</option></select>
            <button class="chip" data-action="bb-add">Add</button></div></div>
        ${upcoming.length ? upcoming.map((g, i) => `
          <div class="arow"><div class="ah"><strong>${esc(g.date)}</strong> <span class="dim small">${g.type}</span>
            <span><button class="chip" data-action="bb-played" data-i="${i}">I played</button> <button class="chip" data-action="bb-remove" data-i="${i}">Remove</button></span></div></div>`).join('')
          : '<p class="dim small">Nothing scheduled.</p>'}
        <p class="dim small">"I played" logs it as a 60 minute session.</p>` : ''}
      <p class="small"><a href="#/return">Return-to-basketball plan</a></p>
    </section>

    <section class="card"><h2>Heat</h2>
      <p class="small">You pick the heat level each day on the Today screen. Heat level is entered by hand.</p>
      <label class="f">Sports Heat Tool link (paste from Sports Medicine Australia)<input type="url" id="heat-url" value="${esc(s.heat_tool_url ?? '')}" placeholder="https://" style="width:100%" /></label>
      <p><button class="chip" data-action="heat-url-save">Save link</button> <a href="${esc(s.heat_tool_url || HEAT_SEARCH_URL)}" target="_blank" rel="noopener">${s.heat_tool_url ? 'Open the Sports Heat Tool' : 'Find the Sports Heat Tool'}</a></p>
    </section>

    <section class="card"><h2>Days and clothes</h2>
      <p class="small">What each weekday defaults to on the Today screen. You can still change it daily.</p>
      ${DAYS.map((n, i) => `<div class="q"><div class="qh">${n}</div><div class="row">${(['home', 'office', 'gym'] as DayKind[]).map((k) => dayChip(i + 1, k)).join('')}</div></div>`).join('')}
      ${toggle('clothes-toggle', s.can_change_clothes, 'I can change clothes at the office', 'Lets office plans go harder than an effort of 6.')}
    </section>

    <section class="card"><h2>Equipment</h2>
      <label class="f">Dumbbell weights in kg, one of each<input type="text" id="db-weights" inputmode="decimal" value="${eq.confirmed ? eq.dumbbells_kg.join(', ') : ''}" placeholder="e.g. 8, 12, 16, 20" style="width:100%" /></label>
      <label class="check"><input type="checkbox" id="eq-step" ${eq.has_step ? 'checked' : ''} /> Step or box</label>
      <label class="check"><input type="checkbox" id="eq-bench" ${eq.has_bench ? 'checked' : ''} /> Bench</label>
      <label class="check"><input type="checkbox" id="eq-band" ${eq.has_band ? 'checked' : ''} /> Resistance band</label>
      <label class="check"><input type="checkbox" id="eq-door" ${eq.has_doorway_bar ? 'checked' : ''} /> Doorway pull-up bar</label>
      <p><button class="chip" data-action="equipment-save">Save equipment</button></p>
      <p class="dim small">${eq.confirmed ? '' : 'Not confirmed yet, so home plans use bodyweight moves only. '}Heavier next weights come from this list.</p>
    </section>

    <section class="card"><h2>Devices</h2>
      ${toggle('hr-toggle', s.heart_rate_device, 'I have a heart rate device', 'Turns on heart rate fields. They stay hidden until you do.')}
    </section>

    <section class="card"><h2>Local backups</h2>
      <p class="small">A copy is kept automatically once a day, the last 7 days. If something goes wrong, restore one.</p>
      ${d.snapshots.length ? d.snapshots.map((sn) => `<div class="arow"><div class="ah"><span>${esc(sn.day)}</span><button class="chip" data-action="snap-restore" data-val="${esc(sn.day)}">Restore</button></div></div>`).join('') : '<p class="dim small">No backup yet. The first one is taken the next time you open the app with data saved.</p>'}
    </section>

    <section class="card"><h2>Start over</h2>
      <p class="dim small">Deletes every log and everything learned on this device. Export first if you might want it. Your sync connection is removed too.</p>
      <p><button class="chip" data-action="reset">Reset everything</button></p>
    </section>
  </main>`;
}
