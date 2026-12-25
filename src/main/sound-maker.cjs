// Makes a sound from a description with ElevenLabs. Optional: it works only with a key of the user's own, and only when they press the button.
const fs = require('node:fs/promises');
const path = require('node:path');
const { looksLikeKey } = require('./chat-common.cjs');

const service = 'https://api.elevenlabs.io';
const longestText = 450;
const largest = 30_000_000;

const problems = {
  invalid_api_key: 'ElevenLabs does not accept this key. Copy it again, or make a new one.',
  missing_api_key: 'ElevenLabs does not accept this key. Copy it again, or make a new one.',
  missing_permissions: 'This key may not make sound effects. Give it that permission on the ElevenLabs website, or make a new key.',
  insufficient_permissions: 'This key may not make sound effects. Give it that permission on the ElevenLabs website, or make a new key.',
  insufficient_credits: 'Your ElevenLabs account or this key has no credits left.',
  quota_exceeded: 'Your ElevenLabs account or this key has no credits left.',
  feature_not_available: 'Your ElevenLabs plan does not include sound effects through a key.',
  subscription_required: 'Your ElevenLabs plan does not include sound effects through a key.',
  text_too_long: 'This description is too long for ElevenLabs. Make it shorter.'
};

// ElevenLabs names the problem in one of three ways.
async function refusal(response) {
  let detail;
  try { detail = (await response.json()).detail; } catch {}
  const codes = [detail?.code, detail?.status].filter((code) => typeof code === 'string');
  const said = typeof detail === 'string' ? detail : Array.isArray(detail) ? detail[0]?.msg : detail?.message;
  return { status: response.status, codes, said: typeof said === 'string' ? said.slice(0, 200) : '' };
}

function explain({ status, codes, said }) {
  const known = codes.find((code) => Object.hasOwn(problems, code));
  if (known) return problems[known];
  if (status === 401) return problems.invalid_api_key;
  if (status === 402) return problems.insufficient_credits;
  if (status === 429) return 'ElevenLabs is busy, or you asked too often. Wait a moment, then try again.';
  if (status >= 500) return 'ElevenLabs has a problem right now. Try again later.';
  return said ? `ElevenLabs says: ${said}` : 'ElevenLabs could not make this sound. Describe it another way.';
}

// A file name out of the description, so the sound can be found again.
function nameOf(text) {
  const name = text.replace(/[\u0000-\u001f<>:"/\\|?*]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60).replace(/[. ]+$/, '');
  return !name || /^(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/i.test(name) ? `Sound ${name}`.trim() : name;
}

function createSoundMaker({ fetch, url = service, key }) {
  // Looks at the account, which costs nothing. A key made only for sound effects may not see it, and that is fine.
  async function checkKey(value) {
    if (/^sk-/.test(value) || !looksLikeKey(value)) throw new Error('This is not an ElevenLabs key. Copy it from the ElevenLabs website.');
    let response;
    try { response = await fetch(`${url}/v1/user`, { headers: { 'xi-api-key': value }, redirect: 'error', signal: AbortSignal.timeout(20000) }); }
    catch { throw new Error('Cutroom cannot reach ElevenLabs. Check your internet connection.'); }
    if (response.ok) return;
    const why = await refusal(response);
    if (why.codes.some((code) => code === 'missing_permissions' || code === 'insufficient_permissions')) return;
    throw new Error(explain(why));
  }

  // Never asks twice on its own, because every sound costs money.
  async function make({ text, seconds, loop }, folder) {
    const words = String(text ?? '').replace(/\s+/g, ' ').trim();
    if (!words) throw new Error('Describe the sound first.');
    if (words.length > longestText) throw new Error(`Describe the sound in up to ${longestText} characters.`);
    if (!Number.isFinite(seconds) || seconds < 0.5 || seconds > 30) throw new Error('Choose a length from 0.5 to 30 seconds.');
    const value = await key().catch(() => { throw new Error('Add your ElevenLabs key first.'); });
    let response;
    let sound;
    try {
      response = await fetch(`${url}/v1/sound-generation?output_format=mp3_44100_128`, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(120000),
        headers: { 'xi-api-key': value, 'content-type': 'application/json' },
        body: JSON.stringify({ text: words, duration_seconds: seconds, model_id: 'eleven_text_to_sound_v3', ...(loop && { loop: true }) }) });
      if (response.ok) sound = Buffer.from(await response.arrayBuffer());
    } catch { throw new Error('The connection to ElevenLabs broke off. If it had already begun, your account may show the cost.'); }
    if (!sound) throw new Error(explain(await refusal(response)));
    if (!sound.length || sound.length > largest) throw new Error('ElevenLabs sent no sound. Look at your account before you try again.');
    const file = path.join(folder, `${nameOf(words)}.mp3`);
    await fs.writeFile(file, sound);
    return file;
  }

  return { checkKey, make };
}

module.exports = { createSoundMaker, nameOf };
