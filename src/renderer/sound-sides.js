// Left and right: the balance of a clip or a row, and recordings that have their sound on one side only.
// Both sound engines multiply with the same four numbers.
export const sideKinds = Object.freeze({ left: 'Left side for both ears', right: 'Right side for both ears', both: 'Both sides mixed', swap: 'Sides swapped' });
const ways = { left: [1, 0, 1, 0], right: [0, 1, 0, 1], both: [0.5, 0.5, 0.5, 0.5], swap: [0, 1, 1, 0] };
const plain = [1, 0, 0, 1];

// -1 is only left, 1 is only right. The usual middle is left out of a project.
export const cleanBalance = (value) => Number.isFinite(value) && Math.round(Math.max(-1, Math.min(1, value)) * 100) ? Math.round(Math.max(-1, Math.min(1, value)) * 100) / 100 : undefined;
export const cleanSides = (value) => Object.hasOwn(sideKinds, value ?? '') ? value : undefined;
export const balanceName = (value) => { const part = Math.round(Math.abs(value) * 100); return part ? `${value < 0 ? 'L' : 'R'} ${part}` : 'Middle'; };

// The side that has the sound of a file, when the other one is nearly silent. Loudness is in dB.
export const oneSided = (loudness) => !loudness || Math.max(loudness.left, loudness.right) < -60 || Math.abs(loudness.left - loudness.right) < 25 ? undefined : loudness.left > loudness.right ? 'left' : 'right';

// How much of the left and the right side goes into the left ear, then the same for the right ear. Balance only turns down the other ear.
export function sideMatrix({ sides, balance = 0 } = {}, row = 0) {
  const [ll, lr, rl, rr] = ways[sides] ?? plain;
  const [left, right] = [balance, row].reduce(([l, r], value) => [l * (1 - Math.max(0, value)), r * (1 + Math.min(0, value))], [1, 1]);
  return [ll * left, lr * left, rl * right, rr * right];
}
export const isPlain = (matrix) => matrix.every((value, index) => value === plain[index]);
export function sideFilter(clip) {
  const matrix = sideMatrix(clip, clip.rowBalance);
  const [ll, lr, rl, rr] = matrix.map((value) => Number(value.toFixed(6)));
  return isPlain(matrix) ? [] : [`pan=stereo|c0=${ll}*c0+${lr}*c1|c1=${rl}*c0+${rr}*c1`];
}

// The same for the preview: { input, output, set(matrix) }.
export function createSides(context, matrix) {
  // One side alone is played on both ears first, as the export does it.
  const input = new GainNode(context, { channelCount: 2, channelCountMode: 'explicit', channelInterpretation: 'speakers' });
  const apart = new ChannelSplitterNode(context, { numberOfOutputs: 2 });
  const output = new ChannelMergerNode(context, { numberOfInputs: 2 });
  input.connect(apart);
  const gains = matrix.map((value, index) => {
    const gain = new GainNode(context, { gain: value });
    apart.connect(gain, index % 2);
    gain.connect(output, 0, index >> 1);
    return gain;
  });
  return { input, output, set(next) { next.forEach((value, index) => { gains[index].gain.value = value; }); } };
}
