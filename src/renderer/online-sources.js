// The page "Optional parts" shows these sources below the big parts. Each gives single files when somebody wants one.
// One more source, such as a search for GIFs, needs an entry here and a store with usage() and clean() in `onlineStores` of index.cjs.
export const onlineSources = Object.freeze([
  { id: 'emoji', name: 'Animated emoji', detail: '881 moving emoji for your videos. Each one is loaded when you rest on it in Stickers.', one: 'emoji', more: 'emoji',
    source: 'Google, Noto Animated Emoji', license: 'CC BY 4.0. Name Google where you publish: the Stickers tab has a line to copy' },
  { id: 'fonts', name: 'Fonts', detail: '96 fonts for texts and captions, 38 of them Arabic. Each one is loaded when you choose it.', one: 'font', more: 'fonts',
    source: 'Google Fonts', license: 'Open Font License 1.1 or Apache License 2.0. Free in every video' }
]);

// What Cutroom is made with. The full texts of the licenses in the installer lie in its "resources" folder.
export const notices = Object.freeze([
  ['FFmpeg 9.1, essentials build by Gyan Doshi', 'GPL 3.0', 'gyan.dev/ffmpeg/builds'],
  ['Electron', 'MIT License', 'electronjs.org'],
  ['whisper.cpp and OpenAI Whisper', 'MIT License', 'github.com/ggml-org/whisper.cpp'],
  ['Silero voice detector', 'MIT License', 'github.com/snakers4/silero-vad'],
  ['MediaPipe by Google', 'Apache License 2.0', 'github.com/google-ai-edge/mediapipe'],
  ['sherpa-onnx, and Spleeter by Deezer', 'Apache License 2.0, MIT License', 'github.com/k2-fsa/sherpa-onnx'],
  ['Firefox Translations and the Bergamot engine by Mozilla', 'Mozilla Public License 2.0', 'github.com/mozilla/translations'],
  ['Arabic and Egyptian Arabic to English by Miscovery, from OPUS-MT by the University of Helsinki', 'Apache License 2.0', 'huggingface.co/miscovery/arabic-egyptian-to-english-77m'],
  ['Noto Animated Emoji by Google', 'CC BY 4.0', 'googlefonts.github.io/noto-emoji-animation'],
  ['Google Fonts, by the makers of each font', 'Open Font License 1.1 or Apache License 2.0', 'github.com/google/fonts']
]);
