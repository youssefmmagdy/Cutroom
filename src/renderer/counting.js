// A number in a text that counts to its value: 0 to 10,000 followers, a countdown, or a clock.
// Arabic and Persian digits are one character each, so every place in the text stays where it is.
const western = (text) => text.replace(/[٠-٩۰-۹]/g, (digit) => digit.charCodeAt(0) & 15).replaceAll('٬', ',').replaceAll('٫', '.');
const pattern = /(?<![\p{L}\p{N}.,:])([-−](?=\d))?(?:(\d{1,3}(?::[0-5]\d){1,2})|([1-9]\d{0,2}(?:([,.'’\u00a0\u202f])\d{3})(?:\4\d{3})*)([.,]\d{1,2})?|(\d{1,15})([.,]\d{1,3})?)(?![\d:])/gu;

// The numbers in a text, with everything that is needed to write another number the same way.
export function numbersIn(text) {
  return [...western(text).matchAll(pattern)].map((match) => {
    const [all, minus = '', clock, grouped, , cents, plain, part] = match;
    const from = match.index;
    const own = text.slice(from, from + all.length);
    const fields = clock?.split(':');
    const fraction = cents ?? part ?? '';
    const size = fields ? fields.reduce((sum, field) => sum * 60 + Number(field), 0) : Number(`${(grouped ?? plain).replace(/\D/g, '')}.${fraction.slice(1) || 0}`);
    const whole = fields?.[0] ?? grouped ?? plain;
    return { from, to: from + all.length, value: minus ? -size : size, clock: fields?.length ?? 0, minus,
      pad: whole.startsWith('0') || fields && whole.length > 1 ? whole.length : 1, decimals: Math.max(0, fraction.length - 1), point: fraction && own.at(-fraction.length),
      group: grouped ? /[^\d٠-٩۰-۹−-]/.exec(own)[0] : '', script: /[٠-٩]/.test(own) ? 0x660 : /[۰-۹]/.test(own) ? 0x6f0 : 0x30 };
  });
}

function written({ clock, pad, decimals, point, group, minus, script }, value) {
  const size = Math.abs(value);
  let digits;
  if (clock) {
    const all = Math.round(size);
    digits = (clock === 3 ? [Math.floor(all / 3600), Math.floor(all / 60) % 60, all % 60] : [Math.floor(all / 60), all % 60])
      .map((field, index) => String(field).padStart(index ? 2 : pad, '0')).join(':');
  } else {
    const [whole, part] = size.toFixed(decimals).split('.');
    digits = whole.padStart(pad, '0');
    if (group) digits = digits.replace(/\B(?=(?:\d{3})+$)/g, group);
    if (part) digits += point + part;
  }
  if (script !== 0x30) digits = digits.replace(/\d/g, (digit) => String.fromCharCode(script + Number(digit)));
  return `${value < 0 && /[1-9١-٩۱-۹]/.test(digits) ? minus || '-' : ''}${digits}`;
}

// `from` is where the counting starts, `time` how many seconds it takes. With `even` it keeps the pace of a clock, otherwise it
// gets slower at the end. `which` chooses one of several numbers, the first one is 1.
export function cleanCount(count) {
  if (!count || typeof count !== 'object' || !Number.isFinite(count.from) || Math.abs(count.from) > 1e12) return undefined;
  const time = Number.isFinite(count.time) ? Math.max(0.1, Math.min(36000, count.time)) : 2;
  return { from: Math.round(count.from * 1000) / 1000, time: Math.round(time * 1000) / 1000, ...(count.even && { even: true }),
    ...(Number.isInteger(count.which) && count.which > 1 && count.which <= 50 && { which: count.which }) };
}

// How a text usually counts: a zero is the end of a countdown, a clock runs in real seconds, and other numbers run up quickly.
export function usualCount(text, length, which = 1) {
  const number = numbersIn(text)[which - 1];
  if (!number) return undefined;
  if (!number.clock && number.value) return cleanCount({ from: 0, time: Math.min(2, length * 0.7), which });
  const from = number.value ? 0 : Math.max(1, Math.round(length));
  return cleanCount({ from, time: Math.abs(number.value - from), even: true, which });
}

// The text as it reads `elapsed` seconds after it came in.
export function countedText({ text, count, start, end, in: since = 0 }, elapsed) {
  const numbers = numbersIn(text);
  const number = numbers[(count.which ?? 1) - 1] ?? numbers[0];
  if (!number || number.value === count.from) return text;
  // A clock goes on where it was cut. Everything else arrives while the text is still there, and can be read for a moment.
  const part = Math.max(0, count.even ? (elapsed + since) / count.time : elapsed / Math.min(count.time, Math.max(0.1, (end - start) * 0.85)));
  if (part >= 1) return text;
  const value = count.from + (number.value - count.from) * (count.even ? part : 1 - (1 - part) ** 3);
  // A number changes when it is reached, so every second of a countdown is there in full.
  const grain = 10 ** number.decimals;
  const reached = number.value > count.from ? Math.floor(value * grain + 1e-6) / grain : Math.ceil(value * grain - 1e-6) / grain;
  return text.slice(0, number.from) + written(number, reached) + text.slice(number.to);
}
