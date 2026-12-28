// Cameras can record a flat, grey picture that keeps more light and shadow, called log. Each company has its own curve and its own
// colors. With their published formulas such a picture gets the colors of a normal video.
const power = (value) => 10 ** value;
// Curves give the light of a scene from the value of a point: 0.18 is a grey card, 0.9 a white sheet of paper.
// `code: true`: the formula counts in 10-bit steps from 0 to 1023, of which a video uses 64 to 940.
const curves = {
  slog3: { name: 'Sony S-Log3 (S-Gamut3.Cine)', gamut: 'sony', code: true,
    light: (x) => x >= 171.2102946929 / 1023 ? power((x * 1023 - 420) / 261.5) * 0.19 - 0.01 : (x * 1023 - 95) * 0.01125 / (171.2102946929 - 95) },
  vlog: { name: 'Panasonic V-Log', gamut: 'panasonic', code: true, light: (x) => x < 0.181 ? (x - 0.125) / 5.6 : power((x - 0.598206) / 0.241514) - 0.00873 },
  clog3: { name: 'Canon C-Log3', gamut: 'canon', code: true, light: (x) => 0.9 * (x < 0.097465473 ? -(power((0.12783901 - x) / 0.36726845) - 1) / 14.98325
    : x <= 0.15277891 ? (x - 0.12512219) / 1.9754798 : (power((x - 0.12240537) / 0.36726845) - 1) / 14.98325) },
  clog2: { name: 'Canon C-Log2', gamut: 'canon', code: true, light: (x) => 0.9 * Math.sign(x - 0.092864125) * (power(Math.abs(x - 0.092864125) / 0.24136077) - 1) / 87.099375 },
  clog: { name: 'Canon C-Log', gamut: 'canon', code: true, light: (x) => 0.9 * Math.sign(x - 0.12512248) * (power(Math.abs(x - 0.12512248) / 0.45310179) - 1) / 10.1596 },
  dlog: { name: 'DJI D-Log', gamut: 'dji', code: true, light: (x) => x <= 0.14 ? (x - 0.0929) / 6.025 : (power(3.89616 * x - 2.27752) - 0.0108) / 0.9892 },
  flog: { name: 'Fujifilm F-Log', gamut: 'wide', code: true, light: (x) => x >= 0.100537775 ? power((x - 0.790453) / 0.344676) / 0.555556 - 0.009468 / 0.555556 : (x - 0.092864) / 8.735631 },
  flog2: { name: 'Fujifilm F-Log2', gamut: 'wide', code: true, light: (x) => x >= 0.100686685 ? power((x - 0.384316) / 0.245281) / 5.555556 - 0.064829 / 5.555556 : (x - 0.092864) / 8.799461 },
  nlog: { name: 'Nikon N-Log', gamut: 'wide', code: true, light: (x) => x < 452 / 1023 ? (x * 1023 / 650) ** 3 - 0.0075 : Math.exp((x * 1023 - 619) / 150) },
  apple: { name: 'Apple Log', gamut: 'wide', light: (x) => x >= 47.28711236 * (0.01 + 0.05641088) ** 2 ? 2 ** ((x - 0.69336945) / 0.08550479) - 0.00964052 : Math.sqrt(Math.max(0, x) / 47.28711236) - 0.05641088 },
  logc: { name: 'ARRI LogC3', gamut: 'arri', light: (x) => x > 5.367655 * 0.010591 + 0.092809 ? (power((x - 0.385537) / 0.24719) - 0.052272) / 5.555556 : (x - 0.092809) / 5.367655 }
};
export const logs = Object.freeze(Object.fromEntries(Object.entries(curves).map(([id, { name }]) => [id, name])));
export const logLight = (id, value) => curves[id].light(curves[id].code ? (value * 876 + 64) / 1023 : value);

// The red, green and blue of each company, as places in the diagram of all colors. White is the same daylight for all of them.
const gamuts = { sony: [0.766, 0.275, 0.225, 0.8, 0.089, -0.087], panasonic: [0.73, 0.28, 0.165, 0.84, 0.1, -0.03], canon: [0.74, 0.27, 0.17, 1.14, 0.08, -0.1],
  arri: [0.684, 0.313, 0.221, 0.848, 0.0861, -0.102], dji: [0.71, 0.31, 0.21, 0.88, 0.09, -0.08], wide: [0.708, 0.292, 0.17, 0.797, 0.131, 0.046], video: [0.64, 0.33, 0.3, 0.6, 0.15, 0.06] };
const white = [0.3127 / 0.329, 1, (1 - 0.3127 - 0.329) / 0.329];
const times = (a, b) => a.map((row) => b[0].map((_, column) => row.reduce((sum, value, index) => sum + value * b[index][column], 0)));
function inverse([[a, b, c], [d, e, f], [g, h, i]]) {
  const whole = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
  return [[e * i - f * h, c * h - b * i, b * f - c * e], [f * g - d * i, a * i - c * g, c * d - a * f], [d * h - e * g, b * g - a * h, a * e - b * d]].map((row) => row.map((value) => value / whole));
}
function toLight(gamut) {
  const [rx, ry, gx, gy, bx, by] = gamuts[gamut];
  const colors = [[rx / ry, gx / gy, bx / by], [1, 1, 1], [(1 - rx - ry) / ry, (1 - gx - gy) / gy, (1 - bx - by) / by]];
  const share = times(inverse(colors), white.map((value) => [value]));
  return colors.map((row) => row.map((value, column) => value * share[column][0]));
}
export const colorChange = (id) => times(inverse(toLight('video')), toLight(curves[id].gamut));

// Light above half of white is pressed together softly, so a bright sky keeps its clouds.
const knee = 0.5;
const soft = (light) => light <= knee ? light : 1 - (1 - knee) * Math.exp(-(light - knee) / (1 - knee));
const shown = (light) => light < 0.018 ? 4.5 * light : 1.099 * light ** 0.45 - 0.099;

// Gives the function that turns a color of a log picture into the one a normal video has. Colors are red, green and blue from 0 to 1.
export function logColor(id) {
  const change = colorChange(id);
  return (color) => {
    const seen = color.map((value) => logLight(id, value));
    let light = change.map(([r, g, b]) => r * seen[0] + g * seen[1] + b * seen[2]);
    const [luma, least] = [light[0] * 0.2126 + light[1] * 0.7152 + light[2] * 0.0722, Math.min(...light)];
    // A color that a normal video cannot show gets a little paler instead of turning into another one.
    if (least < 0) light = luma <= 0 ? [0, 0, 0] : light.map((value) => luma + (value - luma) * luma / (luma - least));
    return light.map((value) => Math.max(0, Math.min(1, shown(soft(Math.max(0, value))))));
  };
}
