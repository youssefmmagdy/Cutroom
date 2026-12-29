// The tools on the timeline by hand, each as one step of undo, with most clips out of view: node scripts/look.cjs scripts/check-timeline-tools.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bigProject } = require('./check-speed.cjs');

module.exports = async ({ js, open, key, mouse, wait, until, shot, window, data }) => {
  const file = path.join(data, 'tools.cutroom');
  const made = bigProject({ clips: 120, captions: 40, name: 'Tools' });
  made.position = 1;
  const main = made.project.tracks.find(({ id }) => id === 'main').clips;
  // The clip that the tools work on: room to slip and roll, a volume with a point, and keyframes for its place.
  const id = main[50].id;
  Object.assign(main[50], { in: 2, out: 4, keys: { volume: [{ time: 2.4, value: 1 }, { time: 3.4, value: 0.5 }], scale: [{ time: 2.5, value: 1 }, { time: 3.5, value: 1.5 }] } });
  fs.writeFileSync(file, JSON.stringify(made));
  await open(file);

  const project = () => JSON.parse(fs.readFileSync(file, 'utf8')).project;
  const text = () => { const { tracks, captions, transitions } = project(); return JSON.stringify({ tracks, captions, transitions }); };
  const saved = async (work) => {
    const before = text();
    await work();
    for (let turn = 0; turn < 60; turn++) { await wait(60); try { if (text() !== before) return project(); } catch {} }
    throw new Error('The edit was not saved.');
  };
  const clip = (from, wanted = id) => from.tracks.flatMap(({ clips }) => clips).find((one) => one.id === wanted);
  const box = async (selector) => JSON.parse(await js(`const { left, right, top, bottom, width } = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return JSON.stringify({ left, right, top, bottom, width })`));
  const block = `.timeline-clip[data-clip="${id}"]`;
  const drag = async (x, y, dx, dy = 0, more = {}) => {
    mouse('mouseMove', x, y); mouse('mouseDown', x, y, more); mouse('mouseMove', x + dx / 2, y + dy / 2, more); mouse('mouseMove', x + dx, y + dy, more);
    await wait(120); mouse('mouseUp', x + dx, y + dy, more);
  };
  const click = async (x, y, more = {}) => { for (const type of ['mouseMove', 'mouseDown', 'mouseUp']) mouse(type, x, y, more); await wait(250); };
  let start;
  // Does an edit by hand, looks at what it wrote, and takes it back with one step.
  const tool = async (name, work, check) => {
    try { check(await saved(work)); assert.ok(await saved(() => key('z', ['control'])) && text() === start, 'one undo does not bring everything back'); } catch (error) { error.message = `${name}: ${error.message}`; throw error; }
    await js('document.activeElement?.blur()');
    console.log('ok', name);
  };

  // Far from the start, where nothing was in the page at first.
  await js(`const zoom = document.getElementById('zoom'); zoom.value = 85; zoom.dispatchEvent(new Event('input'));`);
  await wait(300);
  const perSecond = await js(`const [a, b] = document.querySelectorAll('[data-lane=main] [data-clip]'); return (b.getBoundingClientRect().left - a.getBoundingClientRect().left) / 2`);
  assert.equal(await js(`return document.querySelector('${block}')`), null);
  await js(`document.getElementById('timeline-scroll').scrollLeft = ${100 * perSecond - 500}`);
  await wait(300);
  let place = await box(block);
  await click(place.left + 40, place.top + 8);
  await until(`document.querySelector('${block}.selected')`);
  await saved(() => key('d', ['control']));
  await saved(() => key('z', ['control']));
  start = text();
  await js(`document.activeElement?.blur(); document.getElementById('timeline-scroll').scrollLeft = ${100 * perSecond - 500}`);
  await wait(300);
  place = await box(block);
  await click(place.left + 40, place.top + 8);
  const near = (value, wanted, name) => assert.ok(Math.abs(value - wanted) < 0.12, `${name} is ${value} and should be ${wanted}`);

  await tool('trim the start', () => drag(place.left + 3, place.top + 50, 0.5 * perSecond), (now) => near(clip(now).in, 2.5, 'its start'));
  await tool('trim the end', () => drag(place.right - 3, place.top + 50, -0.5 * perSecond), (now) => near(clip(now).out, 3.5, 'its end'));
  await tool('fade in', async () => { const { left, right, top, bottom } = await box(`${block} [data-fade=fadeIn]`); await js(`for (const type of ['pointerdown', 'pointermove', 'pointerup', 'lostpointercapture']) document.addEventListener(type, (event) => { (window.seen ??= []).push(type + ' ' + event.target.className + ' ' + (event.target.dataset?.fade ?? '') + ' ' + Math.round(event.clientX)); }, true)`); setTimeout(async () => console.log('DEBUG', await js('return JSON.stringify(window.seen)')), 1500); await drag((left + right) / 2, (top + bottom) / 2, 0.6 * perSecond); }, (now) => near(clip(now).fadeIn, 0.6, 'the fade'));
  await tool('fade out', async () => { const { left, right, top, bottom } = await box(`${block} [data-fade=fadeOut]`); await drag((left + right) / 2, (top + bottom) / 2, -0.6 * perSecond); }, (now) => near(clip(now).fadeOut, 0.6, 'the fade'));
  await tool('volume point', async () => { const { left, right, top, bottom } = await box(`${block} [data-volume="0"]`); await drag((left + right) / 2, (top + bottom) / 2, 0, 12); }, (now) => assert.ok(clip(now).keys.volume[0].value < 0.95 && clip(now).keys.volume[1].value === 0.5));
  await tool('keyframe', async () => { const { left, right, top, bottom } = await box(`${block} .clip-key[data-time="2.5"]`); await drag((left + right) / 2, (top + bottom) / 2, 0.4 * perSecond); }, (now) => near(clip(now).keys.scale[0].time, 2.9, 'the keyframe'));
  await tool('move on the main row', () => drag(place.left + 40, place.top + 8, 2.3 * perSecond), (now) => assert.equal(now.tracks.find(({ id }) => id === 'main').clips.findIndex((one) => one.id === id), 51));

  const cue = made.project.captions[17];
  const words = `[data-caption="${cue.id}"]`;
  await js(`document.getElementById('timeline-scroll').scrollLeft = ${cue.start * perSecond - 300}`);
  await wait(300);
  const line = await box(words);
  await tool('move a caption', () => drag((line.left + line.right) / 2, (line.top + line.bottom) / 2, 0.4 * perSecond), (now) => near(now.captions.find((one) => one.id === cue.id).start, cue.start + 0.4, 'its start'));
  await tool('trim a caption', () => drag(line.right - 2, (line.top + line.bottom) / 2, -1 * perSecond), (now) => near(now.captions.find((one) => one.id === cue.id).end, cue.end - 1, 'its end'));

  // Everything after the playhead, of which the most is out of view.
  await js(`document.getElementById('timeline-scroll').scrollLeft = ${100 * perSecond - 500}`);
  await wait(300);
  place = await box(block);
  await click(place.left + 40, place.top + 8);
  const row = 'main';
  await js(`document.activeElement?.blur()`);
  const ruler = await box('#ruler');
  await click(place.left + 60, ruler.top + 12);
  key('a');
  await until(`/^\\d+ selected/.test(document.getElementById('edit-summary').textContent)`);
  const time = 100 + 60 / perSecond;
  const after = made.project.tracks.flatMap(({ clips, id: track }) => clips.map((one, index) => track === row ? index * 2 : one.start)).filter((from) => from >= time - 0.05).length + made.project.captions.filter(({ start: from }) => from >= time - 0.05).length;
  const chosen = Number((await js(`return document.getElementById('edit-summary').textContent`)).split(' ')[0]);
  assert.ok(Math.abs(chosen - after) <= 2, `${chosen} are selected and ${after} start after the playhead`);
  console.log('ok select everything after the playhead');
  await tool('a group with clips out of view', () => key('g', ['control']), (now) => {
    const grouped = [...now.tracks.flatMap(({ clips }) => clips), ...now.captions].filter(({ group }) => group);
    assert.ok(new Set(grouped.map(({ group }) => group)).size === 1 && Math.abs(grouped.length - chosen) <= 1, `${grouped.length} are in the group`);
  });

  // The menu under the right button selects what it is opened on.
  await js(`document.getElementById('timeline-scroll').scrollLeft = ${100 * perSecond - 500}`);
  await wait(300);
  mouse('mouseMove', place.left + 40, place.top + 8);
  await js(`document.querySelector('${block}').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: ${place.left + 40}, clientY: ${place.top + 8} }))`);
  await until(`!document.getElementById('edit-menu').hidden && document.querySelectorAll('.timeline-clip.selected').length === 1 && document.querySelector('${block}.selected')`);
  console.log('ok the right-click menu');
  key('Escape');
  await tool('a compound clip', () => key('g', ['alt']), (now) => assert.ok(!clip(now) && now.tracks.find(({ id }) => id === 'main').clips.length === 120));

  await js(`document.getElementById('toggle-chat')?.click()`);
  await shot('window');
};
