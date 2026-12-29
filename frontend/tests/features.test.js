import test from "node:test";
import assert from "node:assert/strict";
import {
  bassNote, chordNotes, guitarFingers, guitarShape, isExactShape,
} from "../src/music/theory.js";
import { cleanSongs, pack, unpack } from "../src/music/library.js";
import { detectPitch, midiFromHz, suggestKey } from "../src/music/pitch.js";
import { renderSong, setlistText } from "../src/music/song.js";

const ROOTS = ["C", "Db", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
const OPEN = [4, 9, 2, 7, 11, 4];
const played = (chord) => guitarShape(chord).flatMap((f, s) => (f < 0 ? [] : [(OPEN[s] + f) % 12]));

test("séptimas y sus: la guitarra toca las notas correctas con la raíz abajo", () => {
  for (const root of ROOTS) {
    for (const suffix of ["7", "m7", "maj7", "sus4", "sus2"]) {
      const chord = root + suffix;
      const notes = chordNotes(chord).map((n) => n % 12);
      const sounds = played(chord);
      assert.ok(sounds.every((n) => notes.includes(n)), `${chord} tiene notas ajenas`);
      const needed = notes.filter((_, i) => !(notes.length === 4 && i === 2)); // la quinta es opcional
      assert.ok(needed.every((n) => sounds.includes(n)), `${chord} le faltan notas`);
      assert.equal(sounds[0], notes[0], `${chord} no empieza en la raíz`);
      const fingers = guitarFingers(chord);
      guitarShape(chord).forEach((f, s) => assert.equal(fingers[s] > 0, f > 0, `${chord} dedos`));
    }
  }
});

test("acordes con bajo", () => {
  for (const chord of ["D/F#", "C/G", "G/B", "Am/G", "C/E", "F/A", "E/G#"]) {
    assert.equal(played(chord)[0], bassNote(chord), chord);
    assert.ok(isExactShape(chord), chord);
  }
  assert.equal(isExactShape("Cadd9"), false);
});

test("una lista compartida se recupera igual y se limpian los datos ajenos", async () => {
  const songs = cleanSongs([{ id: 5, title: "Canción ñ", text: "C G\nletra", index: 3, extra: "x" }, { title: 1 }]);
  assert.equal(songs.length, 1);
  assert.equal(songs[0].extra, undefined);
  assert.deepEqual(await unpack(await pack(songs)), songs);
  assert.throws(() => cleanSongs({}));
  assert.equal(cleanSongs([{ title: "a", text: "b", index: 99, originalKey: "H" }])[0].index, 0);
});

test("detecta la nota de un tono y descarta el silencio", () => {
  for (const hz of [82.4, 220, 440, 880]) {
    const samples = Float32Array.from({ length: 4096 }, (_, i) => 0.5 * Math.sin((2 * Math.PI * hz * i) / 44100));
    assert.equal(midiFromHz(detectPitch(samples, 44100)), midiFromHz(hz), `${hz} Hz`);
  }
  assert.equal(detectPitch(new Float32Array(4096), 44100), null);
});

test("sugiere un tono donde la melodía cabe en la voz", () => {
  // Melodía de Do3 a Do4 en Do; voz de La2 a La3: hay que bajar tres semitonos, a La
  assert.deepEqual(suggestKey({ low: 45, high: 57 }, { low: 48, high: 60 }, "C"), { index: 3, shift: -3, outside: 0 });
});

test("canción transportada y texto de la lista", () => {
  const song = { title: "Uno", text: "C  G\nletra", originalKey: "", capo: 0, index: 2 };
  assert.equal(renderSong(song, 2, "letters").result, "D  A\nletra");
  assert.equal(setlistText([song], "solfege"), "*Lista del día*\n1. Uno — Re");
});

test("el acompañamiento encuentra los acordes en orden y calcula sus tiempos", async () => {
  const { chordPositions, chordBeats, tapsToBeats, planSong } = await import("../src/music/follow.js");
  const found = chordPositions("[Intro] A  G#m\nuna letra\n[C]hola [G/B]mundo");
  assert.deepEqual(found.map((c) => [c.chord, c.line, c.start]), [["A", 0, 8], ["G#m", 0, 11], ["C", 2, 0], ["G/B", 2, 8]]);
  assert.deepEqual(chordBeats(3, [2], 4, 2), [2, 8, 8]);
  // Toques a 120 BPM: dos pulsos por segundo, con pequeñas imprecisiones
  assert.deepEqual(tapsToBeats([10, 12.1, 13.9, 16], 120), [4, 4, 4]);
  const plan = planSong([4, 8, 2], 1, 4);
  assert.deepEqual(plan.changes, [{ index: 1, at: 0 }, { index: 2, at: 8 }]);
  assert.deepEqual(plan.strikes.map((s) => [s.index, s.at, s.length]), [[1, 0, 4], [1, 4, 4], [2, 8, 2]]);
  assert.equal(plan.total, 10);
});

test("E7M suena como séptima mayor", async () => {
  const { chordNotes } = await import("../src/music/theory.js");
  assert.deepEqual(chordNotes("E7M"), chordNotes("Emaj7"));
});
