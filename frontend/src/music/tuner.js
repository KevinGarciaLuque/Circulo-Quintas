// Cálculos del afinador

export const TUNINGS = [
  { id: "standard", name: "Guitarra estándar", strings: ["E2", "A2", "D3", "G3", "B3", "E4"] },
  { id: "dropD", name: "Guitarra Drop D", strings: ["D2", "A2", "D3", "G3", "B3", "E4"] },
  { id: "halfDown", name: "Guitarra medio tono abajo", strings: ["Eb2", "Ab2", "Db3", "Gb3", "Bb3", "Eb4"] },
  { id: "ukulele", name: "Ukelele", strings: ["G4", "C4", "E4", "A4"] },
];

// Diferencia menor que esta, en centésimas de semitono, se da por afinada
export const IN_TUNE = 3;

const STEPS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export function parseNote(note) {
  const [, letter, mark, octave] = note.match(/^([A-G])([#b]?)(\d)$/);
  return { name: letter + mark, octave: Number(octave), midi: (Number(octave) + 1) * 12 + STEPS[letter] + (mark === "#" ? 1 : mark === "b" ? -1 : 0) };
}

export const noteHz = (midi, a4 = 440) => a4 * 2 ** ((midi - 69) / 12);
export const centsBetween = (hz, target) => 1200 * Math.log2(hz / target);

// Qué cuerda se está tocando y cuánto le falta. Con "chosen" se mide contra esa cuerda
export function readString(hz, strings, a4 = 440, chosen = null) {
  const distance = (i) => centsBetween(hz, noteHz(parseNote(strings[i]).midi, a4));
  const index = chosen ?? strings.map((_, i) => i).reduce((best, i) => (Math.abs(distance(i)) < Math.abs(distance(best)) ? i : best), 0);
  let cents = distance(index);
  // A veces se oye más el armónico de la octava que la nota
  if (chosen !== null && Math.abs(cents - 1200) < 60) cents -= 1200;
  return { index, cents };
}

// La mediana descarta las lecturas sueltas que se disparan
export function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

// Filtro de segundo orden: "low" y "high" cortan por un lado, "notch" quita solo esa frecuencia
function filter(samples, sampleRate, type, cut, q = Math.SQRT1_2) {
  const w = (2 * Math.PI * cut) / sampleRate;
  const alpha = Math.sin(w) / (2 * q);
  const cos = Math.cos(w);
  const [b0, b1, b2] = {
    low: [(1 - cos) / 2, 1 - cos, (1 - cos) / 2],
    high: [(1 + cos) / 2, -(1 + cos), (1 + cos) / 2],
    notch: [1, -2 * cos, 1],
  }[type];
  const [a0, a1, a2] = [1 + alpha, -2 * cos, 1 - alpha];
  const out = new Float32Array(samples.length);
  for (let i = 0, x1 = 0, x2 = 0, y1 = 0, y2 = 0; i < samples.length; i++) {
    const y = (b0 * samples[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1;
    x1 = samples[i];
    y2 = y1;
    out[i] = y1 = y;
  }
  return out;
}

// Ruido agudo, golpes graves y el zumbido de la corriente eléctrica
const CLEANUP = [["low", 1100], ["low", 1100], ["high", 60], ["notch", 50, 6], ["notch", 60, 6]];

// Frecuencia de una cuerda (entre 65 y 1000 Hz); null si no hay un tono claro.
// Antes de medir quita el ruido agudo y los golpes graves, y al final mide
// sobre varios ciclos seguidos, que es mucho más fino que medir uno solo
export function detectString(samples, sampleRate, quiet = 0.0015) {
  const step = Math.max(1, Math.round(sampleRate / 12000));
  const clean = CLEANUP.reduce((signal, [type, cut, q]) => filter(signal, sampleRate, type, cut, q), samples);
  const rate = sampleRate / step;
  const data = new Float32Array(Math.floor(clean.length / step) - 300); // sin el arranque de los filtros
  for (let i = 0; i < data.length; i++) data[i] = clean[(i + 300) * step];

  const minLag = Math.floor(rate / 1000);
  const maxLag = Math.ceil(rate / 65);
  const size = data.length - maxLag;
  let energy = 0;
  for (let i = 0; i < size; i++) energy += data[i] * data[i];
  if (Math.sqrt(energy / size) < quiet) return null;

  const difference = (lag) => {
    let d = 0;
    for (let i = 0; i + lag < data.length && i < size; i++) d += (data[i] - data[i + lag]) ** 2;
    return d;
  };
  const diff = new Float32Array(maxLag + 1).fill(1);
  let sum = 0;
  let lowest = 1;
  for (let lag = 1; lag <= maxLag; lag++) {
    const d = difference(lag);
    sum += d;
    diff[lag] = sum ? (d * lag) / sum : 1;
    if (lag >= minLag && diff[lag] < lowest) lowest = diff[lag];
  }
  if (lowest > 0.4) return null; // solo ruido

  // El primer ciclo casi tan bueno como el mejor: así no salta de octava
  const limit = Math.max(0.12, lowest + 0.08);
  let lag = minLag;
  while (lag < maxLag && diff[lag] >= limit) lag++;
  while (lag + 1 < maxLag && diff[lag + 1] < diff[lag]) lag++;
  if (lag >= maxLag - 1) return null;

  const vertex = (a, b, c) => (a - 2 * b + c > 0 ? (a - c) / (2 * (a - 2 * b + c)) : 0);
  let period = lag + vertex(diff[lag - 1], diff[lag], diff[lag + 1]);

  // Se afina la medida buscando el mismo ciclo 2, 4, 8… periodos más adelante
  for (let cycles = 2; cycles * period < data.length / 2; cycles *= 2) {
    let at = Math.round(cycles * period);
    let best = difference(at);
    for (const move of [-1, 1]) {
      for (let next = difference(at + move); next < best; next = difference(at + move)) {
        best = next;
        at += move;
      }
    }
    const found = at + vertex(difference(at - 1), best, difference(at + 1));
    if (Math.abs(found / cycles - period) > period * 0.02) break;
    period = found / cycles;
  }
  return rate / period;
}

const apart = (a, b) => Math.abs(1200 * Math.log2(a / b));

// Junta las lecturas de una nota en un valor estable. Las primeras se descartan
// porque al pulsar la cuerda suena un poco más aguda. Una lectura suelta que se
// dispara no cuenta; tres seguidas en otro sitio son otra cuerda (seis si es un
// armónico de la anterior, que es el error típico con ruido)
export function createTracker(length = 14) {
  let list = [];
  let strays = [];
  let skip = 2;
  return {
    reset() {
      list = [];
      strays = [];
      skip = 2;
    },
    push(hz) {
      if (list.length && apart(hz, median(list)) > 80) {
        if (strays.length && apart(hz, strays[0]) > 80) strays = [];
        strays.push(hz);
        const ratio = Math.max(hz / median(list), median(list) / hz);
        const harmonic = Math.round(ratio) > 1 && apart(ratio, Math.round(ratio)) < 40;
        if (strays.length < (harmonic ? 6 : 3)) return null;
        list = [];
        skip = 0;
        list.push(...strays.slice(0, -1));
      }
      strays = [];
      if (skip > 0) {
        skip--;
        return null;
      }
      list.push(hz);
      if (list.length > length) list.shift();
      if (list.length < 3) return null;
      const middle = median(list);
      const near = list.filter((value) => apart(value, middle) < 12);
      return near.length ? near.reduce((a, b) => a + b, 0) / near.length : middle;
    },
  };
}
