// Inspect deployment targets without running any code in the app.
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const magic = new Set(['cffaedfe', 'feedfacf', 'cefaedfe', 'feedface', 'cafebabe', 'cafebabf', 'bebafeca', 'bfbafeca']);

function* binaries(folder) {
  for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
    const file = path.join(folder, entry.name);
    if (entry.isDirectory()) yield* binaries(file);
    if (!entry.isFile()) continue; // Ignore symlinks into versioned frameworks.
    const fd = fs.openSync(file, 'r');
    const bytes = Buffer.alloc(4);
    try {
      fs.readSync(fd, bytes, 0, 4, 0);
    } finally {
      fs.closeSync(fd);
    }
    if (magic.has(bytes.toString('hex'))) yield file;
  }
}

function parseTarget(output) {
  const target = output.match(/\bplatform\s+MACOS\s+minos\s+([\d.]+)/)
    || output.match(/\bLC_VERSION_MIN_MACOSX\s+cmdsize\s+\d+\s+version\s+([\d.]+)/);
  if (!target || !/^\d+\.\d+(\.\d+)?$/.test(target[1])) throw new Error('No macOS arm64 deployment target');
  return target[1];
}

function compare(a, b) {
  const left = a.split('.').map(Number);
  const right = b.split('.').map(Number);
  for (const i of [0, 1, 2]) {
    const delta = (left[i] || 0) - (right[i] || 0);
    if (delta) return delta;
  }
  return 0;
}

function inspect(app) {
  const contents = path.join(app, 'Contents');
  const plist = path.join(contents, 'Info.plist');
  const run = (program, args) => execFileSync(program, args, { encoding: 'utf8' }).trim();
  const info = JSON.parse(run('/usr/bin/plutil', ['-convert', 'json', '-o', '-', plist]));
  if (info.CFBundleIdentifier !== 'com.fernandoabishai.scriptcut') throw new Error('Expected ScriptCut.app');
  const tool = run('/usr/bin/xcrun', ['--find', 'vtool']);
  const targets = {};
  for (const file of binaries(contents)) {
    const name = path.relative(contents, file);
    try {
      targets[name] = parseTarget(run(tool, ['-arch', 'arm64', '-show-build', file]));
    } catch (error) {
      throw new Error(`Could not inspect ` + name + ': ' + error.message);
    }
  }
  for (const required of ['MacOS/ScriptCut', 'Resources/bin/darwin-arm64/ffmpeg', 'Resources/bin/darwin-arm64/ffprobe']) {
    if (!targets[required]) throw new Error('Missing required native component ' + required);
  }
  const declared = info.LSMinimumSystemVersion;
  if (!/^\d+\.\d+(\.\d+)?$/.test(declared)) throw new Error('Missing minimum version in Info.plist');
  const minimum = [declared, ...Object.values(targets)].sort(compare).at(-1);
  return {
    version: info.CFBundleShortVersionString,
    declared,
    minimum,
    targets,
    limitingFiles: Object.keys(targets).filter(file => compare(targets[file], minimum) === 0),
  };
}

// electron-builder invokes this on the staged app before signing. Never rewrite a downloaded DMG.
function align(app) {
  const report = inspect(app);
  if (compare(report.minimum, report.declared) > 0) {
    execFileSync('/usr/bin/plutil', ['-replace', 'LSMinimumSystemVersion', '-string', report.minimum,
      path.join(app, 'Contents', 'Info.plist')]);
  }
  console.log('Checked', Object.keys(report.targets).length, 'native files. Minimum macOS', report.minimum);
}

if (require.main === module) {
  if (!process.argv[2]) throw new Error('Specify a path to ScriptCut.app');
  console.log(JSON.stringify(inspect(path.resolve(process.argv[2])), null, 2));
}

module.exports = { align, compare, inspect, parseTarget };
