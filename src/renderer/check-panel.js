// The Check tab: what is broken in this video and what could be better, with the way to each place and safe repairs.
import { checkProject, speaks } from './check-up.js';
import { icon } from './icons.js';
import { audible } from './transcript.js';

const $ = (id) => document.getElementById(id);
const many = (count, one) => `${count} ${count === 1 ? one : `${one}s`}`;

// `now()` gives the project and its files. `go(place)` shows a place, `repair(finding)` carries out a fix.
export function createCheckPanel({ bridge, now, go, repair, peaksOf, area }) {
  let open = false;
  let generation = 0;
  let timer;
  let waits = 0;
  const runs = new Map();
  const sides = new Map();
  const transcripts = new Map();
  let findings = [];
  // Which place of a finding was looked at last, and what a person does not want to see.
  const steps = new Map();
  let hidden = new Set();

  const sounding = () => { const { assets, allEntries } = now(); return [...new Set(audible(allEntries, assets).map(({ clip }) => clip.assetId))].filter((id) => assets.get(id)?.hasAudio && !assets.get(id).missing); };
  const talkers = () => { const { assets, allEntries } = now(); return [...new Set(audible(allEntries, assets).map(({ clip }) => clip.assetId))].map((id) => assets.get(id)).filter(speaks); };
  const look = () => { const { project, assets, rate } = now(); return checkProject(project, assets, { rate, runs, sides, transcripts, peaksOf, ...area() }); };

  // Speech is measured once for each file. The words are used when the Speech tab has them.
  async function listen() {
    const turn = generation;
    const list = talkers();
    for (const [id, transcript] of await bridge.words(list.map(({ id }) => id), 'auto').catch(() => [])) transcripts.set(id, transcript);
    for (const { id } of list) {
      if (runs.has(id) || turn !== generation) continue;
      const speech = await bridge.speech(id).catch(() => []);
      if (turn === generation) runs.set(id, speech);
    }
    for (const id of sounding()) {
      if (sides.has(id) || turn !== generation) continue;
      const loudness = await bridge.sides(id).catch(() => null);
      if (turn === generation) sides.set(id, loudness);
    }
    return turn === generation;
  }
  const deaf = () => talkers().some(({ id }) => !runs.has(id)) || sounding().some((id) => !sides.has(id));

  function card(finding) {
    const { id, level, title, detail, places, fix } = finding;
    const element = document.createElement('li');
    element.className = `check-card ${level}`;
    element.dataset.id = id;
    const heading = document.createElement('strong');
    heading.textContent = title;
    const hide = document.createElement('button');
    hide.type = 'button';
    hide.className = 'check-hide';
    hide.dataset.check = 'hide';
    hide.title = 'Do not show this for now';
    hide.setAttribute('aria-label', `Hide: ${title}`);
    hide.innerHTML = icon('x');
    const text = document.createElement('p');
    text.textContent = detail;
    const row = document.createElement('div');
    row.className = 'check-actions';
    const button = (kind, name, action) => {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = `button ${kind}`;
      item.dataset.check = action;
      item.textContent = name;
      row.append(item);
    };
    if (places.length) {
      const at = steps.get(id);
      button('secondary', at === undefined ? places.length > 1 ? `Go there (${places.length})` : 'Go there' : places.length > 1 ? `Next (${at + 1} of ${places.length})` : 'Go there', 'go');
    }
    if (fix) button('primary', fix.name, 'fix');
    element.append(heading, hide, text, row);
    return element;
  }

  function paint() {
    const { total } = now();
    $('check-empty').hidden = total > 0;
    $('check-work').hidden = !total;
    if (!total) return;
    const shown = findings.filter(({ id }) => !hidden.has(id));
    const [problems, tips] = ['problem', 'tip'].map((level) => shown.filter((finding) => finding.level === level).length);
    const busy = deaf();
    $('check-sum').textContent = problems || tips ? [problems && many(problems, 'problem'), tips && many(tips, 'idea')].filter(Boolean).join(' and ') : busy ? '' : 'Nothing found. It is ready to export.';
    $('check-sum').classList.toggle('good', !problems && !tips);
    $('check-note').textContent = busy ? 'Listening to the sound…' : '';
    const away = findings.length - shown.length;
    $('check-again').hidden = !away;
    $('check-again').textContent = `Show ${away} hidden`;
    // The button that was pressed keeps the focus.
    const focus = document.activeElement?.closest?.('#check-list .check-card')?.dataset.id;
    const action = document.activeElement?.dataset?.check;
    $('check-list').replaceChildren(...shown.map(card));
    if (focus) $('check-list').querySelector(`[data-id="${CSS.escape(focus)}"] [data-check="${action}"]`)?.focus();
  }

  function check() {
    findings = look();
    for (const { id, places } of findings) if (steps.get(id) >= places.length) steps.delete(id);
    paint();
    // Waves of new files arrive a little later.
    const { allEntries, assets } = now();
    if (open && waits < 20 && audible(allEntries, assets).some(({ clip }) => !peaksOf(clip.assetId)?.length)) { waits++; clearTimeout(timer); timer = setTimeout(check, 1500); }
  }

  function update() {
    if (!open) return;
    clearTimeout(timer);
    waits = 0;
    timer = setTimeout(async () => { check(); if (deaf() && await listen() && open) check(); }, 150);
  }

  $('check-list').addEventListener('click', ({ target }) => {
    const button = target.closest('[data-check]');
    const finding = findings.find(({ id }) => id === target.closest('.check-card')?.dataset.id);
    if (!button || !finding) return;
    const action = button.dataset.check;
    if (action === 'hide') { hidden.add(finding.id); paint(); $('check-again').focus(); }
    else if (action === 'fix') repair(finding);
    else {
      const next = ((steps.get(finding.id) ?? -1) + 1) % finding.places.length;
      steps.clear();
      steps.set(finding.id, next);
      go(finding.places[next]);
      paint();
    }
  });
  $('check-again').addEventListener('click', () => { hidden = new Set(); paint(); });

  return {
    update,
    show(visible) {
      if (open === visible) return;
      open = visible;
      $('check-tools').hidden = !open;
      if (open) { check(); update(); listen().then((same) => { if (same && open) check(); }); } else clearTimeout(timer);
    },
    reset() { generation++; runs.clear(); sides.clear(); transcripts.clear(); steps.clear(); hidden = new Set(); findings = []; clearTimeout(timer); if (open) update(); },
    // How many problems and ideas there are, after everything was measured.
    async count() {
      const same = await listen();
      const list = same ? look().filter(({ id }) => !hidden.has(id)) : [];
      return { problems: list.filter(({ level }) => level === 'problem').length, tips: list.filter(({ level }) => level === 'tip').length };
    }
  };
}
