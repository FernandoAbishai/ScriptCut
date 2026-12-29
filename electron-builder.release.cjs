const baseConfig = require('./electron-builder.self-contained.cjs');
const path = require('node:path');
const { align } = require('./scripts/distribution/native');
const { collectDesktop } = require('./scripts/distribution/notices');

module.exports = {
  ...baseConfig,
  async afterPack(context) {
    const app = path.join(context.appOutDir, 'ScriptCut.app');
    collectDesktop(__dirname, path.join(app, 'Contents', 'Resources', 'LICENSES', 'desktop'));
    align(app);
  },
  directories: {
    output: 'dist/release-candidate/app',
  },
  extraResources: [
    ...baseConfig.extraResources,
    { from: 'LICENSE', to: 'LICENSE' },
    { from: 'THIRD_PARTY_NOTICES.md', to: 'THIRD_PARTY_NOTICES.md' },
    { from: 'ACKNOWLEDGEMENTS.md', to: 'ACKNOWLEDGEMENTS.md' },
    { from: 'LICENSES', to: 'LICENSES' },
  ],
  mac: {
    ...baseConfig.mac,
    target: [{ target: 'dmg', arch: ['arm64'] }],
    artifactName: 'ScriptCut-${version}-${arch}.${ext}',
    hardenedRuntime: false,
    identity: '-',
    notarize: false,
  },
};
