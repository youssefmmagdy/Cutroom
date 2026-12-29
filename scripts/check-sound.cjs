// Plays a project in the hidden app, records what the preview sends to the speakers (which stay silent), and writes it down.
// node scripts/look.cjs scripts/check-sound.cjs project=<file> out=<file.f32> [until=<seconds>] [loud=on]
// The file holds 48000 samples a second, left and right in turn, from the start of the timeline. test/preview-sound.test.cjs compares it with the export.
const fs = require('node:fs');
const path = require('node:path');

module.exports = async ({ js, until, wait, open, window, options }) => {
  // The mixer of the preview is opened with the first clip. Everything that goes to its speakers is recorded with its time.
  await js(`localStorage.setItem('preview-loudness', ${JSON.stringify(options.loud === 'on' ? 'on' : 'off')}); localStorage.setItem('scrub-sound', 'off');`);
  await window.webContents.reload();
  await wait(1500);
  await js(`
    const connect = AudioNode.prototype.connect;
    window.heard = { parts: [], rate: 0 };
    AudioNode.prototype.connect = function (to, ...rest) {
      if (to instanceof AudioDestinationNode && !(this instanceof ScriptProcessorNode)) {
        const context = this.context;
        const recorder = context.createScriptProcessor(4096, 2, 2);
        heard.rate = context.sampleRate;
        recorder.onaudioprocess = ({ inputBuffer, playbackTime }) => { if (heard.on) heard.parts.push([context.currentTime, inputBuffer.getChannelData(0).slice(), inputBuffer.getChannelData(1).slice()]); };
        connect.call(this, recorder);
        connect.call(recorder, to);
      }
      return connect.call(this, to, ...rest);
    };`);
  await open(path.resolve(options.project));
  // Finished sounds of clips and rows are made in the background.
  await wait(Number(options.ready ?? 2500));
  const length = Number(options.until ?? 6);
  await js(`document.getElementById('playhead'); document.activeElement?.blur(); heard.on = true; document.getElementById('play').click();`);
  await wait(length * 1000 + 600);
  await js(`heard.on = false; if (document.getElementById('play').title.startsWith('Pause')) document.getElementById('play').click();`);
  const { rate, count } = await js(`
    const all = heard.parts.flatMap(([, left, right]) => [[left, right]]);
    const flat = new Float32Array(all.reduce((sum, [left]) => sum + left.length * 2, 0));
    let at = 0;
    for (const [left, right] of all) for (let index = 0; index < left.length; index++) { flat[at++] = left[index]; flat[at++] = right[index]; }
    window.flat = new Uint8Array(flat.buffer);
    return { rate: heard.rate, count: window.flat.length };`);
  const parts = [];
  for (let from = 0; from < count; from += 1 << 20) parts.push(Buffer.from(await js(`let text = ''; for (const value of window.flat.subarray(${from}, ${from + (1 << 20)})) text += String.fromCharCode(value); return btoa(text);`), 'base64'));
  fs.writeFileSync(options.out, Buffer.concat(parts));
  console.log(`recorded ${(count / 8 / rate).toFixed(2)} seconds at ${rate}`);
};
