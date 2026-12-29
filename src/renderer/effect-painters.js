// Everything that draws an effect, by the id of the effect.
import { moreEffects } from './effect-library.js';
import { drawnPainters } from './effect-drawings.js';
import { framePainters } from './effect-frames.js';
import { shaderPainters } from './effect-shaders.js';
import { effectPainters as firstPainters, movingEffects as firstMoving } from './picture-effects.js';

export const effectPainters = { ...firstPainters, ...shaderPainters, ...drawnPainters, ...framePainters };
// Effects that move the whole picture, so what lies under a picture in a row above has to move along with it.
export const movingEffects = new Set([...firstMoving, ...Object.keys(moreEffects).filter((id) => moreEffects[id].carries)]);
