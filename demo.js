'use strict';
const byId = id => document.getElementById(id);
const local = (en, es) => document.documentElement.lang === 'es' ? es : en;

function connectTabs() {
  const tabs = Array.from(document.querySelectorAll('[role="tab"]'));
  function select(active) {
    for (const tab of tabs) {
      const chosen = tab === active;
      tab.setAttribute('aria-selected', String(chosen));
      tab.tabIndex = chosen ? 0 : -1;
      byId(tab.getAttribute('aria-controls')).hidden = !chosen;
    }
  }
  tabs.forEach((tab, index) => {
    tab.onclick = () => select(tab);
    tab.onkeydown = event => {
      const next = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: tabs.length - 1 }[event.key];
      if (typeof next !== 'number') return;
      event.preventDefault();
      const target = tabs[(next + tabs.length) % tabs.length];
      select(target);
      target.focus();
    };
  });
  const reveal = () => {
    if (location.hash === '#verify') byId('verify').open = true;
  };
  document.querySelector('a[href="#verify"]').addEventListener('click', () => { byId('verify').open = true; });
  window.addEventListener('hashchange', reveal);
  reveal();
}

function connectVerification() {
  const picker = byId('check');
  const result = byId('result');
  let attempt = 0;
  picker.onchange = async () => {
    const current = ++attempt;
    const file = picker.files[0];
    const show = (status, message) => {
      if (current !== attempt) return;
      result.dataset.status = status;
      result.textContent = message;
    };
    if (!file) return show('', '');
    const mismatch = local('Mismatch. Do not open this file. Check the version and download again from GitHub.',
      'No coincide. No abras el archivo. Comprueba la versión y vuelve a descargarlo de GitHub.');
    if (file.size !== Number(picker.dataset.bytes)) return show('fail', mismatch);
    show('working', local('Checking on your device…', 'Verificando en tu dispositivo…'));
    try {
      if (!window.crypto?.subtle) throw new Error('Unavailable');
      const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
      const hash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
      if (hash !== picker.dataset.sha256) return show('fail', mismatch);
      show('pass', local('SHA-256 matches this release. The app is still unnotarized.',
        'El SHA-256 coincide con esta versión. La app sigue sin notarización.'));
    } catch {
      show('fail', local('Could not check this file. Use the command-line guide below.',
        'No se pudo comprobar el archivo. Usa la guía de verificación de abajo.'));
    }
  };
}

// Keep original word times intact. Rebuild a short PCM preview from the remaining sample ranges.
function editSample(pcm, words, rate, removed) {
  const audio = new Float32Array(pcm.length);
  const times = [];
  let cursor = 0;
  let shift = 0;
  for (const [i, word] of words.entries()) {
    const start = Math.round(word.start * rate);
    const end = Math.round(word.end * rate);
    if (removed.has(i)) {
      audio.set(pcm.subarray(cursor, start), cursor - shift);
      cursor = end;
      times.push({ start: (start - shift) / rate, end: (start - shift) / rate });
      shift += end - start;
    } else {
      times.push({ start: (start - shift) / rate, end: (end - shift) / rate });
    }
  }
  audio.set(pcm.subarray(cursor), cursor - shift);
  const samples = audio.subarray(0, pcm.length - shift);
  // Short fades at edit boundaries prevent a discontinuity from popping in the demo.
  for (const i of removed) {
    if (removed.has(i - 1)) continue;
    const boundary = Math.round(times[i].start * rate);
    const length = Math.round(rate * 0.004);
    for (let n = 0; n < length; n++) {
      if (boundary + n < samples.length) samples[boundary + n] *= n / length;
      if (boundary > n) samples[boundary - n - 1] *= n / length;
    }
  }
  return { samples, times, duration: samples.length / rate };
}

function connectDemo({ words, audio, rate }) {
  const bytes = Uint8Array.from(atob(audio), c => c.charCodeAt(0));
  const pcm = Float32Array.from(new Int16Array(bytes.buffer), value => value / 32768);
  const removed = new Set();
  const transcript = byId('words');
  const edit = byId('edit');
  const play = byId('play');
  const seek = byId('seek');
  const wave = byId('wave');
  const ruler = byId('ruler');
  const time = byId('time');
  const canvas = wave.getContext('2d');
  const clock = new Intl.NumberFormat(document.documentElement.lang, {
    minimumFractionDigits: 1, maximumFractionDigits: 1,
  });
  let selected = 0;
  let position = 0;
  let track;
  let peaks = [];
  let context;
  let source;
  let startTime;
  let frame;
  let activeIndex = -1;
  let sequence = 0;

  const buttons = words.map(({ word }, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = word;
    button.onclick = () => choose(index);
    button.onkeydown = event => {
      if (event.key === 'Delete' || event.key === 'Backspace') {
        event.preventDefault();
        choose(index);
        edit.click();
      }
    };
    transcript.append(button, ' ');
    return button;
  });

  function choose(index) {
    selected = index;
    buttons.forEach((b, i) => {
      b.setAttribute('aria-pressed', String(i === index));
      b.classList.toggle('removed', removed.has(i));
      b.setAttribute('aria-label', words[i].word + (removed.has(i) ? ' (cut)' : ''));
    });
    edit.disabled = removed.size === words.length - 1 && !removed.has(index);
    edit.querySelector('span').textContent = removed.has(index)
      ? local('Restore', 'Restaurar') : local('Cut word', 'Cortar');
    edit.setAttribute('aria-label', edit.textContent.trim() + ' · ' + words[index].word);
    edit.classList.toggle('restore', removed.has(index));
  }

  function draw() {
    const { width, height } = wave;
    const dpr = window.devicePixelRatio || 1;
    canvas.clearRect(0, 0, width, height);
    const progress = position / track.duration;
    const dx = width / peaks.length;
    canvas.lineWidth = Math.max(1, dx * .64);
    canvas.lineCap = 'round';
    for (const [i, value] of peaks.entries()) {
      const x = dx * (i + .5);
      const amplitude = Math.max(0.7 * dpr, (height * .39) * value);
      canvas.strokeStyle = i / peaks.length < progress ? '#bba3ff' : '#7be0c9';
      canvas.beginPath();
      canvas.moveTo(x, height / 2 - amplitude);
      canvas.lineTo(x, height / 2 + amplitude);
      canvas.stroke();
    }
    const x = 4 * dpr + progress * (width - 8 * dpr);
    canvas.lineWidth = 2 * dpr;
    canvas.strokeStyle = canvas.fillStyle = '#fff';
    canvas.beginPath();
    canvas.moveTo(x, height * .06);
    canvas.lineTo(x, height);
    canvas.stroke();
    canvas.beginPath();
    canvas.arc(x, height - dpr * 4, dpr * 4, 0, 2 * Math.PI);
    canvas.fill();
  }

  function resize() {
    const dpr = window.devicePixelRatio || 1;
    wave.width = Math.round(wave.clientWidth * dpr);
    wave.height = Math.round(wave.clientHeight * dpr);
    const count = Math.max(1, Math.floor(wave.clientWidth / 6));
    const stride = track.samples.length / count;
    peaks = Array.from({ length: count }, (_, i) => {
      let peak = 0;
      for (let k = Math.floor(i * stride); k < Math.floor((i + 1) * stride); k++) {
        peak = Math.max(peak, Math.abs(track.samples[k]));
      }
      return peak;
    });
    const scale = Math.max(...peaks, .001);
    peaks = peaks.map(v => v / scale);
    draw();
  }

  function display(t) {
    position = Math.max(0, Math.min(t, track.duration));
    seek.value = position;
    const text = clock.format(position) + ' / ' + clock.format(track.duration) + ' s';
    if (time.textContent !== text) time.textContent = text;
    seek.setAttribute('aria-valuetext', position.toFixed(2) + ' s / ' + track.duration.toFixed(2) + ' s');
    const active = track.times.findIndex(word => position >= word.start && position < word.end);
    if (active !== activeIndex) {
      buttons[activeIndex]?.classList.remove('playing');
      buttons[active]?.classList.add('playing');
      activeIndex = active;
    }
    draw();
  }

  function refresh(t) {
    track = editSample(pcm, words, rate, removed);
    seek.max = track.duration;
    ruler.replaceChildren();
    const step = track.duration < 5 ? 1 : 2;
    for (let i = 0; i <= track.duration; i += step) {
      const mark = document.createElement('span');
      mark.textContent = i + 's';
      mark.style.left = Math.min(99, 100 * i / track.duration) + '%';
      ruler.append(mark);
    }
    choose(selected);
    display(t);
    resize();
  }

  function stop() {
    sequence++;
    cancelAnimationFrame(frame);
    if (source) {
      source.onended = null;
      source.stop();
      source.disconnect();
      source = null;
    }
    play.setAttribute('aria-label', local('Play', 'Reproducir'));
    play.setAttribute('aria-pressed', 'false');
  }

  async function start() {
    const current = ++sequence;
    try {
      context ??= new AudioContext();
      await context.resume();
      if (current !== sequence) return;
      if (position >= track.duration - .01) display(0);
      const buffer = context.createBuffer(1, track.samples.length, rate);
      buffer.copyToChannel(track.samples, 0);
      source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(context.destination);
      startTime = context.currentTime - position;
      source.onended = () => { if (current === sequence) { stop(); display(track.duration); } };
      source.start(0, position);
      play.setAttribute('aria-label', local('Pause', 'Pausar'));
      play.setAttribute('aria-pressed', 'true');
      const tick = () => {
        display(context.currentTime - startTime);
        frame = requestAnimationFrame(tick);
      };
      tick();
    } catch {
      stop();
      const message = byId('spoken');
      message.className = 'error';
      message.textContent = local('Audio is unavailable. Try a browser with Web Audio enabled.',
        'El audio no está disponible. Usa un navegador con Web Audio habilitado.');
    }
  }

  function change(action) {
    const playing = Boolean(source);
    stop();
    action();
    if (playing) start();
  }
  play.onclick = () => source ? stop() : start();
  seek.oninput = () => change(() => display(Number(seek.value)));
  edit.onclick = () => change(() => {
    const restore = removed.has(selected);
    if (restore) removed.delete(selected);
    else removed.add(selected);
    const cue = track.times[selected].start;
    refresh(Math.max(0, cue - .65));
    byId('spoken').textContent = (restore ? local('Restored ', 'Se recuperó ') : local('Cut ', 'Se quitó ')) +
      words[selected].word + ' · ' + track.duration.toFixed(2) + ' s';
  });
  byId('reset').onclick = () => {
    stop();
    removed.clear();
    selected = 0;
    refresh(0);
    byId('spoken').textContent = local('Original restored', 'Original restaurado');
  };
  window.addEventListener('pagehide', stop);
  refresh(0);
  new ResizeObserver(resize).observe(wave);
}

if (typeof document !== 'undefined') {
  connectTabs();
  connectVerification();
  connectDemo(window.scriptcutSample);
}
if (typeof module !== 'undefined') module.exports = { editSample };
