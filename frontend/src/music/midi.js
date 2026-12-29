import { voicing } from "./theory.js";
import { barHits } from "./drums.js";

const PPQ = 480; // pulsos por negra
// Notas de batería según el estándar General MIDI
export const DRUM_NOTES = {
  kick808: 35, kick: 36, kickUrban: 36, stick: 37, snare: 38, clap: 39, snareUrban: 40, hat: 42, hatUrban: 42,
  hatOpen: 46, crash: 49, congaHigh: 63, congaLow: 64, guiroShort: 73, guiroLong: 74,
};

// Longitud variable de MIDI: 7 bits por byte
function varLength(value) {
  const bytes = [value & 0x7f];
  while ((value >>= 7)) bytes.unshift((value & 0x7f) | 0x80);
  return bytes;
}

const bytes32 = (n) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const text = (s) => [...new TextEncoder().encode(s)];

// events: { tick, data }; las notas que terminan van antes que las que empiezan en el mismo instante
function track(name, events, end) {
  const sorted = [...events].sort((a, b) => a.tick - b.tick || (a.data[0] & 0xf0) - (b.data[0] & 0xf0));
  const body = [0, 0xff, 0x03, ...varLength(text(name).length), ...text(name)];
  let last = 0;
  for (const { tick, data } of sorted) {
    body.push(...varLength(tick - last), ...data);
    last = tick;
  }
  body.push(...varLength(Math.max(0, end - last)), 0xff, 0x2f, 0);
  return [...text("MTrk"), ...bytes32(body.length), ...body];
}

const note = (channel, pitch, velocity, start, length) => [
  { tick: start, data: [0x90 | channel, pitch, velocity] },
  { tick: start + length, data: [0x80 | channel, pitch, 0] },
];

// Archivo MIDI con pistas de acordes, bajo y batería. Sin ritmo, cada acorde dura dos pulsos
export function buildMidi({ chords, bpm, instrument, rhythm }) {
  const compound = rhythm?.steps === 3; // en 6/8 el pulso es la negra con puntillo
  const pulse = compound ? PPQ * 1.5 : PPQ;
  const bar = pulse * (rhythm?.pulses ?? 2);
  const end = bar * chords.length;
  const tempo = Math.round(60_000_000 / ((bpm * pulse) / PPQ));
  const signature = compound ? [6, 3] : [rhythm?.pulses ?? 4, 2];

  const tracks = [
    track("Tempo", [
      { tick: 0, data: [0xff, 0x51, 3, ...bytes32(tempo).slice(1)] },
      { tick: 0, data: [0xff, 0x58, 4, ...signature, 24, 8] },
    ], end),
  ];

  const harmony = [];
  const bass = [];
  chords.forEach((chord, i) => {
    const { low, notes } = voicing(chord, instrument);
    if (low !== null) bass.push(...note(1, low, 90, i * bar, bar));
    notes.forEach((pitch) => harmony.push(...note(0, pitch, 80, i * bar, bar)));
  });
  tracks.push(track("Acordes", harmony, end));
  if (bass.length) tracks.push(track("Bajo", bass, end));

  if (rhythm) {
    const step = pulse / rhythm.steps;
    const stepSeconds = 60 / bpm / rhythm.steps;
    const hits = chords.flatMap((_, i) =>
      barHits(rhythm, bpm).flatMap(({ piece, time, volume }) =>
        note(9, DRUM_NOTES[piece], Math.min(127, Math.round(volume * 127)), i * bar + Math.round(time / stepSeconds) * step, step / 2)
      )
    );
    tracks.push(track("Batería", hits, end));
  }

  return new Uint8Array([...text("MThd"), ...bytes32(6), 0, 1, 0, tracks.length, PPQ >> 8, PPQ & 255, ...tracks.flat()]);
}
