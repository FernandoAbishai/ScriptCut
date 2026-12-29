const fs = require('node:fs');
const path = require('node:path');

const isNotice = /^(licen[cs]es?|copying|copyright|notice|patents)([.-].*)?$/i;

function copyNotices(source, dest) {
  const names = fs.readdirSync(source, { withFileTypes: true })
    .filter(entry => entry.isFile() && isNotice.test(entry.name))
    .map(entry => entry.name).sort();
  fs.mkdirSync(dest, { recursive: true });
  for (const name of names) fs.copyFileSync(path.join(source, name), path.join(dest, name));
  return names;
}

function writeIndex(destination, records) {
  fs.mkdirSync(destination, { recursive: true });
  fs.writeFileSync(path.join(destination, 'inventory.json'), JSON.stringify(records, null, 2) + '\n');
}

// Capture the actual kegs used for this build before changing their Mach-O load paths.
// A formula, source URL and notices are inventory, not a corresponding-source archive.
function collectMedia(files, destination) {
  const grouped = new Map();
  const unknown = [];
  for (const [original, { target }] of files) {
    const real = fs.realpathSync(original);
    const [keg, formula] = real.match(/.*\/Cellar\/([^/]+)\/[^/]+(?=\/)/) || [];
    if (!keg || !/^[a-zA-Z0-9@+_.-]+$/.test(formula) || formula === '..' || formula === '.') {
      unknown.push(path.basename(target));
      continue;
    }
    if (!grouped.has(keg)) grouped.set(keg, { formula, files: [] });
    grouped.get(keg).files.push(path.basename(target));
  }

  const components = [];
  for (const [keg, { formula, files: names }] of grouped) {
    const dest = path.join(destination, formula);
    if (components.some(row => row.formula === formula)) throw new Error('Multiple keg versions for ' + formula);
    const notices = copyNotices(keg, dest);
    const recipe = path.join(keg, '.brew', formula + '.rb');
    const hasRecipe = fs.existsSync(recipe);
    if (hasRecipe) fs.copyFileSync(recipe, path.join(dest, 'formula.rb.txt'));
    const sbom = path.join(keg, 'sbom.spdx.json');
    const packages = fs.existsSync(sbom) ? JSON.parse(fs.readFileSync(sbom, 'utf8')).packages : [];
    const archive = packages?.find(row => row.name === formula && row.SPDXID?.endsWith('-src'));
    const source = archive?.downloadLocation;
    const sha256 = archive?.checksums?.find(row => row.algorithm === 'SHA256')?.checksumValue;
    components.push({
      formula, version: path.basename(keg), files: names.sort(), notices, hasRecipe,
      license: archive?.licenseConcluded || null,
      source: /^https:\/\/[a-z0-9.-]+\/[^?#\s]+$/i.test(source) ? source : null,
      sha256: /^[a-f0-9]{64}$/.test(sha256) ? sha256 : null,
    });
  }
  const report = { components, unknown: unknown.sort() };
  writeIndex(destination, report);
  return report;
}

function collectDesktop(root, destination) {
  const frontend = path.join(root, 'frontend');
  const lock = JSON.parse(fs.readFileSync(path.join(frontend, 'package-lock.json'), 'utf8'));
  const packages = [];
  for (const [key, value] of Object.entries(lock.packages)) {
    if (!key || value.dev) continue;
    if (!/^node_modules\/(?:@[\w.-]+\/)?[\w.-]+(?:\/node_modules\/(?:@[\w.-]+\/)?[\w.-]+)*$/.test(key) ||
        key.split('/').includes('..')) throw new Error('Unexpected package path ' + key);
    const folder = path.join(frontend, key);
    const actual = JSON.parse(fs.readFileSync(path.join(folder, 'package.json'), 'utf8'));
    if (actual.version !== value.version) throw new Error('Frontend lock mismatch for ' + key);
    const target = key.replaceAll('node_modules/', '');
    const notices = copyNotices(folder, path.join(destination, 'frontend', target));
    if (!notices.length) throw new Error('Review missing license for ' + key);
    packages.push({ name: actual.name, version: value.version, license: value.license, notices });
  }
  const electron = path.join(root, 'node_modules/electron/dist');
  const version = fs.readFileSync(path.join(electron, 'version'), 'utf8').trim();
  const expected = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8')).packages['node_modules/electron'].version;
  if (version !== expected) throw new Error('Electron notice version does not match the lock');
  const notices = copyNotices(electron, path.join(destination, 'electron'));
  if (!notices.includes('LICENSE') || !notices.includes('LICENSES.chromium.html')) {
    throw new Error('Electron/Chromium notices are incomplete');
  }
  writeIndex(destination, { electron: { version, notices }, packages });
}

module.exports = { collectDesktop, collectMedia };
