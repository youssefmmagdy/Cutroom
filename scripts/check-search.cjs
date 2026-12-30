// The search for everything in the real window: what comes first, why something is gray, that a found setting is in view, and how fast it is.
// node scripts/look.cjs scripts/check-search.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bigProject } = require('./check-speed.cjs');

// What people type, and what has to come first: names from here and from other editors, mistakes, and Arabic with and without hamza and article.
const searches = `split=command:split|razor=command:split|cut clip=command:split|splti=command:split|freeze frame=command:freeze|frezze=command:freeze|ripple delete=command:close-gap|nest=command:compound|undo=command:undo
speed ramp=tab:video:Speed|chroma key=setting:cutout-settings:Remove|green screen=setting:cutout-settings:Remove|greenscreen=setting:cutout-settings:Remove|crop=menu:crop|reverse=menu:reverse|stabilize=setting:improve-settings:Stabilize
warp stabilizer=setting:improve-settings:Stabilize|remove background=menu:tool:cutout|auto captions=captions:auto|subtitles=captions:auto|subtitels=captions:auto|lut=setting:color-settings:LUT|j cut=window:drag-tool|multicam=command:cameras
white balance=setting:color-settings:Pick something white or gray|exposure=setting:color-settings:Light|vignette=effects:vignette|saturation=setting:color-settings:Saturation|satuartion=setting:color-settings:Saturation|contrast=setting:color-settings:Contrast
ducking=setting:clip-audio-settings:Lower under speech|denoise audio=setting:clip-audio-settings:Enhance voice|equalizer=setting:clip-audio-settings:Equalizer|volume=setting:clip-audio-settings:Volume|normalize=setting:clip-audio-settings:Normalize loudness
voiceover=command:record|scene detection=menu:shots|opacity=setting:picture-settings:Opacity|blend mode=setting:picture-settings:Mode|motion tracking=setting:tracking-settings:Motion tracking|cross dissolve=transitions:dissolve|fade to black=effects:fadeOut|glitch=effects:glitch
black and white=filters:mono|export=window:export|render=window:export|thumbnail=window:save-cover|earlier versions=project:versions|shortcuts=command:shortcuts|transitions=library:transitions|trasitions=library:transitions|add text=text:text|title=text:text|remove silence=library:talk
split screen=library:layouts|fps=setting:canvas-settings:Frame rate|vertical=canvas:portrait|tiktok=canvas:portrait|optical flow=menu:tool:smooth|nasheed=audio:halal|text to speech=audio:speech|voice over=command:record|screen recorder=command:record-screen|record screen=command:record-screen|webcam=command:record-screen|new sequence=project:timeline|auto reframe=menu:tool:keep|copy for reels=timelines:portrait|marker list=markers:list|new bin=media:folder|unused media=media:unused|تسجيل الشاشة=command:record-screen
قص=command:split|تقسيم=command:split|التقسيم=command:split|ترجمه=captions:auto|ترجمة=captions:auto|إزالة الخلفية=menu:tool:cutout|ازاله الخلفيه=menu:tool:cutout|سرعة=setting:speed-settings:Speed|السرعه=setting:speed-settings:Speed
تراجع=command:undo|تصدير=window:export|انتقالات=library:transitions|الانتقالات=library:transitions|فلاتر=library:filters|كروما=setting:cutout-settings:Remove|تثبيت الفيديو=setting:improve-settings:Stabilize|عكس الفيديو=menu:reverse|تسجيل صوت=command:record
نص=text:text|أناشيد=audio:halal|اناشيد=audio:halal|تشبع=setting:color-settings:Saturation|طولي=canvas:portrait|حذف الصمت=library:talk`.split(/[|\n]/).map((line) => line.split('='));

module.exports = async ({ js, open, key, wait, until, data, window, options, shot }) => {
  const file = path.join(data, 'search.cutroom');
  const made = bigProject({ clips: 40, captions: 60, name: 'Search' });
  made.position = 1;
  made.project.markers = [{ time: 6, name: 'The second part' }, { time: 9 }];
  made.project.captions[20].text = 'So this is the purple elephant';
  const layer = (kind, preset) => ({ id: preset === 'mono' ? 'f1' : 'e1', kind, name: kind, clips: [{ id: preset === 'mono' ? 'f2' : 'e2', preset, start: 10, in: 0, out: 6, intensity: 1 }] });
  made.project.tracks.unshift(layer('filter', 'mono'), layer('effect', 'glitch'));
  fs.writeFileSync(file, JSON.stringify(made));

  const type = async (words) => { await js(`const field = document.getElementById('search-words'); field.focus(); field.select();`); if (words) await window.webContents.insertText(words); else key('Delete'); await wait(30); };
  // Right after the start the app still gets ready and takes no keys.
  const begin = async () => { for (let turn = 0; turn < 20; turn++) { key('k', ['control']); await wait(150); if (await js(`return document.getElementById('command-search').open`)) return; } throw new Error('Ctrl+K opens nothing.'); };
  const first = () => js(`const row = document.querySelector('.search-row[aria-selected=true]'); return row && { id: row.dataset.id, gray: row.ariaDisabled === 'true', why: row.querySelector('small').textContent, name: row.querySelector('.search-name').textContent }`);
  const active = () => js(`return document.activeElement?.id || document.activeElement?.tagName`);

  // Without a project it finds the projects, and everything else says what is missing.
  await begin();
  await type('split');
  assert.deepEqual(await first(), { id: 'command:split', gray: true, why: 'Open a project first.', name: 'Split at the playhead' });
  key('Escape');
  await until(`!document.getElementById('command-search').open`);

  await open(file);
  // How long the first opening and every letter take, with the list on the page.
  const opening = await js(`const from = performance.now(); document.getElementById('search-open').click(); document.getElementById('command-search').offsetHeight; return performance.now() - from;`);
  const times = JSON.parse(await js(`const field = document.getElementById('search-words'); const times = [];
    for (const words of ['s', 'sp', 'spe', 'speed', 'speed r', 'x', 'xq', 'xqzt', 'color', 'trnsition', 'ق', 'قص', 'red text', 'the']) { const from = performance.now(); field.value = words; field.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('.search-list').offsetHeight; times.push([words, Math.round(performance.now() - from)]); await new Promise(requestAnimationFrame); }
    return JSON.stringify(times);`));
  console.log('opening', Math.round(opening), 'ms; letters', JSON.stringify(times));
  key('Escape');
  await wait(100);
  const again = await js(`const from = performance.now(); document.getElementById('search-open').click(); document.getElementById('command-search').offsetHeight; return performance.now() - from;`);
  console.log('opening again', Math.round(again), 'ms');
  // The processor may be busy with other things, so the test allows more than a quiet computer needs.
  const usual = times.map(([, time]) => time).sort((a, b) => a - b)[times.length >> 1];
  assert.ok(opening < 600 && again < 400 && usual < 100, 'It is slow.');

  const wrong = [];
  if (options.part !== 'settings') for (const [words, id] of searches) {
    await type(words);
    const found = await first();
    if (found?.id !== id) wrong.push(`${words}: ${found?.id} and not ${id}, which is number ${await js(`return [...document.querySelectorAll('.search-row')].findIndex((row) => row.dataset.id === ${JSON.stringify(id)})`)}`);
  }
  if (options.part !== 'settings') console.log(`${searches.length} searches, ${wrong.length} wrong`);
  assert.deepEqual(wrong, []);

  // Words that were said: the playhead goes there.
  await type('purple elephant');
  assert.match((await first()).name, /purple elephant/);
  key('Enter');
  await until(`!document.getElementById('command-search').open`);
  const at = made.project.captions[20].start;
  const clock = await js(`return document.getElementById('current-time').textContent`);
  const [hours, minutes, seconds, frames] = clock.split(':').length === 4 ? clock.split(':').map(Number) : [0, ...clock.split(':').map(Number)];
  assert.ok(Math.abs(hours * 3600 + minutes * 60 + seconds + frames / 30 - at) < 0.1, `${clock} is not ${at}`);
  assert.ok(await js(`const box = document.querySelector('.playhead')?.getBoundingClientRect(); return !box || box.left > 0 && box.left < innerWidth`));

  // Keys: down, up around the end, Escape, and the focus back in the text field where the caret was.
  await js(`document.getElementById('project-button').focus()`);
  await begin();
  await type('zoom');
  key('Down'); await wait(40);
  assert.equal(await js(`return document.querySelector('.search-row[aria-selected=true]').dataset.at`), '1');
  key('Up'); key('Up'); await wait(40);
  assert.equal(await js(`return Number(document.querySelector('.search-row[aria-selected=true]').dataset.at) === document.querySelectorAll('.search-row').length - 1`), true);
  key('Escape'); await wait(80);
  assert.equal(await active(), 'project-button');

  if (options.part === 'words') {
    // From the middle of a text, the caret stands there again afterwards.
    await js(`document.querySelector('[data-library=captions]').click(); [...document.querySelectorAll('.library-card')].find((card) => card.textContent.includes('Appearance')).click(); document.getElementById('caption-text-mode').click(); document.querySelector('#caption-list button').click(); `);
    await wait(500);
    await js(`const words = document.getElementById("caption-text"); words.focus(); words.setSelectionRange(3, 5)`);
    await begin();
    await type('zoom');
    key('Escape');
    await until(`!document.getElementById('command-search').open`);
    await wait(80);
    assert.deepEqual(JSON.parse(await js(`const { id, selectionStart, selectionEnd } = document.activeElement; return JSON.stringify([id, selectionStart, selectionEnd])`)), ['caption-text', 3, 5]);
    // Every other name leads to its thing, so none is left behind when something gets a new id.
    const lost = JSON.parse(await js(`const { otherNames } = await import('./other-names.js'); document.getElementById('search-open').click(); const field = document.getElementById('search-words'); const lost = [];
      for (const [id, names] of Object.entries(otherNames)) for (const name of [names[0], names.at(-1)]) { field.value = name; field.dispatchEvent(new Event('input', { bubbles: true })); if (!document.querySelector('.search-row[data-id=' + CSS.escape(id) + ']')) lost.push(id + ' = ' + name); }
      document.getElementById('command-search').close(); return JSON.stringify(lost)`));
    assert.deepEqual(lost, []);
    return;
  }

  // Every setting that can be used is really in view, for each kind of item.
  console.log('settings');
  const chosenKinds = (options.kinds ?? 'video,audio,title,filter,effect').split(',');
  const tracks = Object.fromEntries(chosenKinds.map((kind) => [kind, made.project.tracks.find((track) => track.kind === kind && track.clips.length)]));
  let seen = 0;
  const hidden = [];
  for (const [kind, track] of Object.entries(tracks)) {
    if (!track) { console.log(`no ${kind} in the project`); continue; }
    const result = JSON.parse(await js(`
      const { readSettings } = await import('./setting-list.js');
      const field = document.getElementById('search-words');
      const dialog = document.getElementById('command-search');
      const chip = (sort) => document.querySelector('[data-sort="' + sort + '"]').click();
      const frame = () => new Promise(requestAnimationFrame);
      const start = () => { document.getElementById('search-open').click(); };
      const write = (words) => { field.value = words; field.dispatchEvent(new Event('input', { bubbles: true })); };
      const clip = ${JSON.stringify(track.clips[0].id)};
      const time = ${track.clips[0].start ?? 0};
      document.getElementById('current-time').click();
      const typed = document.querySelector('.monitor-time input');
      if (typed) { typed.value = String(time + 0.2); typed.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); }
      await frame(); await frame();
      const chosen = () => document.querySelector('.timeline-clip.selected[data-clip="' + clip + '"]');
      for (let tries = 0; tries < 5 && !chosen(); tries++) {
        const element = document.querySelector('.timeline-clip[data-clip="' + clip + '"]');
        const box = element?.getBoundingClientRect();
        for (const type of box ? ['pointerdown', 'pointerup', 'click'] : []) element.dispatchEvent(new PointerEvent(type, { bubbles: true, button: 0, clientX: box.left + 12, clientY: box.top + 12, pointerId: 1 }));
        for (let turn = 0; turn < 20; turn++) await frame();
      }
      if (!chosen()) return JSON.stringify({ problem: 'The clip was not chosen' });
      const tabs = [...document.querySelectorAll('#inspector-tabs button')].map(({ textContent }) => textContent).join();
      const names = new Map();
      for (const section of [...document.querySelectorAll('#inspector-content > :not([hidden], .missing-source)'), ...${kind === 'video'} ? [document.getElementById('canvas-settings'), document.getElementById('mixer'), document.getElementById('caption-appearance')] : []]) for (const entry of readSettings(section, { where: '' })) if (entry.kind === 'setting') names.set(entry.id, entry);
      const bad = [];
      let good = 0, gray = 0;
      for (const [id, { name, element }] of names) {
        start(); write(name); chip('setting');
        const row = document.querySelector('.search-row[data-id=' + CSS.escape(id) + ']');
        if (!row) { bad.push(id + ' is not found'); dialog.close(); continue; }
        if (row.ariaDisabled === 'true') { if (!row.querySelector('small').textContent.endsWith('.')) bad.push(id + ' has no reason'); gray++; dialog.close(); continue; }
        row.click();
        await frame();
        const target = element.isConnected ? element : undefined;
        const box = (target?.closest('label') ?? target)?.getBoundingClientRect();
        const middle = box && [box.left + Math.min(8, box.width / 2), box.top + box.height / 2];
        const top = box?.height && document.elementFromPoint(...middle);
        if (!top || !(target.contains(top) || top.contains(target) || top.closest('.pointed'))) bad.push(id + ' is not in view');
        else good++;
        if (dialog.open) { bad.push(id + ' left the search open'); dialog.close(); }
      }
      return JSON.stringify({ tabs, good, gray, bad });`));
    console.log(kind, JSON.stringify({ ...result, bad: result.bad?.length }), (result.bad ?? [result.problem]).slice(0, 12).join('; '));
    seen += result.good ?? 0;
    hidden.push(...result.bad ?? [result.problem]);
  }
  assert.deepEqual(hidden, []);
  assert.ok(seen > 100 || options.kinds, `${seen} settings`);
};
