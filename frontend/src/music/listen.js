// Reconoce si lo que suena en el micrófono es un acorde concreto
import { chordNotes } from "./theory.js";

export const SIZE = 16384; // muestras por lectura (unas 3 décimas de segundo)
const LOW = 40; // Mi2, la cuerda más grave
const HIGH = 100;
const FLOOR = 0.02;
const STANDOUT = 3;
const NOTES = 45; // notas que se buscan como tocadas: Mi2 a Do6
// Semitonos a los que caen los armónicos de una cuerda, y cuánto suelen sonar
const HARMONICS = [[0, 1], [12, 0.6], [19, 0.45], [24, 0.35], [28, 0.25], [31, 0.2], [34, 0.15], [36, 0.12]];

// Transformada rápida de Fourier (tamaño potencia de 2); devuelve las magnitudes
function spectrum(samples) {
  const n = samples.length;
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  for (let i = 0, j = 0; i < n; i++) {
    re[j] = samples[i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1)));
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
  }
  for (let length = 2; length <= n; length <<= 1) {
    const angle = (-2 * Math.PI) / length;
    const [stepRe, stepIm] = [Math.cos(angle), Math.sin(angle)];
    for (let start = 0; start < n; start += length) {
      for (let k = 0, wr = 1, wi = 0; k < length / 2; k++) {
        const a = start + k;
        const b = a + length / 2;
        const tr = re[b] * wr - im[b] * wi;
        const ti = re[b] * wi + im[b] * wr;
        re[b] = re[a] - tr;
        im[b] = im[a] - ti;
        re[a] += tr;
        im[a] += ti;
        [wr, wi] = [wr * stepRe - wi * stepIm, wr * stepIm + wi * stepRe];
      }
    }
  }
  return Float64Array.from({ length: n / 2 }, (_, i) => Math.hypot(re[i], im[i]) / n);
}

// Cuánto suena cada semitono, sumando los picos del espectro
function semitones(samples, sampleRate, a4) {
  const magnitude = spectrum(samples);
  const levels = new Float64Array(HIGH - LOW + 1);
  const top = Math.ceil((4000 * samples.length) / sampleRate);
  let loudest = 0;
  for (let i = 2; i < top; i++) loudest = Math.max(loudest, magnitude[i]);
  for (let i = 30; i < top; i++) {
    const [left, peak, right] = [magnitude[i - 1], magnitude[i], magnitude[i + 1]];
    if (peak < loudest * FLOOR || peak < left || peak < right) continue;
    // El ruido de alrededor no cuenta: un pico de una nota sobresale de él
    let around = 0;
    for (let k = i - 25; k <= i + 25; k++) around += magnitude[k];
    around /= 51;
    if (peak < around * STANDOUT) continue;
    const shift = left - 2 * peak + right ? (left - right) / (2 * (left - 2 * peak + right)) : 0;
    const midi = Math.round(69 + 12 * Math.log2(((i + shift) * sampleRate) / samples.length / a4));
    if (midi >= LOW && midi <= HIGH) levels[midi - LOW] += peak - around;
  }
  return levels;
}

const column = (note) => HARMONICS.map(([up, level]) => [note + up, level]).filter(([at]) => at <= HIGH - LOW);
const COLUMNS = Array.from({ length: NOTES }, (_, note) => column(note));

// Cuánto de cada nota de "notes" hace falta para explicar lo que suena, contando
// sus armónicos (mínimos cuadrados sin valores negativos)
function fit(heard, notes, steps) {
  const played = new Float64Array(NOTES);
  for (const note of notes) played[note] = 0.01;
  const target = notes.map((note) => COLUMNS[note].reduce((sum, [at, level]) => sum + level * heard[at], 0));
  const model = new Float64Array(heard.length);
  const rebuild = () => {
    model.fill(0);
    for (const note of notes) for (const [at, level] of COLUMNS[note]) model[at] += level * played[note];
  };
  for (let step = 0; step < steps; step++) {
    rebuild();
    notes.forEach((note, i) => {
      let predicted = 0;
      for (const [at, level] of COLUMNS[note]) predicted += level * model[at];
      played[note] *= target[i] / (predicted + 1e-12);
    });
  }
  rebuild();
  return { played, model };
}

const ALL = Array.from({ length: NOTES }, (_, note) => note);

// Lo que se oye en una lectura: el nivel de cada semitono y de cada una de las 12 notas
export function listenTo(samples, sampleRate, { a4 = 440, quiet = 0.004 } = {}) {
  let energy = 0;
  for (const value of samples) energy += value * value;
  if (Math.sqrt(energy / samples.length) < quiet) return null;
  const heard = semitones(samples, sampleRate, a4);
  const chroma = new Array(12).fill(0);
  fit(heard, ALL, 60).played.forEach((level, note) => (chroma[(note + LOW) % 12] += level));
  const total = chroma.reduce((a, b) => a + b, 0);
  return total ? { heard, chroma: chroma.map((level) => level / total) } : null;
}

const ROOTS = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
const classes = (chord) => [...new Set(chordNotes(chord).map((n) => n % 12))];
const OTHERS = ROOTS.flatMap((root) => ["", "m", "7", "m7", "maj7", "sus4", "sus2"].map((suffix) => classes(root + suffix)));

// Parte del sonido que se explica usando solo las notas de un acorde
function explained(heard, notes) {
  const { model } = fit(heard, ALL.filter((note) => notes.includes((note + LOW) % 12)), 25);
  let missed = 0;
  let total = 0;
  for (let i = 0; i < heard.length; i++) {
    missed += Math.abs(heard[i] - model[i]);
    total += heard[i];
  }
  return 1 - missed / total;
}

// Medidas de cuánto se parece lo oído a un acorde
export function measure({ heard, chroma }, chord) {
  const notes = classes(chord);
  const similarity = (set) => set.reduce((sum, n) => sum + chroma[n], 0) / (Math.sqrt(set.length) * Math.hypot(...chroma));
  const others = OTHERS.filter((set) => set.join() !== notes.join());
  // Solo se comparan a fondo los acordes que más se parecen
  const near = [...others].sort((a, b) => similarity(b) - similarity(a)).slice(0, 8);
  const tones = notes.map((n) => chroma[n]);
  const fitted = explained(heard, notes);
  return [
    tones.reduce((a, b) => a + b, 0),
    Math.min(...tones),
    Math.max(...chroma.filter((_, n) => !notes.includes(n))),
    similarity(notes) - similarity(near[0]),
    fitted,
    fitted - Math.max(...near.filter((set) => set.length <= notes.length).map((set) => explained(heard, set))),
  ];
}

// Pesos de una red pequeña que combina las medidas, ajustados con rasgueos
// generados a partir de las grabaciones de guitarra de la app
const MEAN = [0.6983,0.0534,0.1682,-0.164,0.4546,-0.0753];
const SD = [0.1502,0.0817,0.1017,0.1579,0.1314,0.1112];
const HIDDEN = [[-0.6614,0.0546,-0.6093,-1.8462,-0.2335,-0.5924,3.4121],[1.4822,-0.338,0.0932,-0.4325,0.2644,-1.1126,-0.5318],[0.5128,0.2581,-0.8823,0.9989,-0.4373,0.0628,-0.8158],[-2.5875,0.24,-0.8015,0.2168,0.0881,0.2459,-0.5174],[0.1907,-0.7555,0.3912,0.0198,0.7765,0.4926,-0.2824],[-0.1137,2.3702,0.4918,0.5314,-0.2335,0.5522,1.0278]];
const OUTPUT = [-1.52,-1.3874,1.1674,-2.2165,0.7449,2.0043,-3.0834];
const SURE = 0.7; // a partir de aquí el acorde se da por bueno

// Qué tan seguro es que lo oído sea ese acorde (0 a 1) y qué notas no suenan
export function matchChord(reading, chord) {
  const z = measure(reading, chord).map((value, i) => (value - MEAN[i]) / SD[i]);
  const hidden = HIDDEN.map((w) => Math.tanh(z.reduce((sum, value, i) => sum + value * w[i], w[z.length])));
  const score = 1 / (1 + Math.exp(-hidden.reduce((sum, value, j) => sum + value * OUTPUT[j], OUTPUT[hidden.length])));
  return { score, ok: score > SURE, missing: classes(chord).filter((n) => reading.chroma[n] < 0.04) };
}
