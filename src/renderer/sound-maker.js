// The form that makes a sound from a description with ElevenLabs. It asks for a key first, and says what a sound costs before the button is pressed.
const perMinute = 0.12;

export function createSoundMaker({ bridge, flash, message, made, add }) {
  const $ = (id) => document.getElementById(id);
  let ending = null;
  let latest;
  let busy = false;
  const seconds = () => $('maker-seconds').valueAsNumber;

  function paint() {
    $('maker-key-form').hidden = Boolean(ending);
    $('maker-form').hidden = !ending;
    $('maker-key-ending').textContent = ending ? `Your key ends in ${ending}.` : '';
    const length = seconds();
    const valid = length >= 0.5 && length <= 30;
    const cents = Math.round(length / 60 * perMinute * 1000) / 10;
    $('maker-cost').textContent = valid ? `This costs ${cents < 1 ? 'less than 1 cent' : `about ${Math.ceil(cents)} cent${cents > 1 ? 's' : ''}`} (US$0.12 a minute), paid from your ElevenLabs account.` : 'Choose a length from 0.5 to 30 seconds.';
    $('maker-make').disabled = busy || !valid || !$('maker-text').value.trim();
    $('maker-make').textContent = busy ? 'Making the sound…' : 'Make the sound';
    $('maker-result').hidden = !latest || busy;
  }

  async function refresh() {
    try { ending = await bridge.soundMaker('status'); } catch { ending = null; }
    paint();
  }

  $('sound-maker').addEventListener('toggle', () => { if ($('sound-maker').open) refresh(); });
  for (const id of ['maker-text', 'maker-seconds']) $(id).addEventListener('input', paint);
  $('maker-get-key').addEventListener('click', () => bridge.soundMaker('page'));
  $('maker-key-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const field = $('maker-key');
    $('maker-key-save').disabled = true;
    $('maker-key-problem').textContent = '';
    try {
      ending = await bridge.soundMaker('key', field.value);
      field.value = '';
      paint();
      $('maker-text').focus();
    } catch (error) { $('maker-key-problem').textContent = message(error); }
    $('maker-key-save').disabled = false;
  });
  $('maker-forget').addEventListener('click', async () => {
    try { ending = await bridge.soundMaker('forget'); } catch (error) { flash(message(error), true); }
    paint();
  });
  $('maker-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    if (busy) return;
    busy = true;
    $('maker-problem').textContent = '';
    paint();
    try {
      const { key, sounds } = await bridge.soundMaker('make', { text: $('maker-text').value, seconds: seconds(), loop: $('maker-loop').checked });
      latest = key;
      made(sounds);
      flash('The sound is ready. It is kept in Your sounds.');
    } catch (error) { $('maker-problem').textContent = message(error); }
    busy = false;
    paint();
  });
  let player;
  $('maker-listen').addEventListener('click', () => {
    player?.pause();
    player = new Audio(`cutroom://sounds/mine/${latest}`);
    player.volume = 0.7;
    player.play().catch(() => {});
  });
  $('maker-add').addEventListener('click', () => { player?.pause(); add(`mine-${latest}`); });
  paint();
}
