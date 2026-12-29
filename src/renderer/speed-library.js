// More speed curves for `preset-library.js`: where in the clip (0 to 1) and how fast. In between the speed changes evenly.
// The speed is that of the source, so a slow part takes longer on the timeline than it looks here.
const curve = (name, detail, ...points) => ({ name, detail, points });

export const moreCurves = {
  slowMiddle: curve('Slow middle', 'Normal, with a long slow part for the best moment', [0, 1], [0.35, 1], [0.45, 0.35], [0.6, 0.35], [0.7, 1], [1, 1]),
  fastMiddle: curve('Skip the middle', 'Hurries through a boring part', [0, 1], [0.15, 1], [0.25, 5], [0.75, 5], [0.85, 1], [1, 1]),
  slowStart: curve('Slow, then normal', 'Lingers on the first moment', [0, 0.35], [0.25, 0.35], [0.4, 1], [1, 1]),
  slowEnd: curve('Land in slow motion', 'Normal until the end, which stays with the picture', [0, 1], [0.6, 1], [0.75, 0.3], [1, 0.3]),
  sling: curve('Slingshot', 'Pulls back slowly and lets go', [0, 1], [0.2, 0.3], [0.4, 0.2], [0.46, 8], [0.75, 4], [1, 1.2]),
  brake: curve('Full brake', 'Very fast, then nearly still at once', [0, 6], [0.72, 6], [0.76, 0.25], [1, 0.25]),
  twice: curve('Two slow moments', 'For two tricks or two looks in one clip', [0, 3], [0.2, 3], [0.26, 0.4], [0.36, 0.4], [0.42, 3], [0.62, 3], [0.68, 0.4], [0.78, 0.4], [0.84, 3], [1, 3]),
  stairsUp: curve('Faster in steps', 'Three speeds, each one higher', [0, 0.5], [0.24, 0.5], [0.26, 1.2], [0.5, 1.2], [0.52, 3], [0.74, 3], [0.76, 6], [1, 6]),
  stairsDown: curve('Slower in steps', 'Three speeds, each one lower', [0, 6], [0.44, 6], [0.46, 2.4], [0.7, 2.4], [0.72, 1], [0.88, 1], [0.9, 0.4], [1, 0.4]),
  pulse: curve('Four beats', 'Four short rushes, for clips on a rhythm', [0, 5], [0.12, 0.7], [0.24, 0.7], [0.25, 5], [0.37, 0.7], [0.49, 0.7], [0.5, 5], [0.62, 0.7], [0.74, 0.7], [0.75, 5], [0.87, 0.7], [1, 0.7]),
  heartbeat: curve('Double beat', 'Two quick jerks, then calm', [0, 0.8], [0.3, 0.8], [0.35, 4], [0.42, 0.8], [0.47, 0.8], [0.54, 6], [0.64, 0.8], [1, 0.8]),
  softHill: curve('Soft hill', 'Gently faster toward the middle and back', [0, 1], [0.25, 1.4], [0.5, 2.2], [0.75, 1.4], [1, 1]),
  softValley: curve('Soft valley', 'Gently slower toward the middle and back', [0, 1.6], [0.25, 0.9], [0.5, 0.5], [0.75, 0.9], [1, 1.6]),
  bothEnds: curve('Rush in and out', 'Fast at both ends, normal between, so clips flow into each other', [0, 7], [0.22, 1], [0.78, 1], [1, 7]),
  timeLapse: curve('Time-lapse, then real', 'Hours fly by until the moment that counts', [0, 10], [0.8, 10], [0.86, 1], [1, 1])
};
