import test from "node:test";
import assert from "node:assert/strict";
import { DRUM_NOTES, buildMidi } from "../src/music/midi.js";
import { PIECES, RHYTHMS, findRhythm } from "../src/music/drums.js";
import { encodeWav } from "../src/music/files.js";

// Lector mínimo para comprobar lo que se escribe
function read(data) {
  let at = 14;
  const tracks = [];
  const next = () => data[at++];
  const length = () => { let v = 0, b; do { b = next(); v = (v << 7) | (b & 0x7f); } while (b & 0x80); return v; };
  while (at < data.length) {
    at += 4;
    const size = (next() << 24) | (next() << 16) | (next() << 8) | next();
    const stop = at + size;
    const t = { ticks: 0, notes: [], meta: {} };
    let open = 0;
    while (at < stop) {
      t.ticks += length();
      const status = next();
      if (status === 0xff) {
        const type = next(), n = length();
        t.meta[type] = [...data.slice(at, at + n)];
        at += n;
      } else {
        const pitch = next(), velocity = next();
        if ((status & 0xf0) === 0x90) { t.notes.push({ tick: t.ticks, pitch, velocity, channel: status & 15 }); open++; }
        else open--;
      }
    }
    assert.equal(open, 0, "quedan notas sin apagar");
    assert.equal(at, stop);
    tracks.push(t);
  }
  assert.equal(data[11], tracks.length);
  return tracks;
}

test("MIDI con acordes, bajo y batería en el tempo pedido", () => {
  const [meta, chords, bass, drums] = read(buildMidi({ chords: ["C", "G", "Am", "F"], bpm: 96, instrument: "piano", rhythm: findRhythm("reggaeton") }));
  const [a, b, c] = meta.meta[0x51];
  assert.equal(Math.round(60_000_000 / ((a << 16) | (b << 8) | c)), 96);
  for (const t of [chords, bass, drums]) assert.equal(t.ticks, 4 * 4 * 480);
  assert.deepEqual(chords.notes.slice(0, 3).map((n) => n.pitch), [60, 64, 67]);
  assert.deepEqual(bass.notes.map((n) => n.pitch), [36, 43, 45, 41]);
  assert.ok(drums.notes.every((n) => n.channel === 9));
  assert.equal(drums.notes.filter((n) => n.pitch === 36).length, 16); // cuatro bombos por compás
});

test("todos los ritmos se exportan y cada pieza tiene su nota", () => {
  assert.ok(PIECES.every((p) => DRUM_NOTES[p]));
  for (const rhythm of RHYTHMS) read(buildMidi({ chords: ["C", "F"], bpm: 90, instrument: "guitar", rhythm }));
  const [meta, chords] = read(buildMidi({ chords: ["C"], bpm: 60, instrument: "piano", rhythm: findRhythm("seis") }));
  assert.deepEqual(meta.meta[0x58].slice(0, 2), [6, 3]);
  assert.equal(chords.ticks, 1440);
});

test("sin ritmo no hay pista de batería", () => {
  assert.equal(read(buildMidi({ chords: ["C"], bpm: 90, instrument: "piano" })).length, 3);
});

test("cabecera y volumen del WAV", () => {
  const view = new DataView(encodeWav(Float32Array.from([0, 0.5, -2]), 44100));
  assert.equal(view.byteLength, 50);
  assert.equal(view.getUint32(24, true), 44100);
  assert.equal(view.getInt16(48, true), -Math.round(0.89 * 32767));
});
