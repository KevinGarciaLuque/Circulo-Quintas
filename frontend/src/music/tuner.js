// Cálculos del afinador

export const TUNINGS = [
  { id: "standard", name: "Guitarra estándar", strings: ["E2", "A2", "D3", "G3", "B3", "E4"] },
  { id: "dropD", name: "Guitarra Drop D", strings: ["D2", "A2", "D3", "G3", "B3", "E4"] },
  { id: "halfDown", name: "Guitarra medio tono abajo", strings: ["Eb2", "Ab2", "Db3", "Gb3", "Bb3", "Eb4"] },
  { id: "ukulele", name: "Ukelele", strings: ["G4", "C4", "E4", "A4"] },
];

// Diferencia menor que esta, en centésimas de semitono, se da por afinada
export const IN_TUNE = 5;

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
