import { MAJORS, MINORS, keyRoot } from "./theory.js";

const NAMES = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];

export const midiFromHz = (hz) => Math.round(69 + 12 * Math.log2(hz / 440));
export const midiName = (midi) => NAMES[midi % 12];
export const midiOctave = (midi) => Math.floor(midi / 12) - 1;

// Frecuencia fundamental (método YIN) para voz entre 60 y 1100 Hz; null si no hay un tono claro
export function detectPitch(samples, sampleRate, quiet = 0.01) {
  const minLag = Math.floor(sampleRate / 1100);
  const maxLag = Math.ceil(sampleRate / 60);
  const size = samples.length - maxLag;
  let energy = 0;
  for (let i = 0; i < size; i++) energy += samples[i] * samples[i];
  if (Math.sqrt(energy / size) < quiet) return null; // silencio

  const diff = new Float32Array(maxLag + 1);
  let sum = 0;
  for (let lag = 1; lag <= maxLag; lag++) {
    let d = 0;
    for (let i = 0; i < size; i++) d += (samples[i] - samples[i + lag]) ** 2;
    sum += d;
    diff[lag] = sum ? (d * lag) / sum : 1;
  }
  for (let lag = minLag; lag < maxLag; lag++) {
    if (diff[lag] < 0.15) {
      while (lag + 1 < maxLag && diff[lag + 1] < diff[lag]) lag++;
      const [a, b, c] = [diff[lag - 1], diff[lag], diff[lag + 1]];
      const shift = a - 2 * b + c ? (a - c) / (2 * (a - 2 * b + c)) : 0;
      return sampleRate / (lag + shift);
    }
  }
  return null;
}

// Busca el tono en que la melodía (en el tono original) mejor cabe en la voz
export function suggestKey(voice, melody, from) {
  let best = null;
  for (let shift = -6; shift <= 5; shift++) {
    // El cantante puede entonar la melodía una octava más arriba o más abajo
    for (const octave of [-24, -12, 0, 12, 24]) {
      const low = melody.low + shift + octave;
      const high = melody.high + shift + octave;
      const outside = Math.max(0, voice.low - low) + Math.max(0, high - voice.high);
      const score = outside * 100 + Math.abs((low + high - voice.low - voice.high) / 2) * 2 + Math.abs(shift) / 10;
      if (!best || score < best.score) best = { score, shift, outside };
    }
  }
  const keys = from.endsWith("m") ? MINORS : MAJORS;
  const pc = (keyRoot(from) + best.shift + 12) % 12;
  return { index: keys.findIndex((k) => keyRoot(k) === pc), shift: best.shift, outside: best.outside };
}
