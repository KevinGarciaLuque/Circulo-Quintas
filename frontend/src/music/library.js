import { MAJORS, MINORS } from "./theory.js";
import { EMPTY_SONG } from "./song.js";
import { findRhythm } from "./drums.js";

const MAX_SONGS = 500;
const MAX_BYTES = 2_000_000;
const KEYS = new Set([...MAJORS, ...MINORS]);

const int = (value, min, max, fallback) => (Number.isInteger(value) && value >= min && value <= max ? value : fallback);

// Los enlaces y archivos vienen de fuera: solo se aceptan campos conocidos y con límites
export function cleanSongs(data) {
  if (!Array.isArray(data)) throw new Error("El archivo no contiene canciones");
  return data.slice(0, MAX_SONGS).flatMap((s) => {
    if (!s || typeof s.title !== "string" || typeof s.text !== "string") return [];
    return [{
      ...EMPTY_SONG,
      id: int(s.id, 1, Number.MAX_SAFE_INTEGER, Date.now() + Math.floor(Math.random() * 1e6)),
      title: s.title.slice(0, 120),
      text: s.text.slice(0, 20000),
      originalKey: KEYS.has(s.originalKey) ? s.originalKey : "",
      capo: int(s.capo, 0, 7, 0),
      index: int(s.index, 0, 11, 0),
      bpm: int(s.bpm, 40, 220, 90),
      rhythm: findRhythm(s.rhythm) ? s.rhythm : "pop",
      low: int(s.low, 24, 96, null),
      high: int(s.high, 24, 96, null),
      // Acompañamiento: compases por acorde y pulsos marcados a mano
      bars: [0.5, 1, 2].includes(s.bars) ? s.bars : 1,
      timing: Array.isArray(s.timing) ? s.timing.slice(0, 2000).map((b) => int(b, 1, 64, 4)) : null,
    }];
  });
}

export function mergeSongs(current, incoming) {
  const ids = new Set(incoming.map((s) => s.id));
  return [...incoming, ...current.filter((s) => !ids.has(s.id))];
}

export async function pack(songs) {
  const stream = new Blob([JSON.stringify(songs)]).stream().pipeThrough(new CompressionStream("deflate-raw"));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  return btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join("")).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function unpack(code) {
  const bytes = Uint8Array.from(atob(code.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
  const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MAX_BYTES) throw new Error("La lista es demasiado grande");
    chunks.push(value);
  }
  return cleanSongs(JSON.parse(await new Blob(chunks).text()));
}
