const icons = {
  arrow: '<path d="M5 19 19 5M7 5h12v12"/>',
  download: '<path d="M12 2v19m-8-8 8 8 8-8"/>',
  reset: '<path d="m8 3-6 6 6 6M3 9h12a6 6 0 1 1 0 12h-3"/>',
  wave: '<path d="M2 11v2m5-6v10m5-15v20m5-16v12m5-8v4" stroke-width="3"/>',
  cut: '<circle cx="5.5" cy="5.5" r="3.5"/><circle cx="5.5" cy="18.5" r="3.5"/><path d="m8 8 13 13M8 16 21 3"/>',
  play: '<path d="M6 3 20 12 6 21Z" fill="currentColor"/>',
  pause: '<path d="M8 5v14m8-14v14" stroke-width="5"/>',
  plus: '<path d="M4 12h16M12 4v16"/>',
};
function icon(name) {
  return `<svg aria-hidden="true" viewBox="0 0 24 24" class="i-${name}" fill="none" stroke="currentColor"
    stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round">${icons[name]}</svg>`;
}

module.exports = function render(r, lang) {
  const t = (en, es) => lang === 'es' ? es : en;
  const project = r.github;
  const base = 'https://blog.triherm.com/ScriptCut/';
  const canonical = base + t('', 'es.html');
  const docs = project + '/blob/main/docs/';
  const verify = docs + 'VERIFY_RELEASE.md';
  const exportGuide = t(docs + 'FIRST_EXPORT.md', project + '/blob/main/README.es.md#tu-primera-edición');
  const copy = t('Turn a recording into a finished video, a short clip or a podcast. Edit the transcript on your Mac.',
    'Convierte una grabación en un vídeo, un clip o un pódcast. Edita la transcripción en tu Mac.');
  const views = [
    ['transcript', t('Transcript', 'Transcripción'),
      t('Select words to cut a passage. The waveform shows where the edit lands.',
        'Selecciona las palabras que quieras quitar. La onda te indica dónde cae el corte.')],
    ['clips', 'Clips',
      t('Turn a chapter into a clip. Check its timing and framing before exporting.',
        'Convierte un capítulo en un clip. Revisa la duración y el encuadre antes de exportar.')],
    ['workspace', t('Export', 'Exportar'),
      t('Keep chapters in sync as you cut. This build saves captions in a separate SRT file.',
        'Los capítulos se ajustan a los cortes. Esta versión guarda los subtítulos en un archivo SRT aparte.')],
  ];
  const integrity = t('Check your download', 'Verifica la descarga');
  return `<!doctype html>
<html lang="${lang}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="dark">
  <meta name="referrer" content="no-referrer">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self'; script-src 'self'; img-src 'self'; connect-src 'none'; base-uri 'none'; form-action 'none'">
  <title>ScriptCut · ${t('Edit video by editing the transcript', 'Edita el vídeo desde la transcripción')}</title>
  <meta name="description" content="${copy}">
  <meta property="og:title" content="ScriptCut · ${t('Edit video by editing the transcript', 'Edita el vídeo desde la transcripción')}">
  <meta property="og:description" content="${copy}">
  <meta property="og:type" content="website">
  <meta property="og:url" content="${canonical}">
  <meta property="og:image" content="${base}scriptcut-1-transcript.png">
  <meta property="og:image:alt" content="ScriptCut · ${views[0][2]}">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="canonical" href="${canonical}">
  <link rel="alternate" hreflang="en" href="index.html">
  <link rel="alternate" hreflang="es" href="es.html">
  <link rel="icon" href="scriptcut-mark.svg">
  <link rel="stylesheet" href="download.css">
  <script src="sample.js" defer></script>
  <script src="demo.js" defer></script>
</head>
<body id="top">
  <header>
    <a class="brand" href="#top"><img src="scriptcut-mark.svg" alt="" width="60" height="60">ScriptCut</a>
    <nav aria-label="${t('Main', 'Principal')}">
      <a href="#workspace">${t('Workspace','Editor')}</a>
      <a href="#install">${t('Install','Instalar')}</a>
      <a href="${project}">GitHub ${icon('arrow')}</a>
      <a class="switch" lang="${t('es','en')}" href="${t('es.html','index.html')}">${t('Español','English')}</a>
    </nav>
  </header>
  <main>
    <section class="hero" aria-labelledby="heading">
      <div class="intro">
        <h1 id="heading">${t('Edit the words.', 'Edita el texto.')}<br><em>${t('Hear the cut.', 'Oye el corte.')}</em></h1>
        <p>${copy}</p>
        <a class="primary" href="${r.dmg}">${icon('download')} ${t('Download for Mac', 'Descargar para Mac')}</a>
        <p class="note">Apple Silicon · macOS ${r.os}+ · ${t('Free alpha','Alfa gratis')} · ${r.sizeMB} MB<br>
          ${t('Not notarized.', 'Sin notarización.')} <a href="#verify">${integrity} ${icon('arrow')}</a>
        </p>
      </div>
      <div class="demo" aria-labelledby="try">
        <div class="demo-head"><h2 id="try">${icon('wave')} ${t('Try a cut', 'Prueba un corte')}</h2>
          <button id="reset" type="button">${icon('reset')} ${t('Reset','Reiniciar')}</button>
        </div>
        <p id="hint" class="sr">${t('Select a word, cut or restore it and press Play. The demo uses the included English recording.',
          'Selecciona una palabra, córtala o recupérala y pulsa Reproducir. La demo usa la grabación de ejemplo en inglés.')}</p>
        <div id="words" lang="en" role="group" aria-describedby="hint" aria-label="${t('Sample transcript', 'Transcripción de ejemplo')}"></div>
        <noscript>${t('Enable JavaScript to try the sample.', 'Activa JavaScript para probar el ejemplo.')}</noscript>
        <div class="track">
          <canvas id="wave" aria-hidden="true"></canvas>
          <input type="range" id="seek" min="0" step="0.01" value="0" aria-label="${t('Playback position', 'Posición de reproducción')}">
          <div id="ruler" aria-hidden="true"></div>
        </div>
        <div class="transport">
          <button id="play" type="button" aria-label="${t('Play','Reproducir')}" aria-pressed="false">
            ${icon('play')}${icon('pause')}
          </button>
          <span id="time"></span>
          <button type="button" id="edit">${icon('cut')}${icon('reset')} <span>${t('Cut word','Cortar')}</span></button>
        </div>
        <div class="sr" role="status" id="spoken"></div>
      </div>
    </section>
    <section id="workspace">
      <div class="section-head">
        <h2>${t('Inside ScriptCut','Así es ScriptCut')}</h2>
        <div role="tablist" aria-label="${t('Workspace views','Vistas del editor')}">
          ${views.map(([id, label], i) => `<button type="button" role="tab" id="tab-${id}" aria-controls="view-${id}" aria-selected="${i === 0}" tabindex="${i ? -1 : 0}">${label}</button>`).join('')}
        </div>
      </div>
      ${views.map(([id, label, caption], i) => `<figure id="view-${id}" role="tabpanel" aria-labelledby="tab-${id}" ${i ? 'hidden' : ''}>
        <a href="scriptcut-1-${id}.png" aria-label="${t('Full size','Ampliar')} · ${label}">
          <img src="scriptcut-1-${id}.png" alt="ScriptCut · ${label}" width="1360" height="820">
        </a>
        <figcaption>${caption}</figcaption>
      </figure>`).join('')}
    </section>
    <section id="install">
      <h2>${t('Install on your Mac','Instala en tu Mac')}</h2>
      <div>
        <details id="verify">
          <summary>${t('Download and verify','Descarga y verificación')} ${icon('plus')}</summary>
          <p><a href="${r.dmg}">${r.artifact.filename}</a> · <a href="${r.release}">${t('Release notes','Notas de la versión')}</a></p>
          <p>${t('Compare your DMG with the published SHA-256 on this device. The file stays on your Mac.',
            'Compara el DMG con el SHA-256 publicado. El archivo se queda en tu Mac.')}</p>
          <code>${r.artifact.sha256}</code>
          <label class="file">${t('Select a DMG to check','Selecciona el DMG para comprobarlo')}
            <input type="file" id="check" accept=".dmg" data-bytes="${r.artifact.bytes}" data-sha256="${r.artifact.sha256}">
          </label>
          <output for="check" id="result" aria-live="polite"></output>
          <p><a href="${verify}">${t('Verify the build with GitHub CLI','Verifica el origen con GitHub CLI')}</a> · <a href="${r.sums}">SHA256SUMS.txt</a></p>
        </details>
        <details>
          <summary>${t('Open for the first time','Primera apertura')} ${icon('plus')}</summary>
          <p>${t('Open the DMG, drag ScriptCut to Applications and eject the disk image. Start ScriptCut from Applications.',
            'Abre el DMG, arrastra ScriptCut a Aplicaciones y expulsa la imagen de disco. Abre la app desde Aplicaciones.')}</p>
          <p>${t('This alpha has an ad hoc signature without Apple Developer ID or notarization. If macOS blocks launch, check the file and follow the',
            'La alfa lleva firma ad hoc, sin Developer ID ni notarización de Apple. Si macOS bloquea la apertura, comprueba el archivo y sigue la')}
            <a href="${verify}">${t('verification guide','guía de verificación')}</a>.</p>
          <p>${t('Choose','La interfaz está en inglés. Selecciona')} <strong>Try sample project</strong> ${t('to edit offline.','para editar sin conexión.')}
            <a href="${project}/tree/main/samples/transcript-basics">${t('Sample credits','Créditos del ejemplo')} · CC0</a></p>
        </details>
        <details>
          <summary>${t('Updates and privacy','Actualizaciones y privacidad')} ${icon('plus')}</summary>
          <p>${t('The first transcription downloads Whisper Base','La primera transcripción descarga Whisper Base')} (≈ ${r.modelMB} MB).
            ${t('Editing and export run locally. Optional external AI features can send transcript or prompt text to your provider.',
              'La edición y exportación se hacen en tu Mac. Las funciones opcionales de IA externa pueden enviar texto al proveedor que elijas.')}</p>
          <p>${t('Back up your project and recording before updating. Follow the same installation method.',
            'Copia el proyecto y el original antes de actualizar. Usa el mismo método de instalación.')}
            <a href="${docs}INSTALL.md#updating-scriptcut">${t('Update instructions','Cómo actualizar')} · Homebrew</a></p>
        </details>
      </div>
    </section>
  </main>
  <footer><b>ScriptCut</b><nav aria-label="${t('Resources','Recursos')}">
    <a href="${r.source}">${t('Source','Código')}</a>
    <a href="${exportGuide}">${t('First export','Primera edición')}</a>
    <a href="${project}/issues/new?template=beta_feedback.yml">${t('Feedback','Comentarios')}</a>
  </nav></footer>
</body>
</html>`;
};
