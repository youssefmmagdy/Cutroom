// What a timeline file for another editor cannot carry, in plain words. The window says it before saving, and a text file beside the timeline says it again.
import { clipSpeed, drawnTransitions, isFrozen, isMoving } from './project-model.js';

const some = (count, one, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

// Everything of a project that is used on its timeline, counted. `kind` is the format of the file.
export function lostParts(project, assets, kind) {
  const rows = project.tracks.filter((track) => !track.hidden || track.kind === 'audio');
  const clipsOf = (...kinds) => rows.filter((track) => kinds.includes(track.kind)).flatMap((track) => track.clips.filter((clip) => !clip.off));
  const pictures = clipsOf('video');
  const sounds = [...pictures, ...clipsOf('audio')].filter((clip) => !clip.muted && assets.get(clip.assetId)?.hasAudio);
  const titles = clipsOf('title');
  const count = (list, test) => list.filter(test).length;
  const lost = [];
  const tell = (number, words) => { if (number) lost.push(words(number)); };
  const simple = kind === 'edl';
  if (simple) {
    const main = rows.find(({ id }) => id === 'main');
    tell(pictures.length - (main?.clips.filter((clip) => !clip.off).length ?? 0), (n) => `${some(n, 'picture')} in the rows above the main video. An EDL has one row of pictures`);
    tell(clipsOf('audio').length, (n) => `${some(n, 'sound')} in the sound rows`);
    tell(titles.length, (n) => some(n, 'title'));
    tell(count(pictures, (clip) => clip.transform), (n) => `the place and size of ${some(n, 'clip')}`);
    tell(count(sounds, (clip) => clip.volume !== 1), (n) => `the volume of ${some(n, 'clip')}`);
  }
  tell(clipsOf('filter', 'effect').length, (n) => some(n, 'filter or effect', 'filters and effects'));
  tell(count(pictures, ({ color, grade }) => color || grade), (n) => `the colors of ${some(n, 'clip')}`);
  tell(count(pictures, ({ mask, masks }) => mask || masks), (n) => `the masks of ${some(n, 'clip')}`);
  tell(count(pictures, ({ key, blend, outline, corners, space, card, device, face }) => key || blend || outline || corners || space || card || device || face), (n) => `the special looks of ${some(n, 'clip')}, such as green screen, blending, devices and retouching`);
  tell(count(pictures, ({ motionIn, motionOut, motionLoop, motionBlur }) => motionIn || motionOut || motionLoop || motionBlur), (n) => `the animations of ${some(n, 'clip')}`);
  tell(count([...pictures, ...clipsOf('audio'), ...titles], ({ keys }) => keys), (n) => `the keyframes of ${some(n, 'item')}. They keep the values of their start`);
  tell(count(pictures, ({ transform }) => !simple && transform && (transform.flipX || transform.flipY || (transform.tall ?? 1) !== 1)), (n) => `the mirrored or stretched shape of ${some(n, 'clip')}`);
  tell(count(pictures, ({ transform }) => kind !== 'xmeml' && transform && ['left', 'top', 'right', 'bottom'].some((side) => transform[side])), (n) => `the crop of ${some(n, 'clip')}. The whole picture is shown`);
  tell(count(pictures, ({ curve }) => curve) + count(clipsOf('audio'), ({ curve }) => curve), (n) => `the speed curves of ${some(n, 'clip')}. They get one even speed`);
  if (simple) tell(count(pictures, (clip) => clipSpeed(clip) !== 1), (n) => `the exact speed of ${some(n, 'clip')} in programs that do not read M2 lines`);
  tell(count(pictures, isFrozen), (n) => `${some(n, 'frozen picture')}. They play on as video`);
  tell(count(pictures, (clip) => isMoving(clip, assets.get(clip.assetId))), (n) => `the movement of ${some(n, 'moving sticker')}`);
  const other = drawnTransitions(project, assets).filter(({ kind: name }) => name !== 'dissolve');
  tell(other.length, (n) => `${some(n, 'transition')} of another kind. A dissolve or a plain cut stands in ${n === 1 ? 'its' : 'their'} place`);
  tell(count(sounds, ({ fadeIn, fadeOut }) => fadeIn || fadeOut), (n) => `the sound fades of ${some(n, 'clip')}`);
  tell(count(sounds, ({ voice, voiceEffect, tone, level, balance, sides }) => voice || voiceEffect || tone || level || balance || sides) + count(rows, ({ tone, even, balance }) => tone || even || balance), (n) => `the cleaned voices, the tone and the balance in ${some(n, 'place')}`);
  tell(count(titles, ({ shape }) => shape), (n) => some(n, 'drawn shape'));
  if (!simple) tell(count(titles, ({ shape }) => !shape), (n) => `the looks and animations of ${some(n, 'title')}. The words, the color and the size come along`);
  tell(project.captions.filter(({ off }) => !off).length, (n) => `${some(n, 'caption')}. Save them as SRT in the Captions tab`);
  if (sounds.length) lost.push('the loudness that the export sets at the end');
  if (!simple && project.canvas?.background && !/^#0{6}$/.test(project.canvas.background)) lost.push('the background behind the pictures');
  return lost;
}

export const untested = 'The file follows the published format. It was not opened in Final Cut, Premiere or Resolve, so check it there before you go on.';
