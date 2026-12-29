import { isChordLine, parseChord } from "./theory.js";

const MAX_BEATS = 64;

// Dónde está cada acorde de la canción, en el orden en que se tocan
export function chordPositions(text) {
  return text.split("\n").flatMap((content, line) => {
    const chordLine = isChordLine(content);
    const pattern = chordLine ? /\[[^\]]*\]|[^\s[]+/g : /\[([^\]]+)\]/g;
    return [...content.matchAll(pattern)].flatMap((m) => {
      // En una línea de acordes también puede venir [Am] entre corchetes
      const chord = m[0].startsWith("[") ? m[0].slice(1, -1) : m[0];
      return parseChord(chord) ? [{ chord, line, start: m.index, end: m.index + m[0].length }] : [];
    });
  });
}

// Pulsos que dura cada acorde: lo que se marcó a mano o, si no, los compases elegidos
export function chordBeats(count, timing, pulses, bars = 1) {
  const usual = Math.max(1, Math.round(pulses * bars));
  return Array.from({ length: count }, (_, i) => timing?.[i] ?? usual);
}

// Convierte los toques (en segundos) en pulsos. Se redondea la posición y no cada
// duración, para que los errores no se acumulen a lo largo de la canción
export function tapsToBeats(times, bpm) {
  const at = times.map((t) => Math.round(((t - times[0]) * bpm) / 60));
  return at.slice(1).map((beat, i) => Math.min(MAX_BEATS, Math.max(1, beat - at[i])));
}

// Calendario desde el acorde "from", en pulsos. Un acorde largo se repite cada compás
export function planSong(beats, from, pulses) {
  const changes = [];
  const strikes = [];
  let total = 0;
  for (let index = from; index < beats.length; index++) {
    changes.push({ index, at: total });
    for (let done = 0; done < beats[index]; done += pulses) {
      strikes.push({ index, at: total + done, length: Math.min(pulses, beats[index] - done) });
    }
    total += beats[index];
  }
  return { changes, strikes, total };
}
