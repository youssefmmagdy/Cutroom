// The small bar while a recording runs. It only shows what the recorder says and passes the clicks on.
const $ = (id) => document.getElementById(id);
const clock = (time) => { const all = Math.floor(time); const [h, m, s] = [Math.floor(all / 3600), Math.floor(all / 60) % 60, String(all % 60).padStart(2, '0')]; return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`; };
let sure;
let [phase, told, small, over, held, later] = ['', '', false, false, false, undefined];

// While it records, the card makes room after a moment and leaves a small button. A pause, a message and the pointer on it keep it open.
// The window is always big enough for what it shows, so nothing jumps.
function shrink(wanted) {
  if (small === wanted) return;
  small = wanted;
  if (small) document.body.classList.add('small');
  window.recorderBar.send(small ? 'small' : 'full');
}
window.addEventListener('resize', () => { if (!small) document.body.classList.remove('small'); });
function shrinkSoon(time = 3000) {
  clearTimeout(later);
  later = setTimeout(() => { if (phase === 'running' && !over && !held && !sure) shrink(true); }, time);
}
document.documentElement.addEventListener('pointerenter', () => { over = true; });
document.documentElement.addEventListener('pointerleave', () => { over = false; shrinkSoon(); });
window.recorderBar.onMove((moving) => { held = moving; if (!held) shrinkSoon(); });

window.recorderBar.onState(({ phase: now, time, level, left, key, note }) => {
  const message = Boolean(note) && note !== told;
  if (now !== phase || message) {
    phase = now;
    if (phase !== 'running' || message) shrink(false);
    shrinkSoon(message ? 7000 : 3000);
  }
  told = note ?? '';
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
$('open').addEventListener('click', () => { shrink(false); shrinkSoon(5000); });
$('hide').addEventListener('click', () => shrink(true));
// A recording cannot be brought back, so this takes a second click.
$('discard').addEventListener('click', () => {
  if (sure) { window.recorderBar.send('discard'); return; }
  $('discard').textContent = 'Really?';
  $('discard').classList.add('sure');
  sure = setTimeout(() => { sure = undefined; $('discard').textContent = 'Discard'; $('discard').classList.remove('sure'); shrinkSoon(); }, 3000);
});
