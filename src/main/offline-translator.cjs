// The translator that works on this computer without internet. It is not part of Cutroom yet: this is the one place where it belongs.
// `ways` names the pairs of languages that are ready, such as "ar-en", and `translate` answers { texts } as the other ways do.
function createOfflineTranslator() {
  return {
    ways: async () => [],
    async translate() { throw new Error('The translator for work without internet is not on this computer.'); }
  };
}

module.exports = { createOfflineTranslator };
