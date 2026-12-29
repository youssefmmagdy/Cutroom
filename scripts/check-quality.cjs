// The quality of the preview: smaller only while playing, every look as strong as in full, and an export that knows nothing of it.
// node scripts/look.cjs scripts/check-quality.cjs [only=looks|playing|export]
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { bigProject } = require('./check-speed.cjs');

module.exports = async ({ js, open, wait, until, data, options, root }) => {
  const passed = (name) => console.log('ok', name);
  const wants = (part) => !options.only || options.only === part;
  const made = bigProject({ clips: 6, captions: 3, name: 'Quality' });
  made.position = 0;
  const main = made.project.tracks.find(({ id }) => id === 'main').clips;
  main[0].color = { brightness: 1.1, contrast: 1.1, saturation: 1.2, warmth: 0.2, sharpen: 0.8, grain: 0.5, vignette: 0.5 };
  made.project.tracks.unshift({ id: randomUUID(), kind: 'effect', name: 'Effects', locked: false, hidden: false, muted: false, clips: [{ id: randomUUID(), start: 4, in: 0, out: 4, preset: 'blur', intensity: 0.4 }] });
  const file = path.join(data, 'quality.cutroom');
  fs.writeFileSync(file, JSON.stringify(made));
  await open(file);
  const choose = (value) => js(`const list = document.getElementById('preview-quality'); list.value = '${value}'; list.dispatchEvent(new Event('change'));`);
  const width = () => js(`return document.getElementById('video').width`);

  if (wants('looks')) {
    // The same picture with one look at a time, painted at each size and then compared at the size of the smallest.
    for (const height of [900, 480]) {
      const found = JSON.parse(await js(`
        const { createPainter } = await import('./picture-painter.js');
        const [w, h] = [${height} * 16 / 9, ${height}].map(Math.round); const small = [w >> 2, h >> 2];
        const image = Object.assign(document.createElement('canvas'), { width: w, height: h });
        const pen = image.getContext('2d');
        const sky = pen.createLinearGradient(0, 0, w, h); sky.addColorStop(0, '#5577aa'); sky.addColorStop(1, '#c09060');
        pen.fillStyle = sky; pen.fillRect(0, 0, w, h);
        for (let i = 0; i < 60; i++) { pen.fillStyle = 'hsl(' + i * 47 + ' 50% ' + (25 + i * 7 % 50) + '%)'; pen.fillRect(i * 263 % w, i * 149 % h, 30 + i * 13 % 120, 20 + i * 29 % 90); }
        const assets = new Map([['a', { id: 'a', width: w, height: h, kind: 'image', duration: 10, fps: 30 }]]);
        const clip = (more) => ({ clip: { id: 'c', assetId: 'a', in: 0, out: 10, ...more }, track: { id: 'main', kind: 'video' }, start: 0, end: 10 });
        const layer = (preset) => [{ clip: { id: 'e', in: 0, out: 10, preset, intensity: 0.5 }, track: { id: 'e', kind: 'effect' }, start: 0, end: 10 }, clip({})];
        const color = (more) => [clip({ color: { brightness: 1, contrast: 1, saturation: 1, warmth: 0, light: 1, tint: 0, highlights: 0, shadows: 0, fade: 0, sharpen: 0, vignette: 0, grain: 0, ...more } })];
        const tiny = { scale: 0.6, x: 0, y: 0, angle: 0, opacity: 1 };
        const looks = { colors: color({ contrast: 1.3, warmth: 0.5, shadows: 0.5 }), 'dark edges': color({ vignette: 0.8 }), grain: color({ grain: 1 }), sharpening: color({ sharpen: 1 }), blur: layer('blur'), tape: layer('vhs'),
          outline: [clip({ transform: tiny, outline: { kind: 'line', color: '#ffffff', size: 0.6 } })], glow: [clip({ transform: tiny, outline: { kind: 'glow', color: '#ffffff', size: 0.6 } })] };
        const sheet = Object.assign(document.createElement('canvas'), { width: small[0], height: small[1] }).getContext('2d', { willReadFrequently: true });
        const pixels = (visible, part) => {
          const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(w * part), height: Math.round(h * part) });
          createPainter(canvas)({ visible, position: 1, assets, width: w, height: h, part, pictureOf: (entry) => entry.clip.assetId && { image, width: w, height: h }, sourceTime: () => 1 });
          // Halved step by step, so that every point counts.
          let from = canvas;
          while (from.width > small[0]) { const half = Object.assign(document.createElement('canvas'), { width: from.width / 2, height: from.height / 2 }); half.getContext('2d').drawImage(from, 0, 0, half.width, half.height); from = half; }
          sheet.drawImage(from, 0, 0, ...small);
          return sheet.getImageData(0, 0, ...small).data;
        };
        const size = (one, other) => Math.sqrt(one.reduce((sum, value, i) => sum + (value - other[i]) ** 2, 0) / one.length);
        const bare = Object.fromEntries(['outline', 'glow'].map((name) => [name, [clip({ transform: tiny })]]));
        return JSON.stringify(Object.entries(looks).map(([name, visible]) => [name, ...[1, 0.5, 0.25].map((part) => size(pixels(visible, part), pixels(bare[name] ?? [clip({})], part)))]));`));
      for (const [name, ...force] of found) console.log(String(height), name.padEnd(12), force.map((value) => value.toFixed(2)).join('  '));
      for (const [name, full, half, quarter] of found) {
        assert.ok(full > 0.5, `${name} does nothing`);
        for (const [size, value] of Object.entries({ half, quarter })) assert.ok(Math.abs(value / full - 1) < 0.3, `${name} at ${size} of ${height}: ${value} and not ${full}`);
      }
    }
    passed('every look is as strong at each quality');
  }

  if (wants('playing')) {
    const full = await width();
    for (const [name, part] of [['half', 0.5], ['quarter', 0.25], ['full', 1]]) {
      await choose(name);
      assert.equal(await width(), full, 'a still picture is always full');
      await js(`document.getElementById('play').click()`);
      await until(`document.getElementById('video').width === ${Math.round(full * part)}`, 8000);
      await wait(300);
      assert.equal(await js(`document.getElementById('play').click(); return document.getElementById('video').width`), full);
      await wait(250);
      assert.equal(await width(), full);
    }
    assert.equal(await js(`return localStorage.getItem('preview-quality')`), 'full');
    passed('smaller while playing, full as soon as it stops');
  }

  if (wants('export')) {
    const output = path.join(data, 'Quality.mp4');
    const sums = [];
    for (const name of ['full', 'half', 'quarter']) {
      await choose(name);
      // While it plays, when the preview is small.
      await js(`document.getElementById('play').click()`);
      await wait(300);
      const id = await js(`const { id } = await window.cutroom.export(JSON.parse(${JSON.stringify(JSON.stringify(made.project))}), { format: 'mp4', height: 360, fps: 30, quality: 'high', captions: true }); return id`);
      let item;
      while (!item || ['waiting', 'running'].includes(item.state)) { await wait(300); item = (JSON.parse(await js(`return JSON.stringify(await window.cutroom.exports('list'))`))).find((one) => one.id === id); }
      assert.equal(item.state, 'done', item.error);
      await js(`const play = document.getElementById('play'); if (document.getElementById('video').width) play.click();`);
      sums.push(execFileSync(path.join(root, 'vendor/ffmpeg/ffmpeg.exe'), ['-v', 'error', '-i', output, '-f', 'md5', '-'], { windowsHide: true }).toString().trim());
      fs.rmSync(output);
      await wait(300);
    }
    assert.equal(new Set(sums).size, 1, sums.join(' '));
    passed(`an export is the same with each quality: ${sums[0]}`);
  }
};
