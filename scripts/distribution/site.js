// Generate static files that can also open locally via file://, without a server or CDN.
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { root, surface, pin } = require('./release');
const render = require('../../distribution/web/render');

function build(destination = path.join(root, 'dist', 'download')) {
  const release = surface(pin);
  fs.mkdirSync(destination, { recursive: true });
  const copy = (relative, name = path.basename(relative)) =>
    fs.copyFileSync(path.join(root, relative), path.join(destination, name));

  copy('frontend/public/brand/scriptcut-mark.svg');
  for (const view of ['transcript', 'clips', 'workspace']) copy('docs/assets/scriptcut-1-' + view + '.png');
  for (const file of ['download.css', 'demo.js']) copy('distribution/web/' + file);
  const example = path.join(root, 'samples/transcript-basics');
  const words = JSON.parse(fs.readFileSync(path.join(example, 'project.json'), 'utf8')).words
    .map(({ word, start, end }) => ({ word, start, end }));
  const rate = 24000;
  const pcm = execFileSync('ffmpeg', ['-nostdin', '-loglevel', 'error', '-i', path.join(example, 'First-edit.mp4'),
    '-vn', '-ac', '1', '-ar', String(rate), '-f', 's16le', '-'], { maxBuffer: 1024 * 1024 });
  if (pcm.length / 2 / rate < words.at(-1).end) throw new Error('Practice audio is truncated');
  const sample = { rate, words, audio: pcm.toString('base64') };
  fs.writeFileSync(path.join(destination, 'sample.js'), 'window.scriptcutSample = ' + JSON.stringify(sample) + ';\n');
  fs.writeFileSync(path.join(destination, '.nojekyll'), '');
  fs.writeFileSync(path.join(destination, 'index.html'), render(release, 'en'));
  fs.writeFileSync(path.join(destination, 'es.html'), render(release, 'es'));
  return destination;
}

if (require.main === module) console.log('Download site ready in', build());
module.exports = { build };
