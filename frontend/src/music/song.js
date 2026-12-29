import {
  MAJORS, MINORS, capoOptions, formatChord, guessKey, mapSong, semitonesBetween, transposeChord,
} from "./theory.js";

export const EMPTY_SONG = { id: null, title: "", text: "", originalKey: "", capo: 0, index: 0, bpm: 90, rhythm: "pop", low: null, high: null };

// Todo lo que se necesita para mostrar una canción en el tono elegido
export function renderSong(song, index, notation) {
  const from = song.originalKey || guessKey(song.text);
  if (!from) return { from: null, to: null, result: song.text, chords: [], options: [], chosen: undefined };
  const to = (from.endsWith("m") ? MINORS : MAJORS)[index];
  const options = capoOptions(to);
  const chosen = options.find((o) => o.fret === song.capo && o.fret > 0);
  // Con cejilla se escriben las posiciones que hace la mano, no el tono que suena
  const shownKey = chosen ? chosen.shape : to;
  const chords = [];
  const result = mapSong(song.text, (c) => {
    const moved = transposeChord(c, semitonesBetween(from, shownKey), shownKey);
    if (!chords.includes(moved)) chords.push(moved);
    return formatChord(moved, notation);
  });
  return { from, to, result, chords, options, chosen };
}

export function setlistText(songs, notation, link) {
  const lines = songs.map((song, i) => {
    const { to, chosen } = renderSong(song, song.index, notation);
    const key = to ? ` — ${formatChord(to, notation)}` : "";
    const capo = chosen ? ` (cejilla ${chosen.fret})` : "";
    return `${i + 1}. ${song.title}${key}${capo}`;
  });
  return ["*Lista del día*", ...lines, ...(link ? ["", link] : [])].join("\n");
}
