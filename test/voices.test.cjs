const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const media = require('../src/main/media.cjs');
const { soundVariant, voiceChoices, voiceEffects } = require('../src/renderer/voice-effects.js');
const { measureVoices } = require('../scripts/measure-voices.cjs');

test('every voice has a name, a heading and an id that can stand in a file name', () => {
  assert.ok(voiceChoices.length >= 50);
  assert.deepEqual(voiceChoices.map(([id]) => id).sort(), Object.keys(voiceEffects).sort());
  assert.deepEqual([...new Set(voiceChoices.map(([, , group]) => group))], ['Studio', 'Characters', 'Places', 'Devices']);
  assert.equal(new Set(voiceChoices.map(([, name]) => name)).size, voiceChoices.length);
  for (const id of Object.keys(voiceEffects)) {
    assert.match(id, /^[a-z]+$/);
    assert.ok(!['clean', 'level', 'roweven'].includes(id));
    assert.equal(soundVariant({ voiceEffect: id }), id);
  }
});

test('every voice keeps the length and the moment of the words, stays under full volume and differs from the others', async (t) => {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'cutroom-voices-test-'));
  t.after(() => fs.rm(folder, { recursive: true, force: true }));
  const file = path.join(folder, 'speech.wav');
  // Something like speech: syllables of a voice that goes up and down, with changing vowels, and hisses between them. As loud as a file can be.
  const voice = "(mod(t*(120+25*sin(2*PI*0.4*t)),1)*2-1)*pow(max(0,sin(2*PI*1.7*t)),0.6)*gt(t,0.3)*lt(t,3.6)";
  const made = spawnSync(media.ffmpeg, ['-v', 'error', '-f', 'lavfi', '-i', `aevalsrc='${voice}':s=48000:d=4`, '-f', 'lavfi', '-i', "aevalsrc='(random(0)*2-1)*pow(max(0,sin(2*PI*1.7*t+PI)),8)*gt(t,0.3)*lt(t,3.6)':s=48000:d=4",
    '-filter_complex', '[0]asplit=3[a][b][c];[a]bandpass=f=600:w=300[x];[b]bandpass=f=1500:w=350,tremolo=f=0.9:d=0.8[y];[c]lowpass=f=260,volume=0.5[z];[1]highpass=f=5000,volume=0.25[s];[x][y][z][s]amix=inputs=4:normalize=0,volume=3,alimiter=limit=0.97', file]);
  assert.equal(made.status, 0, String(made.stderr));
  const voices = await measureVoices(file);
  assert.equal(voices.length, voiceChoices.length);
  for (const [name, { longer, delay, peak, loud, first, near }] of voices) {
    assert.ok(Math.abs(longer) <= 20, `${name} is ${longer} ms longer`);
    // Lips look right up to about 40 ms. "Giant" is as old projects have it.
    assert.ok(Math.abs(delay) <= (name === 'giant' ? 30 : 22), `${name} comes ${delay} ms late`);
    assert.ok(peak <= 0.95, `${name} reaches ${peak}`);
    assert.ok(loud > -18 && loud < 12, `${name} is ${loud} dB louder`);
    assert.ok(first < 0.02, `${name} begins with a click of ${first}`);
    assert.ok(near[1] > 1.2, `${name} and ${near[0]} are only ${near[1]} dB apart`);
  }
});
