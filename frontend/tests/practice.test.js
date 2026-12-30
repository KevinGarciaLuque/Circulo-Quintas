import { test } from "node:test";
import assert from "node:assert/strict";
import { LEVELS, nextChord, stars } from "../src/music/levels.js";
import { SIZE, listenTo, matchChord } from "../src/music/listen.js";
import { guitarShape, voicing } from "../src/music/theory.js";

const RATE = 48000;

// Rasgueo sintético: cada cuerda con sus armónicos, que se apagan de agudo a grave
function strum(chord) {
  const notes = voicing(chord, "guitar").notes;
  return Float32Array.from({ length: SIZE }, (_, i) =>
    notes.reduce((sum, midi, s) => {
      const hz = 440 * 2 ** ((midi - 69) / 12);
      return sum + [1, 0.6, 0.4, 0.25, 0.15].reduce((a, level, k) => a + level * Math.sin((2 * Math.PI * hz * (k + 1) * i) / RATE + s + k), 0) * 0.03;
    }, 0)
  );
}

const heard = (chord) => listenTo(strum(chord), RATE);

test("reconoce el acorde que se toca", () => {
  for (const chord of ["G", "D", "Em", "C", "A", "E", "Am"]) assert.ok(matchChord(heard(chord), chord).ok, chord);
});

test("no aprueba un acorde distinto", () => {
  for (const [played, asked] of [["G", "C"], ["D", "Dm"], ["Am", "A"], ["E", "Em"], ["C", "G"], ["Em", "D"]]) {
    assert.equal(matchChord(heard(played), asked).ok, false, `${played} como ${asked}`);
  }
});

test("dice qué nota falta y no oye nada en silencio", () => {
  assert.equal(listenTo(new Float32Array(SIZE), RATE), null);
  // Con un Do mayor, a La menor le falta el La (9)
  assert.deepEqual(matchChord(heard("C"), "Am").missing, [9]);
});

test("los niveles usan acordes que se saben dibujar", () => {
  for (const { chords } of LEVELS) for (const chord of chords) assert.equal(guitarShape(chord).length, 6, chord);
  assert.equal(new Set(LEVELS.map((l) => l.id)).size, LEVELS.length);
});

test("estrellas y siguiente acorde", () => {
  assert.deepEqual([0, 3, 9, 30].map(stars), [0, 1, 3, 5]);
  for (let i = 0; i < 20; i++) assert.notEqual(nextChord(["G", "D"], "G"), "G");
});
