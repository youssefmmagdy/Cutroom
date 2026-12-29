const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { test } = require('node:test');
const { encode, fixtures } = require('../scripts/test-fixtures.cjs');
const { applyCaptionLook, applyOwnLook, captionLook, captionLooks, templateGroups } = require('../src/renderer/caption-looks.js');
const { captionTemplates } = require('../src/renderer/caption-templates.js');
const { inRhythm, rhythms } = require('../src/renderer/caption-rhythm.js');
const { captionFonts, normalizeCaptionAppearance } = require('../src/renderer/caption-styles.js');

const looks = Object.entries(captionLooks);
const id = (number) => `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`;
const spoken = (text) => [...text.matchAll(/\S+/g)].map((match, index) => ({ from: match.index, to: match.index + match[0].length, start: index * 0.4, end: index * 0.4 + 0.35 }));
const sentences = { en: 'We tried this new camera for a whole month in the streets of Cairo', ar: 'جربنا الكاميرا الجديدة دي شهر كامل في شوارع القاهرة وكانت مفاجأة' };
const other = { en: 'وكانت مفاجأة كبيرة لينا', ar: 'And it was a big surprise for us' };
const keys = { en: ['camera', 'month'], ar: ['الكاميرا', 'شهر'] };
// The longest piece of a sentence that this look shows at once, with key words and a translation where the look has them.
function captionOf([name, spec], language, aspect) {
  const words = spoken(sentences[language]);
  const parts = inRhythm([{ id: id(1), start: 0, end: 6, text: sentences[language], words }], spec.rhythm, 6);
  const { text } = parts.reduce((most, part) => part.text.length > most.text.length ? part : most);
  return { name, start: 0, end: 6, text, words: spoken(text), ...(spec.look.second && { second: other[language] }), appearance: captionLook(name, aspect, spec.keys ? { keywords: keys[language] } : {}) };
}

test('at least 150 looks, each with an own name, in groups that are worth opening', () => {
  assert.ok(looks.length >= 150, String(looks.length));
  assert.equal(new Set(looks.map(([, { name }]) => name.toLowerCase())).size, looks.length);
  assert.equal(new Set(looks.map(([, { look }]) => JSON.stringify(look))).size, looks.length);
  for (const group of templateGroups) assert.ok(looks.filter(([, look]) => look.group === group).length >= 8, group);
  for (const [name, { group, rhythm, sample, detail }] of looks) assert.ok(templateGroups.includes(group) && rhythms[rhythm] && sample && detail, name);
  assert.ok(looks.filter(([, { group }]) => group === 'Arabic').every(([, { sample }]) => /\p{Script=Arabic}/u.test(sample)));
});

test('every setting of a template is one that the editor has, and its font is on every Windows', () => {
  const windows = new Set([...captionFonts, 'Arial Black', 'Bahnschrift', 'Bahnschrift Condensed', 'Bahnschrift Light', 'Cambria', 'Comic Sans MS', 'Constantia', 'Corbel', 'Franklin Gothic Medium', 'Impact', 'Ink Free', 'Lucida Console', 'MV Boli',
    'Palatino Linotype', 'Segoe Print', 'Segoe Script', 'Segoe UI Semibold', 'Trebuchet MS', 'Verdana']);
  for (const [name, { look }] of Object.entries(captionTemplates)) {
    const clean = normalizeCaptionAppearance(look);
    for (const [key, value] of Object.entries(look)) {
      if (key === 'layout' || value === null || value === undefined) continue;
      if (typeof value === 'object') { for (const [part, inner] of Object.entries(value)) if (inner !== 'below') assert.deepEqual(clean[key]?.[part], inner, `${name}: ${key}.${part}`); }
      // What a style has anyway is not written down.
      else if (clean[key] !== undefined || !['stroke', 'outline'].includes(key)) assert.deepEqual(clean[key], value, `${name}: ${key}`);
    }
    if (look.font) assert.ok(windows.has(look.font), `${name}: ${look.font}`);
  }
});

test('a look with key words finds them, unless somebody has chosen some', () => {
  const project = { captions: [{ id: id(1), start: 0, end: 3, text: 'Save 50% on your first camera' }], tracks: [] };
  assert.deepEqual(applyCaptionLook(project, 'bigKey', { aspect: 1, duration: 3 }).captionAppearance.keywords, ['50%']);
  assert.deepEqual(applyCaptionLook({ ...project, captionAppearance: normalizeCaptionAppearance({ keywords: ['first'] }) }, 'bigKey', { aspect: 1, duration: 3 }).captionAppearance.keywords, ['first']);
  assert.equal(applyCaptionLook(project, 'punch', { aspect: 1, duration: 3 }).captionAppearance.keywords, undefined);
});

test('a saved look comes back with how much it shows, in a video of another shape too', () => {
  const project = { captions: [{ id: id(1), start: 0, end: 6, text: sentences.en, words: spoken(sentences.en) }], tracks: [] };
  const made = applyCaptionLook(project, 'poster', { aspect: 9 / 16, duration: 6 });
  const again = applyOwnLook(project, { appearance: made.captionAppearance, rhythm: 'short' }, { aspect: 9 / 16, duration: 6 });
  assert.deepEqual(again.captionAppearance, made.captionAppearance);
  assert.deepEqual(again.captions.map(({ text }) => text), made.captions.map(({ text }) => text));
  assert.equal(applyOwnLook(project, { appearance: made.captionAppearance }, { aspect: 16 / 9, duration: 6 }).captionLayout.y, 88);
});

test('all looks at once: inside the safe area in both shapes and languages, and the export draws what the preview shows', { timeout: 280000 }, async (t) => {
  const { create, exports } = await fixtures(t);
  await create('back', 'png', ['-f', 'lavfi', '-i', 'color=0x3c78a0:s=108x192:d=1', '-frames:v', '1']);
  const tracks = [{ id: 'main', kind: 'video', clips: [{ id: 'b', assetId: 'back', in: 0, out: 6, volume: 1 }] }];
  const scene = (captions, width, height, time) => ({ canvas: { mode: 'custom', width, height, background: '#3c78a0' }, time, tracks, captions: captions.map((cue, index) => ({ ...cue, id: id(index) })) });
  const shapes = [['en', 540, 960], ['ar', 540, 960], ['en', 960, 540], ['ar', 960, 540]];
  const places = shapes.map(([language, width, height]) => ({ ...scene(looks.map((entry) => captionOf(entry, language, width / height)), width, height, 3), preview: true, hits: 540 }));
  // Seven looks share a picture, in Arabic and in English by turns.
  const rows = 7;
  const pictures = Array.from({ length: Math.ceil(looks.length / rows) }, (_, page) => looks.slice(page * rows, (page + 1) * rows).map((entry, row) => {
    const cue = captionOf(entry, (page + row) % 2 ? 'ar' : 'en', 1);
    const shorter = cue.text.split(' ').slice(0, 5).join(' ');
    return { ...cue, text: shorter, words: spoken(shorter), appearance: { ...cue.appearance, layout: { ...cue.appearance.layout, scale: cue.appearance.layout.scale * 0.8, x: 50, y: (row + 0.5) * 100 / rows, alignment: 5 } } };
  }));
  const files = await exports([...places, ...pictures.flatMap((captions) => [{ ...scene(captions, 540, 960, 1), still: true }, { ...scene(captions, 540, 960, 1), preview: true }])]);

  const outside = [];
  for (const [shape, [language, width, height]] of shapes.entries()) {
    const { boxes } = JSON.parse(await fs.readFile(`${files[shape]}.json`, 'utf8'));
    assert.equal(boxes.length, looks.length);
    const free = height > width ? { left: 0.03, right: 0.94, top: 0.056, bottom: 0.833 } : { left: 0.03, right: 0.97, top: 0.03, bottom: 0.975 };
    boxes.forEach(([left, top, right, bottom], index) => {
      if (left / width < free.left || right / width > free.right || top / height < free.top || bottom / height > free.bottom) outside.push(`${looks[index][0]} ${language} ${width}: ${[left / width, top / height, right / width, bottom / height].map((part) => part.toFixed(2))}`);
    });
  }
  assert.deepEqual(outside, []);

  const pixels = (file) => encode(['-i', file, '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1']);
  const different = [];
  for (const [page, captions] of pictures.entries()) {
    const [still, seen] = await Promise.all(files.slice(shapes.length + page * 2, shapes.length + page * 2 + 2).map(pixels));
    captions.forEach(({ name }, row) => {
      let [off, ink] = [0, 0];
      for (let at = Math.round(row * 960 / rows) * 540 * 3; at < Math.round((row + 1) * 960 / rows) * 540 * 3; at += 3) {
        if (Math.max(Math.abs(still[at] - seen[at]), Math.abs(still[at + 1] - seen[at + 1]), Math.abs(still[at + 2] - seen[at + 2])) > 60) off++;
        if (Math.abs(still[at] - 0x3c) + Math.abs(still[at + 1] - 0x78) + Math.abs(still[at + 2] - 0xa0) > 30) ink++;
      }
      // Turned letters full of small dots have many soft edges.
      if (ink < 300 || off / ink > (name === 'dots' ? 0.1 : 0.06)) different.push(`${name}: ${ink} pixels, ${(off / Math.max(1, ink) * 100).toFixed(1)}% different`);
    });
  }
  assert.deepEqual(different, []);
});
