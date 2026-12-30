import { test } from "node:test";
import assert from "node:assert/strict";
import { TUNINGS, centsBetween, createTracker, detectString, median, noteHz, parseNote, readString } from "../src/music/tuner.js";

// Parecido a una cuerda: varios armónicos, el fundamental débil, poco volumen y ruido
function pluck(hz, rate, volume = 0.05, { hiss = 0.1, hum = 0 } = {}) {
  let seed = 1;
  const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * volume * hiss;
  const parts = [0.4, 1, 0.6, 0.3, 0.15];
  return Float32Array.from({ length: 8192 }, (_, i) =>
    parts.reduce((sum, level, k) => sum + level * Math.sin((2 * Math.PI * hz * (k + 1) * i) / rate + k), 0) * volume * 0.4 + noise() + hum * Math.sin((2 * Math.PI * 60 * i) / rate)
  );
}

test("mide cada cuerda con error menor de 3 cents", () => {
  for (const rate of [44100, 48000]) {
    for (const { strings } of TUNINGS) {
      for (const string of strings) {
        for (const offset of [-30, -4, 0, 4, 30]) {
          const hz = noteHz(parseNote(string).midi) * 2 ** (offset / 1200);
          const found = detectString(pluck(hz, rate), rate);
          assert.ok(found, `${string} ${offset}: no se detectó`);
          assert.ok(Math.abs(centsBetween(found, hz)) < 3, `${string} ${offset} a ${rate}: ${centsBetween(found, hz).toFixed(2)} cents`);
        }
      }
    }
  }
});

test("el silencio no da ninguna nota", () => {
  assert.equal(detectString(new Float32Array(8192), 48000), null);
});

test("con ruido y zumbido eléctrico no salta de nota", () => {
  for (const string of TUNINGS[0].strings) {
    const hz = noteHz(parseNote(string).midi);
    const found = detectString(pluck(hz, 48000, 0.03, { hiss: 0.6, hum: 0.006 }), 48000);
    assert.ok(found, `${string}: no se detectó`);
    assert.ok(Math.abs(centsBetween(found, hz)) < 5, `${string}: ${centsBetween(found, hz).toFixed(2)} cents`);
  }
});

test("con una cuerda elegida ignora las demás y los sonidos lejanos", () => {
  const rate = 48000;
  const low = noteHz(parseNote("E2").midi);
  const high = noteHz(parseNote("E4").midi);
  // La cuerda elegida suena a la vez que otra más fuerte
  const both = pluck(low, rate).map((v, i) => v + pluck(high, rate, 0.08)[i]);
  const found = detectString(both, rate, { target: low });
  assert.ok(found && Math.abs(centsBetween(found, low)) < 5, `${found}`);
  assert.equal(detectString(pluck(high, rate), rate, { target: noteHz(parseNote("A2").midi) * 1.02 }), null);
  // Sigue oyendo la cuerda aunque esté bastante baja
  const flat = low * 2 ** (-250 / 1200);
  assert.ok(Math.abs(centsBetween(detectString(pluck(flat, rate), rate, { target: low }), flat)) < 3);
});

test("al girar la clavija sigue la cuerda casi al instante", () => {
  const tracker = createTracker();
  let value;
  for (let i = 0; i < 20; i++) value = tracker.push(108);
  // Sube medio cent por lectura, unos 17 cents por segundo
  let hz = 108;
  for (let i = 0; i < 40; i++) {
    hz *= 2 ** (0.5 / 1200);
    value = tracker.push(hz);
  }
  assert.ok(Math.abs(centsBetween(value, hz)) < 3, `${centsBetween(value, hz).toFixed(2)} cents`);
  // Quieta y con temblor en las lecturas, casi no se mueve
  const shown = [];
  for (let i = 0; i < 60; i++) shown.push(tracker.push(hz * 2 ** ((i % 2 ? 1.5 : -1.5) / 1200)));
  const settled = shown.slice(20);
  assert.ok(centsBetween(Math.max(...settled), Math.min(...settled)) < 1);
});

test("el zumbido solo no es una nota", () => {
  const hum = Float32Array.from({ length: 8192 }, (_, i) => 0.006 * Math.sin((2 * Math.PI * 60 * i) / 48000));
  assert.equal(detectString(hum, 48000), null);
});

test("el seguimiento descarta el ataque y los saltos sueltos", () => {
  const tracker = createTracker();
  const read = (values) => values.map((hz) => tracker.push(hz)).at(-1);
  assert.equal(read([113, 112, 111, 110, 110]), null); // faltan lecturas
  assert.equal(read([110]), 110);
  assert.equal(tracker.push(220), null);
  assert.equal(tracker.push(110), 110);
  assert.equal(read([146.8, 146.8, 146.8, 146.8, 146.8]), 146.8); // cambió de cuerda
  tracker.reset();
  assert.equal(tracker.push(110), null);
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
