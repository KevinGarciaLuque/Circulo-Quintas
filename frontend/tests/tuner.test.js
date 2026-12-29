import { test } from "node:test";
import assert from "node:assert/strict";
import { detectPitch } from "../src/music/pitch.js";
import { TUNINGS, centsBetween, median, noteHz, parseNote, readString } from "../src/music/tuner.js";

// Parecido a una cuerda: varios armónicos, el fundamental débil, poco volumen y ruido
function pluck(hz, rate, volume = 0.05) {
  let seed = 1;
  const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * volume * 0.1;
  const parts = [0.4, 1, 0.6, 0.3, 0.15];
  return Float32Array.from({ length: 4096 }, (_, i) =>
    parts.reduce((sum, level, k) => sum + level * Math.sin((2 * Math.PI * hz * (k + 1) * i) / rate + k), 0) * volume * 0.4 + noise()
  );
}

test("mide cada cuerda con error menor de 3 cents", () => {
  for (const rate of [44100, 48000]) {
    for (const { strings } of TUNINGS) {
      for (const string of strings) {
        for (const offset of [-30, -4, 0, 4, 30]) {
          const hz = noteHz(parseNote(string).midi) * 2 ** (offset / 1200);
          const found = detectPitch(pluck(hz, rate), rate, 0.003);
          assert.ok(found, `${string} ${offset}: no se detectó`);
          assert.ok(Math.abs(centsBetween(found, hz)) < 3, `${string} ${offset} a ${rate}: ${centsBetween(found, hz).toFixed(2)} cents`);
        }
      }
    }
  }
});

test("el silencio no da ninguna nota", () => {
  assert.equal(detectPitch(new Float32Array(4096), 48000, 0.003), null);
});

test("reconoce la cuerda más cercana y mide contra la elegida", () => {
  const { strings } = TUNINGS[0];
  assert.equal(readString(82.4, strings).index, 0);
  assert.equal(readString(115, strings).index, 1);
  assert.ok(readString(115, strings).cents > 70);
  const low = readString(100, strings, 440, 1);
  assert.equal(low.index, 1);
  assert.ok(low.cents < -100);
  // El armónico de la octava cuenta como la misma cuerda
  assert.ok(Math.abs(readString(164.81, strings, 440, 0).cents) < 1);
});

test("las notas y la referencia", () => {
  assert.equal(parseNote("A4").midi, 69);
  assert.equal(parseNote("Eb2").midi, 39);
  assert.equal(noteHz(69, 442), 442);
  assert.equal(median([3, 1, 100]), 3);
  assert.equal(median([1, 3]), 2);
});
