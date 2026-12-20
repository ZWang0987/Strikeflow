'use strict';
// ── MASTER ROSTER   /   JSON import and export ──
// The linked file and browser roster are independent copies. Keep validation aligned with
// upgradeProfile and validProfile in stats.js.
// Portable master uses the same profile format as Export. Never write arbitrary
// JSON, erase players on local deletion, or replace a differently named player.
function masterData(text) {
  const data = JSON.parse(text);
  if (
    data?.version !== 2 ||
    !Array.isArray(data.players) ||
    data.players.length > 99 ||
    (data.kind && data.kind !== 'strikeflow-master') ||
    (!data.players.length && data.kind !== 'strikeflow-master') ||
    !Object.hasOwn(data, 'active') ||
    !data.sheets ||
    typeof data.sheets !== 'object'
  )
    throw Error('format');
  const seen = new Set();
  for (const p of data.players) {
    // Migrate missing Speed with ball and Pass accuracy ratings, and
    // retain unrelated metadata in the user's JSON, including on merge.
    if (p?.ratings && typeof p.ratings === 'object' && !Object.hasOwn(p.ratings,'carry'))
      p.ratings.carry = p.ratings.speed;
    if (p?.ratings && typeof p.ratings === 'object' && !Object.hasOwn(p.ratings,'passAccuracy'))
      p.ratings.passAccuracy = p.ratings.passing;
    if (!validProfile(p) || seen.has(p.num)) throw Error('format');
    seen.add(p.num);
  }
  return data;
}
// ── Merge policies ──
// Check duplicates by shirt number before adding or replacing a player. Preserve unrelated
// profiles.
function mergeMaster(data, local, update = false) {
  const players = data.players.slice(),
    conflicts = [];
  let added = 0,
    updated = 0;
  for (const p of local) {
    if (!validProfile(p)) throw Error('format');
    const i = players.findIndex((q) => q.num === p.num);
    if (i < 0) {
      players.push(upgradeProfile(p));
      added++;
      continue;
    }
    const old = players[i];
    if (JSON.stringify(upgradeProfile(old)) === JSON.stringify(upgradeProfile(p))) continue;
    if (!update || old.name !== p.name) {
      conflicts.push(p.num);
      continue;
    }
    players[i] = { ...old, ...upgradeProfile(p) };
    updated++;
  }
  return { data: { ...data, kind: 'strikeflow-master', players }, added, updated, conflicts };
}
// ── Safe file updates ──
// The original contents are checked before writing. Keep this check when editing the file
// format.
async function writeMaster(handle, before, text) {
  // Use an exclusive writer where supported. Verify the file again inside
  // the lock. close() commits a temporary file only after a successful write.
  const writer = await handle.createWritable({ mode: 'exclusive' });
  try {
    const original = await handle.getFile();
    if (original.size > 500000 || (await original.text()) !== before) throw Error('changed');
    await writer.write(text);
    await writer.close();
  } catch (error) {
    try {
      await writer.abort();
    } catch {}
    throw error;
  }
}
// ── File dialog ──
// Edit button text in index.html. Keep downloads available for browsers without direct file
// access.
function masterPanel(getLocal, restore, notify) {
  const dlg = $('#masterDialog'),
    status = $('#masterStatus'),
    select = $('#masterPlayer');
  let handle = null,
    data = null,
    source = '',
    busy = false;
  const pickerOptions = {
    types: [{ description: 'Strikeflow roster', accept: { 'application/json': ['.json'] } }],
    excludeAcceptAllOption: true,
  };
  function refresh() {
    $('#masterState').textContent = data
      ? (handle ? handle.name : 'Download mode') + ' · ' + data.players.length + ' players'
      : 'No file linked';
    $('#masterOpen').textContent = handle ? 'Master linked' : 'Master JSON';
    $('#masterOpen').classList.toggle('linked', !!handle);
    for (const b of dlg.querySelectorAll('button:not([data-dismiss]),select,input')) b.disabled = busy;
    $('#autoMaster').disabled = busy || !handle;
    $('#masterRestore').disabled = busy || !data?.players.length;
    $('#masterUnlink').disabled = busy || !data;
    $('#masterAdd').disabled = $('#masterAll').disabled = busy || !data || !select.options.length;
    $('#saveProfile').disabled = busy;
  }
  function report(msg, error = false) {
    status.textContent = msg;
    status.classList.toggle('problem', error);
    if (!dlg.open) notify(msg, error);
  }
  function choices() {
    const { profiles, index } = getLocal();
    select.replaceChildren();
    for (const p of profiles) select.add(new Option('#' + p.num + '  ' + p.name, String(p.num)));
    select.selectedIndex = Math.max(0, index);
    refresh();
  }
  function download(text) {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Master-Roster.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  async function run(task) {
    if (busy) return;
    busy = true;
    refresh();
    try {
      await task();
    } catch (err) {
      if (err.name === 'AbortError') return;
      const msg =
        err.message === 'changed'
          ? 'File changed elsewhere. Reopen it before merging.'
          : err.message === 'format' || err.name === 'SyntaxError'
            ? 'Choose the supplied Master-Roster.json or a valid v2 roster export.'
            : 'File access unavailable. Reopen the file with write permission or use Download mode.';
      report(msg + ' Local roster unchanged by this file operation.', true);
    } finally {
      busy = false;
      refresh();
    }
  }
  // ── Linking and merging ──
  // Check both opening an existing roster and saving a new one. Confirm the latest file contents
  // before overwriting.
  async function link(file, h) {
    if (file.size > 500000) throw Error('format');
    const raw = await file.text(),
      parsed = masterData(raw);
    data = parsed;
    source = raw;
    handle = h;
    $('#autoMaster').checked = !!h;
    report(
      h
        ? 'Linked for this session. Merge existing players below. New saves will also update this file.'
        : 'Download mode. Each merge downloads an updated copy. Keep the newest copy.'
    );
  }
  $('#masterOpen').onclick = () => {
    choices();
    dlg.showModal();
  };
  $('#masterDone').onclick = () => dlg.close();
  $('#masterUnlink').onclick = () => {
    handle = data = null;
    source = '';
    $('#autoMaster').checked = false;
    report('Disconnected. Both rosters are unchanged.');
    refresh();
  };
  $('#masterLink').onclick = () =>
    run(async () => {
      const [h] = await window.showOpenFilePicker(pickerOptions);
      if ((await h.requestPermission({ mode: 'readwrite' })) !== 'granted') throw Error('permission');
      await link(await h.getFile(), h);
    });
  $('#masterLink').hidden = !window.showOpenFilePicker;
  $('#masterCopy').onclick = () => $('#masterInput').click();
  $('#masterInput').onchange = (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (file) run(() => link(file, null));
  };
  $('#masterNew').onclick = () => {
    const { profiles } = getLocal();
    download(
      JSON.stringify(
        { kind: 'strikeflow-master', version: 2, active: 0, players: profiles, sheets: {} },
        null,
        2
      )
    );
    report('Downloaded a new master containing your local players. Open it to continue adding players.');
  };
  $('#masterRestore').onclick = () => {
    const count = restore(data.players.map(upgradeProfile));
    choices();
    report('Added ' + count + ' to this browser. Kept every existing shirt number.');
  };
  function merge(list, update) {
    return run(async () => {
      const result = mergeMaster(data, list, update);
      const conflicts = result.conflicts.length
        ? ' Skipped occupied numbers ' + result.conflicts.map((n) => '#' + n).join(', ') + '.'
        : '';
      if (result.added + result.updated === 0) {
        report(
          (result.conflicts.length ? 'No changes.' : 'Already in master.') + conflicts,
          !!result.conflicts.length
        );
        return;
      }
      const text = JSON.stringify(result.data, null, 2) + '\n';
      if (handle) await writeMaster(handle, source, text);
      else download(text);
      data = result.data;
      source = text;
      report(
        (handle ? 'Master saved' : 'Copy downloaded') +
          ' · ' +
          result.added +
          ' added, ' +
          result.updated +
          ' updated.' +
          conflicts,
        !!conflicts
      );
    });
  }
  $('#masterAdd').onclick = () =>
    merge(
      getLocal().profiles.filter((p) => p.num === +select.value),
      true
    );
  $('#masterAll').onclick = () => merge(getLocal().profiles.slice(), false);
  refresh();
  return (p) => {
    if (handle && $('#autoMaster').checked) merge([p], true);
  };
}
