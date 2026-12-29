// When a resting card shows its look best, as a part of its length from 0 to 1. Found by drawing every look at many moments:
// these ones are one plain color, hardly begun or already over at the usual moment.
export const transitionMoments = {
  black: 0.3, white: 0.25, flip: 0.38, heart: 0.3, star: 0.35, blink: 0.4, splash: 0.4, waterDrop: 0.4, blackHole: 0.35, overexpose: 0.25, switchedOff: 0.3, screenshot: 0.3, shutter: 0.4, popIn: 0.3, shakeOver: 0.42,
  panelsSide: 0.4, panelsCircle: 0.7, panelsStripes: 0.62, panelsWave: 0.62, panelsBrush: 0.7, panelsCorners: 0.62, panelsTiles: 0.68, panelsSpin: 0.4
};
export const effectMoments = {
  zoomIn: 0.95, zoomOut: 0.05, dip: 0.15, beat: 0.17, disco: 0.667, colorSplit: 0.17, blurIn: 0.1, close: 0.6, irisOut: 0.6, rollPast: 0.17, focusHunt: 0.17, flyingStars: 0.667, badSignal: 0.34,
  shutterOut: 0.6, wakeUp: 0.37, tilesIn: 0.3, tilesOut: 0.65, pixelsIn: 0.17, pixelsOut: 0.83, colorOut: 0.95, progressFrame: 0.9
};
// Small things are seen only from closer: how much, and which part of the picture, from the left and from above.
export const closerEffects = {
  dust: [2], sparkles: [1.6], snowfall: [1.8], confetti: [2], hearts: [1.5], embers: [2], petals: [1.8], autumn: [2], dandelion: [2], goldRain: [2], notes: [2], glitter: [2], fireflies: [1.5], fireworks: [1.4, 0.7, 0],
  camcorder: [1.6, 1, 0], pausedTape: [1.5, 0, 0], dateStamp: [1.8, 1, 1], progress: [1.5, 0, 0], progressParts: [1.5, 0, 0], progressRing: [2, 1, 0], progressNumber: [2, 1, 0], progressSide: [1.6, 1, 0.8], progressPlayer: [1.6, 0, 1], progressRunner: [1.6, 0.4, 1]
};
