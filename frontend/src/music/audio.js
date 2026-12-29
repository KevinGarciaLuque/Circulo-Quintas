import { voicing } from "./theory.js";
import { encodeWav } from "./files.js";
import { PIECES, barHits, barSeconds, findRhythm } from "./drums.js";
import { planSong } from "./follow.js";

// Una grabación cada 3 semitonos; las notas intermedias se afinan cambiando la velocidad
const RANGES = { piano: [36, 84], guitar: [39, 81] };

let ctx = null;
let output = null;
let voices = [];
let request = 0; // permite cancelar un sonido que aún se está cargando
const cache = {};

function context() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    output = ctx.createDynamicsCompressor(); // evita saturación al sumar notas
    output.connect(ctx.destination);
  }
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}

function load(instrument) {
  cache[instrument] ??= (async () => {
    const [from, to] = RANGES[instrument];
    const samples = [];
    for (let midi = from; midi <= to; midi += 3) samples.push(midi);
    return Promise.all(
      samples.map(async (midi) => {
        const res = await fetch(`${import.meta.env.BASE_URL}samples/${instrument}/${midi}.mp3`);
        if (!res.ok) throw new Error(`No se pudo cargar el sonido (${res.status})`);
        return { midi, buffer: await context().decodeAudioData(await res.arrayBuffer()) };
      })
    );
  })().catch((error) => {
    delete cache[instrument]; // reintentar la próxima vez
    throw error;
  });
  return cache[instrument];
}

// "target" indica dónde suena: en vivo o en la grabación del WAV
const live = () => ({ audio: ctx, destination: output, list: voices });

function note(target, samples, midi, start, duration, volume) {
  const sample = samples.reduce((a, b) => (Math.abs(b.midi - midi) < Math.abs(a.midi - midi) ? b : a));
  const source = target.audio.createBufferSource();
  const gain = target.audio.createGain();
  source.buffer = sample.buffer;
  source.playbackRate.value = 2 ** ((midi - sample.midi) / 12);
  gain.gain.setValueAtTime(volume, start);
  gain.gain.setValueAtTime(volume, start + duration);
  gain.gain.exponentialRampToValueAtTime(0.001, start + duration + 0.3);
  source.connect(gain).connect(target.destination);
  source.start(start);
  source.stop(start + duration + 0.3);
  target.list?.push(source);
}

function schedule(target, samples, instrument, chord, start, duration) {
  const { low, notes } = voicing(chord, instrument);
  if (instrument === "guitar") {
    // Rasgueo: una cuerda detrás de otra
    notes.forEach((midi, i) => note(target, samples, midi, start + i * 0.025, duration - i * 0.025, 0.5));
    return;
  }
  note(target, samples, low, start, duration, 0.6);
  notes.forEach((midi) => note(target, samples, midi, start, duration, 0.5));
}

function loadDrums() {
  cache.drums ??= Promise.all(
    PIECES.map(async (piece) => {
      const res = await fetch(`${import.meta.env.BASE_URL}samples/drums/${piece}.mp3`);
      if (!res.ok) throw new Error(`No se pudo cargar la batería (${res.status})`);
      return [piece, await context().decodeAudioData(await res.arrayBuffer())];
    })
  )
    .then(Object.fromEntries)
    .catch((error) => {
      delete cache.drums;
      throw error;
    });
  return cache.drums;
}

function hit(target, kit, { piece, volume }, time) {
  const source = target.audio.createBufferSource();
  const gain = target.audio.createGain();
  source.buffer = kit[piece];
  gain.gain.value = volume;
  source.connect(gain).connect(target.destination);
  source.start(time);
  target.list?.push(source);
}

// Toca un ritmo en bucle. Devuelve la función que lo detiene, incluso si aún está cargando
export function startDrums(id, bpm, onError) {
  context();
  const rhythm = findRhythm(id);
  const bus = ctx.createGain();
  bus.connect(output);
  const target = { audio: ctx, destination: bus };
  let timer = null;
  let stopped = false;
  loadDrums().then((kit) => {
    if (stopped) return;
    const length = barSeconds(rhythm, bpm);
    const hits = barHits(rhythm, bpm);
    let bar = ctx.currentTime + 0.1;
    if (!rhythm.tempo) hit(target, kit, { piece: "crash", volume: 0.4 }, bar);
    const fill = () => {
      // Se programa con un compás de margen para aguantar pausas del navegador
      while (bar < ctx.currentTime + length) {
        hits.forEach((h) => hit(target, kit, h, Math.max(bar + h.time, ctx.currentTime)));
        bar += length;
      }
    };
    fill();
    timer = setInterval(fill, 100);
  }, onError);
  return () => {
    stopped = true;
    clearInterval(timer);
    // Apagar la salida calla también los golpes ya programados
    bus.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
    setTimeout(() => bus.disconnect(), 300);
  };
}

export function stopAudio() {
  request++;
  voices.forEach((v) => v.stop());
  voices = [];
}

export function preload(instrument) {
  context();
  return load(instrument);
}

// Devuelve false si se canceló antes de empezar a sonar
export async function playSequence(chords, secondsPerChord, instrument, drums) {
  stopAudio();
  const current = request;
  context();
  const [samples, kit] = await Promise.all([load(instrument), drums ? loadDrums() : null]);
  if (current !== request) return false;
  const now = ctx.currentTime + 0.05;
  chords.forEach((c, i) => schedule(live(), samples, instrument, c, now + i * secondsPerChord, secondsPerChord));
  if (drums) {
    const hits = barHits(findRhythm(drums.id), drums.bpm);
    chords.forEach((_, i) => hits.forEach((h) => hit(live(), kit, h, now + i * secondsPerChord + h.time)));
  }
  return true;
}

export const playChord = (chord, instrument) => playSequence([chord], 2, instrument);

function click(time, accent, destination = output) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.frequency.value = accent ? 1600 : 1000;
  gain.gain.setValueAtTime(0.4, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.05);
  osc.connect(gain).connect(destination);
  osc.start(time);
  osc.stop(time + 0.06);
}

// Programa los golpes con antelación para que el pulso no dependa del navegador.
// Devuelve la función que lo detiene
export function startMetronome(bpm, beatsPerBar = 4) {
  context();
  let next = ctx.currentTime + 0.1;
  let beat = 0;
  const timer = setInterval(() => {
    while (next < ctx.currentTime + 0.2) {
      click(Math.max(next, ctx.currentTime), beat % beatsPerBar === 0);
      next += 60 / bpm;
      beat++;
    }
  }, 25);
  return () => clearInterval(timer);
}

export const audioContext = context;

// Toca la canción acorde por acorde y avisa cuál va sonando. Antes marca un compás.
// Devuelve la función que la detiene
export function followSong({ chords, beats, bpm, instrument, rhythm, drums, from = 0, onChord, onEnd, onError }) {
  stopAudio();
  context();
  const bus = ctx.createGain();
  bus.connect(output);
  const target = { audio: ctx, destination: bus };
  const { pulses } = findRhythm(rhythm);
  let timer = null;
  let stopped = false;
  Promise.all([load(instrument), drums ? loadDrums() : null]).then(([samples, kit]) => {
    if (stopped) return;
    const beat = 60 / bpm;
    const start = ctx.currentTime + 0.1;
    const first = start + pulses * beat;
    for (let i = 0; i < pulses; i++) click(start + i * beat, i === 0, bus);
    const { changes, strikes, total } = planSong(beats, from, pulses);
    const hits = kit ? barHits(findRhythm(rhythm), bpm) : [];
    let strike = 0;
    let bar = 0;
    let change = 0;
    const tick = () => {
      const now = ctx.currentTime;
      // Se programa con margen para aguantar pausas del navegador
      const horizon = now + 1.5;
      for (; strike < strikes.length && first + strikes[strike].at * beat < horizon; strike++) {
        const { index, at, length } = strikes[strike];
        schedule(target, samples, instrument, chords[index], first + at * beat, length * beat);
      }
      for (; kit && bar < total && first + bar * beat < horizon; bar += pulses) {
        const left = (total - bar) * beat;
        hits.filter((h) => h.time < left).forEach((h) => hit(target, kit, h, first + bar * beat + h.time));
      }
      let current = null;
      for (; change < changes.length && first + changes[change].at * beat <= now; change++) current = changes[change].index;
      if (current !== null) onChord(current);
      if (now >= first + total * beat) {
        clearInterval(timer);
        onEnd();
      }
    };
    tick();
    timer = setInterval(tick, 30);
  }, onError);
  return () => {
    stopped = true;
    clearInterval(timer);
    bus.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
    setTimeout(() => bus.disconnect(), 400);
  };
}

// Graba la progresión sin reproducirla. Dura justo sus compases, para repetirla en bucle
export async function renderWav({ chords, secondsPerChord, instrument, rhythm, bpm }) {
  context();
  const [samples, kit] = await Promise.all([load(instrument), rhythm ? loadDrums() : null]);
  const rate = 44100;
  const length = Math.round(chords.length * secondsPerChord * rate);
  const offline = new OfflineAudioContext(1, length, rate);
  const target = { audio: offline, destination: offline.destination };
  chords.forEach((chord, i) => {
    schedule(target, samples, instrument, chord, i * secondsPerChord, secondsPerChord);
    if (rhythm) barHits(rhythm, bpm).forEach((h) => hit(target, kit, h, i * secondsPerChord + h.time));
  });
  const data = (await offline.startRendering()).getChannelData(0);
  // Un desvanecido mínimo al final evita un chasquido al repetir
  const fade = Math.min(220, data.length);
  for (let i = 0; i < fade; i++) data[data.length - 1 - i] *= i / fade;
  return encodeWav(data, rate);
}
