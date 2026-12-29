import test from "node:test";
import assert from "node:assert/strict";
import {
  DIATONIC, MAJORS, capoOptions, chordNotes, formatChord, guessKey, guitarFingers, guitarShape, mapSong, transposeChord,
} from "../src/music/theory.js";

const up = (semitones, key) => (c) => transposeChord(c, semitones, key);

test("cada tonalidad tiene los acordes de la escala mayor", () => {
  const offsets = [0, 2, 4, 5, 7, 9, 11];
  for (const key of MAJORS) {
    const root = chordNotes(key)[0];
    DIATONIC[key].forEach((chord, i) => assert.equal(chordNotes(chord)[0] % 12, (root + offsets[i]) % 12, `${key} ${chord}`));
  }
});

test("las posiciones de guitarra suenan las notas del acorde", () => {
  const strings = [4, 9, 2, 7, 11, 4];
  for (const chord of Object.values(DIATONIC).flat()) {
    const played = guitarShape(chord).flatMap((f, s) => (f < 0 ? [] : [(strings[s] + f) % 12]));
    const expected = chordNotes(chord).map((n) => n % 12);
    assert.deepEqual([...new Set(played)].sort(), [...expected].sort(), chord);
  }
});

test("cada cuerda pisada tiene un dedo asignado", () => {
  for (const chord of Object.values(DIATONIC).flat()) {
    const fingers = guitarFingers(chord);
    guitarShape(chord).forEach((fret, s) => assert.equal(fingers[s] > 0, fret > 0, `${chord} cuerda ${6 - s}`));
  }
});

test("Do-Re-Mi y cifrado", () => {
  assert.equal(formatChord("F#m7/C#", "solfege"), "Fa#m7/Do#");
  assert.equal(formatChord("Solm", "letters"), "Gm");
});

test("transporta líneas de acordes sin tocar la letra", () => {
  const song = "C       G       Am\nMi amor la si do\n[F]Ven y [G7]canta";
  assert.equal(mapSong(song, up(2, "D")), "D       A       Bm\nMi amor la si do\n[G]Ven y [A7]canta");
});

test("conserva las columnas y usa bemoles cuando toca", () => {
  assert.equal(mapSong("C   G   Am  F", up(1, "Db")), "Db  Ab  Bbm Gb");
});

test("adivina el tono y propone cejilla", () => {
  assert.equal(guessKey("Lam  Sol\nletra"), "Am");
  assert.equal(guessKey("solo letra"), null);
  assert.deepEqual(capoOptions("Eb")[0], { shape: "D", fret: 1 });
});

test("transporta las líneas de acordes que empiezan con una etiqueta de sección", () => {
  const up = (text) => mapSong(text, (c) => transposeChord(c, 2, "B"));
  assert.equal(up("[Intro] A  G#m  C#m"), "[Intro] B  A#m  D#m");
  assert.equal(up("[Solo B part] A  E/G#"), "[Solo B part] B  F#/A#");
  assert.equal(up("[Verse]"), "[Verse]");
});

test("ignora los caracteres invisibles de las letras copiadas de la web", () => {
  const up = (text) => mapSong(text, (c) => transposeChord(c, 2, "B"));
  for (const blank of ["\u200B", "\u2800", "\u3164", "\u00AD", "\uFEFF"]) {
    const line = `A ${blank} G#m ${blank} C#m`;
    assert.match(up(line), /^B +A#m +D#m$/);
    assert.equal(guessKey(line), "A");
  }
});

test("lee acordes de quinta y con asterisco", () => {
  const line = "A5 E5*        C5";
  assert.equal(mapSong(line, (c) => transposeChord(c, 2, "A")), "B5 F#5*       D5");
  assert.deepEqual(chordNotes("A5"), [9, 16]);
  assert.deepEqual(guitarShape("E5*"), [0, 2, 2, -1, -1, -1]);
  assert.deepEqual(guitarShape("C5"), [-1, 3, 5, 5, -1, -1]);
});
