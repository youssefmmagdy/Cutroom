// The voices of a clip: headings, search, stars, and one voice that is chosen and taken back: node scripts/look.cjs scripts/check-voices.cjs
// With pictures=1 it also takes a picture of every group.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { voiceChoices } = require('../src/renderer/voice-effects.js');
const { bigProject } = require('./check-speed.cjs');

module.exports = async ({ js, open, key, wait, until, shot, data, options }) => {
  const file = path.join(data, 'voices.cutroom');
  fs.writeFileSync(file, JSON.stringify(bigProject({ clips: 3, captions: 2, name: 'Voices' })));
  await open(file);
  const clips = () => JSON.parse(fs.readFileSync(file, 'utf8')).project.tracks.flatMap((track) => track.clips.map((clip) => ({ ...clip, kind: track.kind })));
  const picked = clips().find((clip) => clip.kind === 'video');
  await js(`document.querySelector('.timeline-clip[data-id="${picked.id}"], .timeline-clip').click()`);
  await until(`document.querySelectorAll('#voice-cards .choice-card').length === ${voiceChoices.length + 1}`);
  const voices = `document.getElementById('voice-cards')`;
  const tab = (name) => js(`[...document.querySelectorAll('.inspector-tabs button, [role=tab]')].find((one) => one.textContent.trim() === ${JSON.stringify(name)} && !one.closest('#library-panel') && !one.dataset.library).click()`);
  await tab('Audio');
  await tab('Voice changer');
  await until(`${voices}.getBoundingClientRect().height > 100`);
  const seen = () => js(`return [...${voices}.querySelectorAll('.choice-card:not([hidden]) button[data-kind]')].map((one) => one.dataset.kind).filter(Boolean)`);
  const only = (name) => js(`${voices}.querySelector('[data-only="${name}"]').click()`);
  for (const group of new Set(voiceChoices.map(([, , one]) => one))) {
    await only(`group ${group}`);
    assert.deepEqual(await seen(), voiceChoices.filter(([, , one]) => one === group).map(([id]) => id), group);
    if (options.pictures) { await wait(1500); await shot(`Voices ${group}`); }
  }
  await only('all');
  const find = (words) => js(`const field = ${voices}.querySelector('input'); field.value = ${JSON.stringify(words)}; field.dispatchEvent(new Event('input'))`);
  await find('church');
  assert.deepEqual(await seen(), ['church']);
  await js(`${voices}.querySelector('.choice-card:not([hidden]) button:not([data-kind])').click()`);
  await find('');
  await only('stars');
  assert.deepEqual(await seen(), ['church']);
  await js(`${voices}.querySelector('[data-kind=church]').click()`);
  const voice = () => clips().find(({ id }) => id === picked.id)?.voiceEffect;
  const becomes = async (value) => { for (let turn = 0; turn < 300; turn++) { await wait(60); try { if (voice() === value) return; } catch {} } throw new Error(`The voice is ${voice()}, not ${value}.`); };
  await becomes('church');
  await js('document.activeElement?.blur()');
  key('z', ['control']);
  await becomes(undefined);
};
