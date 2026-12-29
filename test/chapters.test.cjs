const assert = require('node:assert/strict');
const { test } = require('node:test');
const { chaptersOf } = require('../src/renderer/chapters.js');
const { applyEdits, describeProject } = require('../src/renderer/claude-edits.js');
const { cleanMarkers } = require('../src/renderer/project-model.js');

test('named markers become the lines YouTube reads', () => {
  const marks = [{ time: 0, name: 'Hello' }, { time: 61.4, name: 'The trick' }, { time: 70, beat: true }, { time: 90 }, { time: 3725, name: 'End' }];
  assert.deepEqual(chaptersOf(marks, 4000), { list: [{ time: 0, name: 'Hello' }, { time: 61, name: 'The trick' }, { time: 3725, name: 'End' }],
    text: '0:00 Hello\n1:01 The trick\n1:02:05 End', problems: [] });
  // The first chapter always starts at 0:00. Close to the beginning it moves there, otherwise one is added.
  assert.equal(chaptersOf([{ time: 4, name: 'A' }, { time: 20, name: 'B' }, { time: 40, name: 'C' }], 60).text, '0:00 A\n0:20 B\n0:40 C');
  assert.equal(chaptersOf([{ time: 15, name: 'B' }, { time: 40, name: 'C' }], 60).text, '0:00 Intro\n0:15 B\n0:40 C');
  assert.equal(chaptersOf([{ time: 15, name: 'الخطوة الأولى' }], 60).list[0].name, 'المقدمة');
  // YouTube wants three, and ten seconds for each.
  assert.match(chaptersOf([{ time: 0, name: 'A' }, { time: 30, name: 'B' }], 60).problems[0], /three/);
  assert.match(chaptersOf([{ time: 0, name: 'A' }, { time: 30, name: 'B' }, { time: 35, name: 'C' }], 60).problems[0], /“B” is shorter/);
  assert.match(chaptersOf([{ time: 0, name: 'A' }, { time: 30, name: 'B' }, { time: 55, name: 'C' }], 60).problems[0], /“C” is shorter/);
  assert.deepEqual(chaptersOf([{ time: 5 }, { time: 80, name: 'After the end' }], 60), { list: [], text: '', problems: [] });
  // A part of the video has its own times, and starts inside the chapter that is running there.
  assert.equal(chaptersOf(marks, 3800, 50).text, '0:00 Hello\n0:11 The trick\n1:01:15 End');
});

test('a marker keeps its name, also when the AI changes the others', () => {
  assert.deepEqual(cleanMarkers([{ time: 2, name: '  Two \n words ' }, { time: 1, beat: true, name: 'no' }, { time: 3, name: 7 }]), [{ time: 1, beat: true }, { time: 2, name: 'Two words' }, { time: 3 }]);
  const film = new Map([['film', { id: 'film', name: 'film.mp4', kind: 'video', width: 1080, height: 1920, fps: 30, duration: 20 }]]);
  let project = { name: 'P', canvas: { mode: 'portrait', background: '#000000' }, items: ['film'], captions: [], transitions: [], markers: [{ time: 2, name: 'Two' }, { time: 5 }],
    tracks: [{ id: 'main', kind: 'video', name: 'Main video', clips: [{ id: 'shot', assetId: 'film', in: 0, out: 20, volume: 1 }] }] };
  const apply = (edit) => { project = applyEdits(project, film, [edit]).project; return project.markers; };
  assert.deepEqual(apply({ do: 'set_markers', times: [2, 5, { time: 9, name: 'Nine' }] }), [{ time: 2, name: 'Two' }, { time: 5 }, { time: 9, name: 'Nine' }]);
  assert.deepEqual(describeProject(project, film, {}).markers, [{ time: 2, name: 'Two' }, 5, { time: 9, name: 'Nine' }]);
  assert.deepEqual(apply({ do: 'set_markers', times: [{ time: 2, name: '' }] }), [{ time: 2 }]);
  assert.throws(() => apply({ do: 'set_markers', times: [{ name: 'x' }] }));
});
