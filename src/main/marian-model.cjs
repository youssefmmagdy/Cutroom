// Runs the model that translates Arabic, above all as it is spoken in Egypt, into English. Written for this one kind of model: a Marian
// transformer in the file format of CTranslate2 with numbers of 8 bits, and the pieces of words of SentencePiece. No other program is needed.
// This file is handed to a worker as text, together with offline-worker.cjs, so it requires nothing.

// One small function in WebAssembly does nearly all of the counting: rows of 8 bit numbers times one list of 16 bit numbers.
//   multiply(weights, list, rows, columns, results): results[row] = sum(weights[row][n] * list[n]), with a multiple of 16 columns
function multiplier(memory) {
  const number = (value) => { const bytes = []; do { bytes.push(value & 127 | (value > 127 ? 128 : 0)); value >>>= 7; } while (value); return bytes; };
  const list = (...items) => [items.length, ...items.flat()];
  const section = (id, bytes) => [id, ...number(bytes.length), ...bytes];
  const name = (text) => [text.length, ...Buffer.from(text)];
  const [weights, input, rows, columns, results, at, left, one, two] = [0, 1, 2, 3, 4, 5, 6, 7, 8];
  const [get, set, tee] = [32, 33, 34].map((code) => (local) => [code, local]);
  const [i32, v128, add, subtract, constant] = [127, 123, [106], [107], (value) => [65, value]];
  const simd = (code) => [253, ...number(code)];
  const step = (local, by, how = add) => [...get(local), ...constant(by), ...how, ...set(local)];
  const pair = (sum, offset) => [...get(sum), ...get(weights), ...simd(1), 0, offset, ...get(at), ...simd(0), 0, offset * 2, ...simd(186), ...simd(174), ...set(sum)];
  const nothing = (local) => [...simd(12), ...Array(16).fill(0), ...set(local)];
  const code = [2, 2, i32, 2, v128,
    3, 64,
    ...nothing(one), ...nothing(two), ...get(input), ...set(at), ...get(columns), ...set(left),
    3, 64, ...pair(one, 0), ...pair(two, 8), ...step(weights, 16), ...step(at, 32), ...get(left), ...constant(16), ...subtract, ...tee(left), 13, 0, 11,
    ...get(results), ...get(one), ...get(two), ...simd(174), ...set(one),
    ...[0, 1, 2, 3].flatMap((lane) => [...get(one), ...simd(27), lane]), ...add, ...add, ...add, 54, 2, 0,
    ...step(results, 4), ...get(rows), ...constant(1), ...subtract, ...tee(rows), 13, 0, 11, 11];
  const bytes = Uint8Array.from([0, 97, 115, 109, 1, 0, 0, 0, ...section(1, list([96, 5, i32, i32, i32, i32, i32, 0])), ...section(2, list([...name('app'), ...name('memory'), 2, 0, 1])),
    ...section(3, list([0])), ...section(7, list([...name('multiply'), 0, 0])), ...section(10, list([...number(code.length), ...code]))]);
  return new WebAssembly.Instance(new WebAssembly.Module(bytes), { app: { memory } }).exports.multiply;
}

// The numbers of the model by name. The weights of 8 bits stay where they are in the memory, the rest is taken out.
function readModel(bytes, memory) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  let at = 0;
  const [small, middle, large] = [() => view.getUint8(at++), () => view.getUint16((at += 2) - 2, true), () => view.getUint32((at += 4) - 4, true)];
  const text = () => { const length = middle(); at += length; return String.fromCharCode(...bytes.subarray(at - length, at - 1)); };
  if (large() !== 6 || text() !== 'TransformerSpec' || large() !== 7) throw new Error('This is not the model for Egyptian Arabic.');
  new Uint8Array(memory.buffer, 0, bytes.length).set(bytes);
  const found = {};
  for (let count = large(); count; count--) {
    const id = text();
    const shape = Array.from({ length: small() }, large);
    const type = small();
    const size = large();
    found[id] = type === 0 ? new Float32Array(new Uint8Array(bytes.subarray(at, at + size)).buffer) : { at, rows: shape[0], columns: shape[1] };
    at += size;
  }
  return found;
}

// How a text falls into the pieces the model knows: of all ways the one with the best score.
function pieceReader(bytes) {
  const scores = new Map();
  let at = 0;
  const number = () => { let value = 0; for (let shift = 1, byte = 128; byte & 128; shift *= 128) { byte = bytes[at++]; value += (byte & 127) * shift; } return value; };
  while (at < bytes.length) {
    const field = number();
    const end = number() + at;
    if (field === 10) {
      let [piece, score, kind] = ['', 0, 1];
      while (at < end) {
        const part = number();
        if (part === 10) { const length = number(); piece = bytes.toString('utf8', at, at += length); }
        else if (part === 21) { score = bytes.readFloatLE(at); at += 4; }
        else if (part === 24) kind = number();
        else throw new Error('The list of words cannot be read.');
      }
      if (kind === 1 || kind === 4) scores.set(piece, score);
    }
    at = end;
  }
  const longest = Math.max(...[...scores.keys()].map((piece) => piece.length));
  const unknown = Math.min(...scores.values()) - 10;
  return (text) => {
    const line = `▁${text.normalize('NFKC').replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff\u00ad\p{Cc}]/gu, ' ').trim().replace(/\s+/g, '▁')}`;
    const best = [{ score: 0 }];
    for (let from = 0; from < line.length; from++) {
      if (!best[from]) continue;
      const letter = String.fromCodePoint(line.codePointAt(from)).length;
      const reach = (length, score) => { if (!best[from + length] || best[from + length].score < score) best[from + length] = { score, from }; };
      for (let length = 1; length <= longest && from + length <= line.length; length++) { const score = scores.get(line.slice(from, from + length)); if (score !== undefined) reach(length, best[from].score + score); }
      if (!scores.has(line.slice(from, from + letter))) reach(letter, best[from].score + unknown);
    }
    const pieces = [];
    for (let end = line.length; end; end = best[end].from) pieces.unshift(line.slice(best[end].from, end));
    return pieces;
  };
}

function createMarian({ model, words, pieces }) {
  const [size, heads, layers, most] = [512, 8, 6, 200];
  const wide = size / heads;
  const room = model.length + 15 & ~15;
  const memory = new WebAssembly.Memory({ initial: Math.ceil((room + 600_000) / 65536) });
  const multiply = multiplier(memory);
  const found = readModel(model, memory);
  const list = new Int16Array(memory.buffer, room, 2048);
  const sums = new Int32Array(memory.buffer, room + 4096, words.length);
  const embedding = found['decoder/embeddings/weight'];
  if (embedding?.rows !== words.length || embedding.columns !== size) throw new Error('This is not the model for Egyptian Arabic.');
  const stored = new Int8Array(memory.buffer, 0, model.length);
  const places = found['decoder/position_encodings/encodings'];
  const known = new Map(words.map((word, index) => [word, index]));
  const split = pieceReader(pieces);
  const [end, unknown] = [known.get('</s>'), known.get('<unk>')];

  const linear = (name, weight = found[`${name}/weight`], scales = found[`${name}/weight_scale`]) => {
    const bias = found[`${name}/bias`];
    return (input) => {
      let largest = 0;
      for (let index = 0; index < input.length; index++) largest = Math.max(largest, Math.abs(input[index]));
      const scale = largest ? 127 / largest : 1;
      for (let index = 0; index < input.length; index++) list[index] = Math.round(input[index] * scale);
      multiply(weight.at, list.byteOffset, weight.rows, weight.columns, sums.byteOffset);
      const output = new Float32Array(weight.rows);
      for (let index = 0; index < output.length; index++) output[index] = sums[index] / (scale * scales[index]) + bias[index];
      return output;
    };
  };
  // What a part found out is added to what went in, and brought back to a usual size.
  const joined = (name) => {
    const [gamma, beta] = [found[`${name}/layer_norm/gamma`], found[`${name}/layer_norm/beta`]];
    return (input, more) => {
      let [mean, spread] = [0, 0];
      for (let index = 0; index < size; index++) mean += more[index] += input[index];
      mean /= size;
      for (let index = 0; index < size; index++) spread += (more[index] - mean) ** 2;
      const scale = 1 / Math.sqrt(spread / size + 1e-5);
      for (let index = 0; index < size; index++) more[index] = (more[index] - mean) * scale * gamma[index] + beta[index];
      return more;
    };
  };
  // Looks for what fits to `query` among all `keys` and answers with a mix of their `values`.
  const attend = (query, keys, values) => {
    const output = new Float32Array(size);
    const shares = new Float32Array(keys.length);
    for (let head = 0; head < size; head += wide) {
      let top = -Infinity;
      for (let index = 0; index < keys.length; index++) {
        let sum = 0;
        for (let place = head; place < head + wide; place++) sum += query[place] * keys[index][place];
        top = Math.max(top, shares[index] = sum / Math.sqrt(wide));
      }
      let total = 0;
      for (let index = 0; index < keys.length; index++) total += shares[index] = Math.exp(shares[index] - top);
      for (let index = 0; index < keys.length; index++) { const share = shares[index] / total; for (let place = head; place < head + wide; place++) output[place] += share * values[index][place]; }
    }
    return output;
  };
  const feed = (name) => {
    const [first, second, join] = [linear(`${name}/linear_0`), linear(`${name}/linear_1`), joined(name)];
    return (input) => { const inner = first(input); for (let index = 0; index < inner.length; index++) inner[index] /= 1 + Math.exp(-inner[index]); return join(input, second(inner)); };
  };
  const thirds = (all) => [0, 1, 2].map((part) => all.subarray(part * size, (part + 1) * size));
  const parts = (side) => Array.from({ length: layers }, (_, layer) => {
    const name = `${side}/layer_${layer}`;
    return { self: linear(`${name}/self_attention/linear_0`), out: linear(`${name}/self_attention/linear_1`), join: joined(`${name}/self_attention`), feed: feed(`${name}/ffn`),
      ...(side === 'decoder' && { ask: linear(`${name}/attention/linear_0`), source: linear(`${name}/attention/linear_1`), found: linear(`${name}/attention/linear_2`), joinSource: joined(`${name}/attention`) }) };
  });
  const [encoder, decoder] = [parts('encoder'), parts('decoder')];
  const guess = linear('decoder/projection', embedding, found['decoder/embeddings/weight_scale']);
  // A word with its place in the sentence. The first step of the answer has no word yet.
  const enter = (word, place) => {
    const output = places.slice(place * size, (place + 1) * size);
    if (word === undefined) return output;
    const scale = Math.sqrt(size) / found['decoder/embeddings/weight_scale'][word];
    for (let index = 0, from = embedding.at + word * size; index < size; index++) output[index] += stored[from + index] * scale;
    return output;
  };

  return function translate(text) {
    const source = [...split(text).slice(0, most).map((piece) => known.get(piece) ?? unknown), end];
    let now = source.map(enter);
    for (const { self, out, join, feed: last } of encoder) {
      const [queries, keys, values] = [[], [], []];
      for (const input of now) { const [query, key, value] = thirds(self(input)); queries.push(query); keys.push(key); values.push(value); }
      now = now.map((input, index) => last(join(input, out(attend(queries[index], keys, values)))));
    }
    const memories = decoder.map(({ source: read }) => { const both = now.map((input) => read(input)); return { keys: [], values: [], from: both.map((all) => all.subarray(0, size)), what: both.map((all) => all.subarray(size)) }; });
    const answer = [];
    for (let word; answer.length < Math.min(most, source.length * 3 + 10);) {
      let state = enter(word, answer.length);
      decoder.forEach(({ self, out, join, ask, found: tell, joinSource, feed: last }, layer) => {
        const { keys, values, from, what } = memories[layer];
        const [query, key, value] = thirds(self(state));
        keys.push(key);
        values.push(value);
        state = join(state, out(attend(query, keys, values)));
        state = last(joinSource(state, tell(attend(ask(state), from, what))));
      });
      const scores = guess(state);
      scores[unknown] = -Infinity;
      word = 0;
      for (let index = 1; index < scores.length; index++) if (scores[index] > scores[word]) word = index;
      if (word === end) break;
      answer.push(word);
    }
    return answer.map((word) => words[word]).join('').replaceAll('▁', ' ').trim();
  };
}

module.exports = { createMarian, multiplier, pieceReader };
