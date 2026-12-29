// Whether everything on the timeline still works for clips that are out of view, where they are not in the page: node scripts/look.cjs scripts/check-timeline.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bigProject } = require('./check-speed.cjs');

module.exports = async ({ js, open, key, mouse, wait, until, data }) => {
  const file = path.join(data, 'long.cutroom');
  const made = bigProject({ clips: 480, captions: 100, name: 'Long' });
  // Inside a clip and not on a cut, so that it can be split.
  made.position = 401;
  fs.writeFileSync(file, JSON.stringify(made));
  await open(file);
  const main = made.project.tracks.find(({ id }) => id === 'main').clips;
  const titles = made.project.tracks.find(({ kind }) => kind === 'title').clips;
  const total = made.project.tracks.reduce((sum, { clips }) => sum + clips.length, 0) + made.project.captions.length;
  const passed = (name) => console.log('ok', name);

  const tracks = () => JSON.stringify(JSON.parse(fs.readFileSync(file, 'utf8')).project.tracks);
  // What an edit wrote into the file. Every edit is saved after a moment, and so is the place of the playhead.
  const saved = async (work) => {
    const before = tracks();
    await work();
    for (let turn = 0; turn < 100; turn++) { await wait(60); try { const now = tracks(); if (now !== before) return now; } catch {} }
    throw new Error('The edit was not saved.');
  };
  const zoom = (value) => js(`const zoom = document.getElementById('zoom'); zoom.value = ${value}; zoom.dispatchEvent(new Event('input')); await new Promise((done) => setTimeout(done, 300));`);
  const scroll = (left) => js(`document.getElementById('timeline-scroll').scrollLeft = ${left}; await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));`);
  // The clips of the main row in the page, and whether they cover all of the view without a hole.
  const look = async () => JSON.parse(await js(`
    const scroller = document.getElementById('timeline-scroll').getBoundingClientRect();
    const [from, to] = [scroller.left + document.getElementById('tracks').offsetWidth, scroller.right];
    const boxes = [...document.querySelectorAll('[data-lane=main] [data-clip]')].map((clip) => ({ id: clip.dataset.clip, box: clip.getBoundingClientRect() }));
    const seen = boxes.filter(({ box }) => box.right > from && box.left < to);
    return JSON.stringify({ ids: boxes.map(({ id }) => id), seen: seen.map(({ id }) => id), starts: seen[0]?.box.left <= from + 13, ends: seen.at(-1)?.box.right >= to - 30,
      holes: seen.slice(1).filter(({ box }, index) => box.left - seen[index].box.right > 3).length, elements: document.querySelectorAll('#timeline-content *').length });`));
  const summary = () => js(`return document.getElementById('edit-summary').textContent`);

  await zoom(60);
  const middle = await look();
  assert.ok(middle.ids.length < 130 && middle.elements < 2400, `${middle.ids.length} clips and ${middle.elements} elements are in the page`);
  assert.ok(middle.starts && middle.ends && !middle.holes);
  passed(`few elements: ${middle.elements} for ${total} clips and captions`);

  await scroll(1e7);
  const end = await look();
  assert.deepEqual([end.seen.at(-1), end.ids.includes(main[0].id), end.holes], [main.at(-1).id, false, 0]);
  await scroll(0);
  const start = await look();
  assert.deepEqual([start.seen[0], start.ids.includes(main.at(-1).id), start.holes, start.ends], [main[0].id, false, 0, true]);
  // The order in the page is the order in the video, for the Tab key and for screen readers.
  assert.deepEqual(start.ids, main.slice(0, start.ids.length).map(({ id }) => id));
  passed('both ends after scrolling');

  for (const value of [85, 45, 100, 34, 62]) {
    await zoom(value);
    const now = await look();
    assert.ok(now.starts && !now.holes && now.seen.includes(main[200].id), `zoom ${value}: ${JSON.stringify({ ...now, ids: now.ids.length, seen: now.seen.length })}`);
  }
  passed('the playhead stays in view while zooming');

  // The AI replay goes to a place and looks for the clip there at once.
  assert.equal(await js(`document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', code: 'End', bubbles: true })); document.getElementById('previous-cut').click();
    return Boolean(document.querySelector('.timeline-clip[data-clip="${main.at(-1).id}"]'))`), true);
  passed('a clip is there as soon as the playhead goes to it');

  await js(`document.activeElement?.blur()`);
  // The app fills in the usual values when it opens a project, so the first edit and its undo give the text to compare with.
  for (let step = 0; step < 12; step++) key('Right');
  await wait(300);
  await saved(() => key('s'));
  const untouched = await saved(() => key('z', ['control']));
  const undone = async (name) => { assert.ok(await saved(() => key('z', ['control'])) === untouched, `one undo does not bring everything back: ${name}`); passed(name); };
  key('a', ['control']);
  await until(`document.getElementById('edit-summary').textContent.startsWith('${total} selected')`);
  const emptied = JSON.parse(await saved(() => key('Delete')));
  assert.equal(emptied.reduce((sum, { clips }) => sum + clips.length, 0), 0);
  await undone('everything can be selected and deleted, and one undo brings it back');

  // The clip with the keyboard keeps it through a split, and Tab goes on from there.
  await js(`document.getElementById('timeline-scroll').scrollLeft = 0; document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', code: 'Home', bubbles: true }));`);
  for (let step = 0; step < 12; step++) key('Right');
  await wait(300);
  await js(`document.querySelector('.timeline-clip[data-clip="${main[0].id}"]').focus()`);
  const split = JSON.parse(await saved(() => key('s')));
  const row = split.find(({ id }) => id === 'main').clips;
  assert.equal(row.length, 481);
  assert.equal(await js(`return document.activeElement.isConnected && document.activeElement.dataset.clip`), main[0].id);
  key('Tab');
  await wait(150);
  assert.equal(await js(`return document.activeElement.dataset.clip`), row[1].id);
  await undone('a split of the clip with the keyboard');
  // Scrolled away, it stays in the page with its neighbours.
  await js(`document.querySelector('.timeline-clip[data-clip="${main[1].id}"]').focus({ preventScroll: true })`);
  await scroll(20000);
  key('Tab');
  await wait(200);
  assert.equal(await js(`return document.activeElement.dataset.clip`), main[2].id);
  passed('the keyboard keeps its place');

  // A text is dragged while the timeline scrolls on under it, to a place that was far out of view.
  await js(`document.activeElement?.blur()`);
  await scroll(0);
  const text = titles[1];
  const place = JSON.parse(await js(`const { left, top, width } = document.querySelector('.timeline-clip[data-clip="${text.id}"]').getBoundingClientRect(); return JSON.stringify({ x: left + 30, y: top + 10, width })`));
  const perSecond = (place.width + 2) / (text.out - text.in);
  // The undo left everything selected, and a drag takes along all that is selected.
  for (const type of ['mouseMove', 'mouseDown', 'mouseUp']) mouse(type, place.x, place.y);
  await until(`!document.getElementById('edit-summary').textContent.includes('selected') && document.querySelectorAll('.timeline-clip.selected').length === 1`);
  const moved = JSON.parse(await saved(async () => {
    mouse('mouseMove', place.x, place.y);
    mouse('mouseDown', place.x, place.y);
    mouse('mouseMove', place.x + 20, place.y);
    await wait(150);
    await scroll(9000);
    mouse('mouseMove', place.x + 60, place.y);
    await wait(150);
    assert.equal(await js(`return document.querySelectorAll('.timeline-clip.landing').length`), 1);
    mouse('mouseUp', place.x + 60, place.y);
  }));
  const landed = moved.flatMap(({ clips }) => clips).find(({ id }) => id === text.id);
  const wanted = text.start + 9060 / perSecond;
  assert.ok(Math.abs(landed.start - wanted) < 10 / perSecond, `it is at ${landed.start} and should be at ${wanted}`);
  assert.equal(await js(`return document.querySelectorAll('.timeline-clip.dragging, .timeline-clip.landing').length`), 0);
  await undone('a clip can be dragged to a place beyond the edge');

  // The end of a clip is trimmed by its handle, which comes with the pointer.
  await scroll(0);
  const edge = JSON.parse(await js(`const { right, top } = document.querySelector('.timeline-clip[data-clip="${text.id}"]').getBoundingClientRect(); return JSON.stringify({ x: right - 4, y: top + 32 })`));
  const trimmed = JSON.parse(await saved(async () => { mouse('mouseDown', edge.x, edge.y); mouse('mouseMove', edge.x - 40, edge.y); await wait(100); mouse('mouseUp', edge.x - 40, edge.y); }));
  const shorter = trimmed.flatMap(({ clips }) => clips).find(({ id }) => id === text.id);
  assert.ok(shorter.start === text.start && Math.abs(text.out - shorter.out - 40 / perSecond) < 8 / perSecond, `it ends at ${shorter.out}`);
  await undone('a press on the end trims');

  // A rectangle that is drawn while the timeline scrolls also takes what is no longer in the page.
  await scroll(0);
  const corner = JSON.parse(await js(`const { bottom } = document.querySelector('[data-lane=main]').getBoundingClientRect(); const { left, right } = document.getElementById('timeline-scroll').getBoundingClientRect(); return JSON.stringify({ left: left + 150, right: right - 60, y: bottom - 3 })`));
  mouse('mouseMove', corner.left, corner.y);
  mouse('mouseDown', corner.left, corner.y);
  mouse('mouseMove', corner.left + 40, corner.y - 30);
  await wait(100);
  await scroll(12000);
  mouse('mouseMove', corner.right, corner.y - 30);
  await wait(150);
  const last = await js(`const { left } = document.getElementById('timeline-content').getBoundingClientRect(); return (${corner.right} - left - 12) / ${perSecond}`);
  mouse('mouseUp', corner.right, corner.y - 30);
  await wait(200);
  assert.equal(await summary().then((words) => Number(words.split(' ')[0])), Math.floor(last / 2) + 1);
  passed('a rectangle also takes clips that went out of view');
};
