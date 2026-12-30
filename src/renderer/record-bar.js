// The small bar while a recording runs. It only shows what the recorder says and passes the clicks on.
const $ = (id) => document.getElementById(id);
const clock = (time) => { const all = Math.floor(time); const [h, m, s] = [Math.floor(all / 3600), Math.floor(all / 60) % 60, String(all % 60).padStart(2, '0')]; return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`; };
let sure;

window.recorderBar.onState(({ phase, time, level, left, key, note }) => {
  document.body.dataset.phase = phase;
  $('time').textContent = phase === 'countdown' ? left : clock(time);
  $('level').firstElementChild.style.transform = `scaleY(${phase === 'running' ? Math.min(1, Math.sqrt(level)) : 0})`;
  $('note').textContent = note ?? (phase === 'countdown' ? 'Starts in a moment' : phase === 'paused' ? 'Paused' : phase === 'saving' ? 'Saving…' : key ? `Stop with ${key}` : '');
  $('pause').textContent = phase === 'paused' ? 'Go on' : 'Pause';
  $('pause').disabled = !['running', 'paused'].includes(phase);
  $('stop').disabled = $('discard').disabled = phase === 'saving';
});

$('pause').addEventListener('click', () => window.recorderBar.send('pause'));
$('stop').addEventListener('click', () => window.recorderBar.send('stop'));
// A recording cannot be brought back, so this takes a second click.
$('discard').addEventListener('click', () => {
  if (sure) { window.recorderBar.send('discard'); return; }
  $('discard').textContent = 'Really?';
  $('discard').classList.add('sure');
  sure = setTimeout(() => { sure = undefined; $('discard').textContent = 'Discard'; $('discard').classList.remove('sure'); }, 3000);
});
