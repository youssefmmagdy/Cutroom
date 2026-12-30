// The offline translator: the engine and the languages that Firefox uses, by Mozilla (MPL 2.0). They are optional downloads and come
// from Mozilla. Every language translates from or into English, so two languages without English go through it.
// Only Arabic into English is another model, by Miscovery (Apache License 2.0), because Mozilla's does not understand Egyptian Arabic.
const { languageNames } = require('../renderer/caption-second.js');

const egyptian = 'https://huggingface.co/miscovery/arabic-egyptian-to-english-77m-ct2-int8/resolve/ea1dd79e0ca57739e17f2237ca5500eb60ba306f/';
const mozilla = 'https://firefox-settings-attachments.cdn.mozilla.net/main-workspace/';
// The script that starts the engine belongs to exactly this build of it (1de4a085d).
const engine = [
  { name: 'translate/bergamot-3.0.wasm', url: `${mozilla}translations-wasm/05082c31-aee8-4249-9e01-c1865afd7520.wasm`, size: 4960506, sha256: 'a3a89d9ad0a4ed8f27bf3e403701b23f5709816f6376438503f2fa5b0182c2dc' },
  { name: 'translate/bergamot-3.0.js', url: 'https://raw.githubusercontent.com/mozilla-firefox/firefox/2c8de06acae0a9edcbd1e0e49f951a0cbfe427a2/toolkit/components/translations/bergamot-translator/bergamot-translator.js', size: 99827, sha256: '972fa0450146fe06f4006a2ba56e8c4834403e27873cfe47fb3ba85aa7b9b082' }];
// Captions are spoken in Arabic, English or German, so only these are also translated into English.
const models = {
  'ar-en': { version: '1', marian: true, files: {
    model: [78440795, '25e0df3f468c36471fe9c911fda15a3736d240c421c4e0b9eb82c5987bfecd3a', 'model.bin'],
    words: [1828507, 'fd300311c28d6d3e347df902da557d2c3de0a0028fc9fe3260084de8477dc7b2', 'shared_vocabulary.json'],
    pieces: [917407, '484f7210e5f4466f7e5b99b660717c6ef2a6f90746196daba507795b69dc02a2', 'source.spm'] } },
  'en-ar': { version: '2.2', files: {
    model: [31561787, 'ae659d7045fc2e5d6ba50583586a5d94ee4358d92c019847e37b57a0e627faa8', 'e282aa49-a77e-466e-b1b7-f98f34a9ea58.bin'],
    lex: [3139692, '2b7194817c5dd9225ca90c0d908cc92e1d6d1f45625781a5feb037ac568d6a61', 'd821aec4-485b-4747-b643-6e63cda5117d.bin'],
    vocab: [863591, '8d93c54aa5e2044c416ec680b5ff9af0227bd698521666e8b1a1ea1b041fbae8', '793d9667-7929-4375-855d-96bbed2f113d.spm'] } },
  'de-en': { version: '2.0', files: {
    model: [31561787, '3e6f7c2c2425d10824797270b382bee718ff34af2cab9308841c82ca46dc6f20', 'f44b1b1b-9df6-4ece-971e-0e5ce96fae54.bin'],
    lex: [4945796, '113b98460468360cca68c042e1cddf49c4e1931cbb975ed04349c9a3bd607010', 'd0e4efcb-6145-43db-a69e-568904cc2925.bin'],
    vocab: [810073, '69f730becafa48e3bb2c244eab66456877c08959a02f2bd5519b5a3088b62f9c', '8ad4d93e-21e6-4862-81d5-c1c3a7d0767b.spm'] } },
  'en-de': { version: '2.1', files: {
    model: [31561787, '8df29d9494d19f47fd5d97c6a73474c6f657e9f81c1a607c431d02befdf3810f', '23db71e7-b6d9-45eb-a47d-0290d7d8ef63.bin'],
    lex: [4347672, '7ed39f1cffbd68a27ddf05bbfe068de2060f1d7e69f1a20e27ae923551dd7393', 'bc072b1a-7749-43f7-9fe0-34a6dff10c4a.bin'],
    vocab: [810073, '69f730becafa48e3bb2c244eab66456877c08959a02f2bd5519b5a3088b62f9c', '261225ea-5a52-455b-981c-7d09c6e6da3c.spm'] } },
  'en-fr': { version: '2.0', files: {
    model: [31561787, '6322e296d4fecfe395a8d5723da4ec37ecbe6d7613bb1dfcf4b28e2a47498b68', 'e0d7f3ee-163a-4b0a-8e44-8b208b39477d.bin'],
    lex: [4372936, '2585ed98d3af0bc949865aedeb390493d591f56870814376e73e4144c41ed059', '293d1823-ff05-48c9-837b-cff8fd33f197.bin'],
    vocab: [814404, '783abf3abe075afdf8d85d233994bef2c3a064e935ab1bed946820aff6ac002a', 'c7c1bcf3-71f6-425a-a6ed-403bd9a0a759.spm'] } },
  'en-es': { version: '2.1', files: {
    model: [31561787, '3b1c399511c01c84c36fae5c0524df44096288efdc8236e182b5c97d7ad2244c', 'a4ba0e94-16de-4058-9a44-5bbbbb3c8640.bin'],
    lex: [4198436, '7d51237c0a07027dcd61643cfbbb0f8c48597d19907ef53d2cae9d6bec2cf25c', '1834a61e-0331-4c4a-bbc0-dda02afa8188.bin'],
    vocab: [816054, '5ae254fa9b15aa182e70fd2a6186b1333c63a29a48043a9224c6aa4fcac058ad', '170634fd-511a-4a28-b723-0a1025c67feb.spm'] } },
  'en-it': { version: '2.1', files: {
    model: [31561787, '248f47568788ecc351da7e5e07064d4153b4f71e011364ae2c931ffeec4d1cc2', '29ae0d70-5e37-49e8-8da6-3e2c58da61d1.bin'],
    lex: [4133192, '8b21914804625b2777dae7fdb636eb78f02a3eb8b7bceaa50f29ac740961da93', '3730ff60-2291-4c87-888d-2dc4593b20db.bin'],
    vocab: [812724, '3ef0211d4ae6db21440892f180f2019fe2bfc110a330ffa9d2eca9665e4f2bc5', 'd9d5ffa9-b919-4491-9ab6-3dec34459768.spm'] } },
  'en-pt': { version: '2.1', files: {
    model: [31561787, '07892fd2544ee79dcb643615d8f2debb9793fae16842e87c328e27a3dd26a770', '357d1004-e004-4f93-bbb5-b6b90641e9b4.bin'],
    lex: [3970340, 'ccb4c31c9e1899d77a200e71a86958e6ef6c8649627d0bbf3f873b57d9f236bd', 'c4192576-e76a-4edc-9346-1f90af10f6ae.bin'],
    vocab: [816726, 'd9f46182823d5bbc84201252b2dfcac28f63e561f0ec827ed858f241864c9def', 'e5688e52-a5c1-458b-9dbb-459fdcec0b7d.spm'] } },
  'en-tr': { version: '1.0', files: {
    model: [17141051, 'ea3cd4ee09de190df265c78d84260e277a9a8a3ddff05eb55d72afe7fc0fdbf4', 'f48948a5-06b1-465b-a0dc-ea1a1a52323d.bin'],
    lex: [3261300, '3aba0be842bd4c192659c781e6fdce8eb9b2b1fff29a40d22f75da369d59f46f', 'ed96fb89-d560-415b-9391-e5dc8edd13fa.bin'],
    vocab: [798793, 'a220363d60391f7ce3df8ec9785424dbc00c24d5786d1a4308cf8ca3ed3385c2', '462a6fc1-0f2d-4b61-ae3f-147bd9f9d588.spm'] } },
  'en-ru': { version: '2.0', files: {
    model: [42992955, '0ef9a209c5edc46692750e7505b3695655b1c7c3ec73058b641201ef18c481ce', 'a6257317-71eb-4ca0-83ce-279c77f7b613.bin'],
    lex: [2768468, '3587f93c10c1d457f874c2ba7ff4d5e2686fdaf7f3fd179cfefeacab3c6990b9', 'bec0fc43-6cb1-4e63-a37f-7f6653fdda77.bin'],
    vocab: [904455, '56ee63e14e8cb926c394242adc3ed7cc602644c3d33058cff2ce2959d52a6258', 'fcd0f93e-defa-4990-9592-370fb368e81d.spm'] } },
  'en-hi': { version: '1.0', files: {
    model: [17141051, '18682fa6aa1c1b2f78a6fcbcb354755094d623e65436ef7821720c5213e11a49', '32ad63e2-0283-4c87-8fa8-d843c322c87b.bin'],
    lex: [3504820, 'b473f6fe41cdb7c1dbeeb714fc50314feab77b0af2b2da6f7830ee14492dd847', 'e69b3f71-49b1-4e61-83f5-2abf46666476.bin'],
    vocab: [925360, '8017cbf812bae400794c424699b89de90db06ac7a4ca67a420013a9f68b270c1', '5d4cb145-1f61-4913-973f-d7643c06b917.spm'] } },
  'en-zh': { version: '2.2', files: {
    model: [43849787, '4e5accc141373565ddc8fa1565bceaa8d0c3482a82cab8131c719ebcc6c2157c', 'a7ff7d5e-e67e-406c-a34b-a7edea35b10e.bin'],
    lex: [6506248, '4a5e5827788060f1d718a8132b69440929387514a045796e9b77f935db68c055', 'da8fccc0-31df-4665-9703-96d36606e019.bin'],
    srcvocab: [806952, 'bd9b65504acc6d9726dd281f7defc2adb7c2c22d0688fe2f84697de25197c8c5', 'ea98c52c-58dc-45d5-af23-38f2b029d020.spm'],
    trgvocab: [772004, 'aded6993c36e440284d11cec3f6b8aef9c0e43188a772d80be342a713adf223d', 'bddbda68-d4d2-4317-a0a1-119caa47525e.spm'] } },
  'en-ja': { version: '2.3', files: {
    model: [43849787, '59ae659f9bb63e4f81f474fe3c03d3f4499434b5f9e779fab7c12a45f31fd562', '4e19636e-4644-4072-8a05-9ef695d4a3ae.bin'],
    lex: [4128360, 'edfb7eb47b98a2689b804ab3614c31b24f1257aa54b1154da3d85e1ae8152d9f', '87258444-8fac-4d3c-a175-9275e9d10ffa.bin'],
    srcvocab: [796275, '970c98d174fc01e0339fbabbf45af36a4be3f26f819ec1a5ea1189f71e091889', 'cdea5422-fe0d-4941-a653-ca090423e8f8.spm'],
    trgvocab: [827144, '3b3d9f8f3a034d98d0a476f1794fa79c01e4e98a967ceb6777a66ba2d03ec1e1', '5c1a663f-5736-4100-b681-c6737fe79cb5.spm'] } },
  'en-ko': { version: '2.0', files: {
    model: [59504955, '1c310a79b61b8824b2eb26b045db043d92722f3e66ea06998f7c89f48da9f6bc', '4041be52-9e75-41f1-9d4f-04801f112553.bin'],
    lex: [6676356, '7734265822ce315c72334ad538e698ab3900ab8e8f04bd43768d0aecad6b6df7', 'f8a94a6b-264c-4c06-8016-2b57364fbd90.bin'],
    vocab: [1406926, '709bf0e425345e0e92ce41ed84348a1296a2107c92bdb6624404450ffecbd1f9', '2143a895-2f68-4f00-8ebc-40c9563f304d.spm'] } },
  'en-nl': { version: '2.1', files: {
    model: [31561787, '7e8402da61972dc2fdcf7147c7f1e12f7916a6d9349514ee7a731288357575a9', 'f0f9326d-b77a-4c9f-92ac-2c9bc62e16bc.bin'],
    lex: [4030624, 'bb4922718f8ca6d746ad090c0a88110a664dc050ee3f311bce33698b4e1679e9', 'c1f02d64-5e29-4181-b85a-0f70a9ac1c70.bin'],
    vocab: [807708, 'c09588ca5662b230ed65bd39a07f58d9f7dd21c3a19e4aeb1bff39bf3b297c56', 'aea15ce7-3431-4186-b922-29b3f5d687ee.spm'] } },
  'en-pl': { version: '2.1', files: {
    model: [31561787, 'b0b59716bcc8f46b8dc6ab5c32a2732acaad42a5a6d9ae9b472526a1bb0d71d4', '640bd7ef-a977-417f-903c-00b5217cb7de.bin'],
    lex: [3540052, 'd7d7b364673f633763c9f8f2e8ee9c7a184e92f4086e8b84abe870a2a8dbe5d5', '12451e17-4901-4327-b78d-903e9ff7529d.bin'],
    vocab: [821612, '2000f182efa8ce5f69bc3f9e574666b5bc2c0af684eedd32f69d15aa9021ea85', 'dd8a3019-bd2f-405e-b95d-0cce7a29be2d.spm'] } },
  'en-id': { version: '1.0', files: {
    model: [17141051, 'f81f13eef703a4e0650ffc3138a0f4bab7b6c8bfd173ef1b7bda68d16b8bc7e8', '0d494914-73de-49af-804a-a4bd443f0554.bin'],
    lex: [3515428, 'd37f72bcab6e7bc52fd223350f95521b5810bb2486a97275f86077988fced3f4', 'a9610c56-2593-4513-b4ac-954276327788.bin'],
    vocab: [773211, '61bc7db24d3b6de638a02a280580a273fe0c942ecbe8a8204b2f81978211db22', '6c49d51b-167b-4bdc-aab8-2abe32105529.spm'] } }
};

const fileOf = (pair, kind) => `translate/${pair}-${models[pair].version}.${kind}`;
const filesOf = (pair) => Object.entries(models[pair].files).map(([kind, [size, sha256, place]]) => ({ name: fileOf(pair, kind), url: models[pair].marian ? egyptian + place : `${mozilla}translations-models/${place}`, size, sha256 }));
const languages = [...new Set(Object.keys(models).flatMap((pair) => pair.split('-')))].filter((language) => language !== 'en');
const translationPacks = Object.freeze(Object.fromEntries(languages.map((language) => {
  const pairs = Object.keys(models).filter((pair) => pair.split('-').includes(language));
  return [`translate-${language}`, { name: pairs.length > 1 ? `Offline translator: ${languageNames[language]} and English` : `Offline translator: English to ${languageNames[language]}`, group: 'translate',
    detail: `Translates captions without internet${language === 'ar' ? ', also Egyptian Arabic' : ''}.`, source: `Mozilla Firefox Translations${language === 'ar' ? ', and Miscovery from Hugging Face' : ''}`, license: `Mozilla Public License 2.0${language === 'ar' ? ' and Apache License 2.0' : ''}`, files: [...engine, ...pairs.flatMap(filesOf)] }];
})));

// The pairs from one language to another, or nothing when that is not possible.
function pathOf(from, to) {
  if (from === to) return undefined;
  const path = [from, to].includes('en') ? [`${from}-${to}`] : [`${from}-en`, `en-${to}`];
  return path.every((pair) => Object.hasOwn(models, pair)) ? path : undefined;
}
const packsFor = (from, to) => [from, to].filter((language) => language !== 'en').map((language) => `translate-${language}`);

module.exports = { engine, fileOf, models, packsFor, pathOf, translationPacks };
