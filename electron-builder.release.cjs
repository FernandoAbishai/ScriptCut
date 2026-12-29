const baseConfig = require('./electron-builder.self-contained.cjs');
const path = require('node:path');
const { align } = require('./scripts/distribution/native');
const { collectDesktop } = require('./scripts/distribution/notices');

module.exports = {
  ...baseConfig,
  // The extracted Electron distribution is also present on a clean npm ci.
  // electron-builder removes its notices when renaming Electron.app.
  async afterExtract(context) {
    collectDesktop(__dirname, context.appOutDir, context.packager.info.framework.version);
  },
  async afterPack(context) {
    const app = path.join(context.appOutDir, 'ScriptCut.app');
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
