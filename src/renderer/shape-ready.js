// Shapes that are ready for a product demo: they point, light up, number and enlarge. Their colors stand out on real pictures,
// and a soft shadow keeps them apart from what is behind them.
const shadow = { color: '#000000', distance: 0.05, angle: 90, softness: 0.35, strength: 0.6 };
const dark = '#17131f';
const make = (id, name, figure, { text = '', look, scale = 100 } = {}) => ({ id: `drawn-${id}`, name, text, figure, scale, look: { style: 'plain', shadow, ...look } });

export const readyShapes = [
  make('arrow', 'Arrow that points and draws itself', { kind: 'arrow' }),
  make('arrow-curved', 'Curved arrow', { kind: 'arrow', bend: 45, line: '#ffd83d' }),
  make('arrow-both', 'Arrow with two heads', { kind: 'arrow', heads: 'both', from: { x: -22, y: 0 }, to: { x: 22, y: 0 }, line: '#19c3ff' }),
  make('line', 'Line under something', { kind: 'line', line: '#ff3b3f' }),
  make('line-dashed', 'Dashed line', { kind: 'line', dash: 2, line: '#ffffff' }),
  make('click', 'Click ring', { kind: 'click' }),
  make('ring', 'Ring around something', { kind: 'ellipse', wide: 34, high: 24 }),
  make('frame', 'Frame around something', { kind: 'frame' }),
  make('spotlight', 'Spotlight: everything around gets darker', { kind: 'spotlight' }, { look: { shadow: undefined } }),
  make('spotlight-box', 'Spotlight on a box', { kind: 'spotlight', form: 'box', wide: 60, high: 26 }, { look: { shadow: undefined } }),
  make('magnifier', 'Magnifier', { kind: 'magnifier' }),
  make('marker', 'Marker over a word', { kind: 'marker' }, { look: { opacity: 0.5, shadow: undefined } }),
  make('marker-right', 'Marker over an Arabic word', { kind: 'marker', side: 'right', fill: '#3dff8b' }, { look: { opacity: 0.5, shadow: undefined } }),
  make('step', 'Numbered step', { kind: 'step' }, { text: 'First step', look: { color: dark } }),
  make('step-arabic', 'Numbered step in Arabic', { kind: 'step', fill: '#3f8cff' }, { text: 'الخطوة الأولى', look: { color: dark } }),
  make('bubble', 'Speech bubble that points at something', { kind: 'callout' }, { text: 'Click here', look: { color: dark } }),
  make('bubble-arabic', 'Speech bubble in Arabic', { kind: 'callout', fill: '#ffd83d', to: { x: -16, y: 20 } }, { text: 'اضغط هنا', look: { color: dark } }),
  make('box', 'Rectangle', { kind: 'box' }),
  make('box-gradient', 'Rectangle with a gradient', { kind: 'box', wide: 56, high: 14, round: 100 }, { look: { gradient: { colors: ['#ff3d81', '#ffb02e'], angle: 90 } } })
];
