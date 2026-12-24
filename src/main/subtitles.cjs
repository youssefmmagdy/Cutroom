const { captionStyles, normalizeCaptionAppearance, captionPlacement, captionHighlight } = require('../renderer/caption-styles.js');

function timecode(units, rate, separator, digits) {
  const seconds = Math.floor(units / rate);
  const clock = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map((part) => String(part).padStart(2, '0')).join(':');
  return clock + separator + String(units % rate).padStart(digits, '0');
}

function range(captions, start, end) {
  return captions.filter((cue) => cue.end > start && cue.start < end)
    .map((cue) => ({ ...cue, start: Math.max(0, cue.start - start), end: Math.min(end, cue.end) - start }));
}

function srt(captions, duration) {
  return '\ufeff' + range(captions, 0, duration).map((cue, index) => {
    const from = timecode(Math.floor(cue.start * 1000), 1000, ',', 3);
    const to = timecode(Math.ceil(cue.end * 1000), 1000, ',', 3);
    const text = cue.text.replace(/\r\n?/g, '\n').split('\n').filter((line) => line.trim()).join('\n');
    return `${index + 1}\n${from} --> ${to}\n${text}\n`;
  }).join('\n');
}

function assColor(hex, opacity = 1) {
  const alpha = Math.round(255 * (1 - opacity)).toString(16).padStart(2, '0');
  const bgr = hex.slice(5, 7) + hex.slice(3, 5) + hex.slice(1, 3);
  return `&H${(alpha + bgr).toUpperCase()}`;
}

function assStyle(appearance, width, height) {
  const style = captionStyles[appearance.style];
  const { layout } = appearance;
  const { left, right } = captionPlacement(layout);
  const unit = Math.min(width, height);
  const font = Math.max(1, Math.round(unit * style.size * layout.scale / 100));
  const marginL = Math.round(width * left / 100);
  const marginR = Math.round(width * right / 100);
  const fill = assColor(appearance.color);
  const edge = style.box ? assColor(style.box.color, style.box.opacity) : assColor(style.outline);
  const border = style.box ? 3 : 1;
  const outline = (font * (style.box?.padding ?? style.stroke)).toFixed(2);
  const shadow = (font * style.shadow).toFixed(2);
  const bold = appearance.bold ? -1 : 0;
  const italic = appearance.italic ? -1 : 0;
  return `${appearance.font},${font},${fill},${fill},${edge},&H7014120F,${bold},${italic},0,0,100,100,0,0,${border},${outline},${shadow},${layout.alignment},${marginL},${marginR},0,1`;
}

function escapeAss(text) {
  // Break ASS control sequences in plain user text and preserve intentional line breaks.
  return text.replaceAll('\\', '\\\u200b').replace(/[{}]/g, '\\$&').replace(/\r\n?|\n/g, '\\N');
}

function captionRuns(cue, appearance) {
  if (!appearance.highlight || !cue.words?.length) return [cue];
  const runs = [];
  let cursor = cue.start;
  for (const word of cue.words) {
    const start = Math.max(cursor, cue.start + word.start);
    const end = Math.min(cue.end, cue.start + word.end);
    if (end <= start) continue;
    if (cursor < start) runs.push({ ...cue, start: cursor, end: start });
    runs.push({ ...cue, start, end, word });
    cursor = end;
  }
  if (cursor < cue.end) runs.push({ ...cue, start: cursor });
  return runs;
}

function ass(captions, width, height, start, end, defaults = normalizeCaptionAppearance(), titles = []) {
  const cues = range([...titles, ...captions.filter((cue) => cue.start < end && cue.end > start).flatMap((cue) => {
    const appearance = cue.appearance ? normalizeCaptionAppearance(cue.appearance) : defaults;
    return captionRuns({ ...cue, appearance, layer: titles.length }, appearance);
  })], start, end);
  if (!cues.length) return null;
  const styles = new Map();
  const header = [
    '[Script Info]', 'ScriptType: v4.00+', `PlayResX: ${width}`, `PlayResY: ${height}`, 'ScaledBorderAndShadow: yes', 'WrapStyle: 0', '',
    '[V4+ Styles]',
    'Format: Name,Fontname,Fontsize,PrimaryColour,SecondaryColour,OutlineColour,BackColour,Bold,Italic,Underline,StrikeOut,ScaleX,ScaleY,Spacing,Angle,BorderStyle,Outline,Shadow,Alignment,MarginL,MarginR,MarginV,Encoding'
  ];
  const dialogue = cues.flatMap((cue) => {
    const appearance = cue.appearance ? normalizeCaptionAppearance(cue.appearance) : defaults;
    const style = assStyle(appearance, width, height);
    if (!styles.has(style)) styles.set(style, `Caption${styles.size + 1}`);
    const { x, y } = appearance.layout;
    const position = `\\pos(${Math.round(width * x / 100)},${Math.round(height * y / 100)})`;
    const first = Math.round(cue.start * 100);
    const last = Math.round(cue.end * 100);
    if (last <= first) return [];
    const from = timecode(first, 100, '.', 2);
    const to = timecode(last, 100, '.', 2);
    const { word } = cue;
    const color = assColor(captionHighlight(appearance.color)).slice(4);
    const text = word ? escapeAss(cue.text.slice(0, word.from)) + `{\\1c&H${color}&}` +
      escapeAss(cue.text.slice(word.from, word.to)) + '{\\1c}' + escapeAss(cue.text.slice(word.to)) : escapeAss(cue.text);
    return `Dialogue: ${cue.layer},${from},${to},${styles.get(style)},,0,0,0,,{${position}}${text}`;
  });
  const definitions = [...styles].map(([style, name]) => `Style: ${name},${style}`);
  const events = ['[Events]', 'Format: Layer,Start,End,Style,Name,MarginL,MarginR,MarginV,Effect,Text'];
  return '\ufeff' + [...header, ...definitions, '', ...events, ...dialogue].join('\n') + '\n';
}

module.exports = { srt, ass };

