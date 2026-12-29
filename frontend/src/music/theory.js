export const MAJORS = ["C", "G", "D", "A", "E", "B", "F#", "Db", "Ab", "Eb", "Bb", "F"];
export const MINORS = ["Am", "Em", "Bm", "F#m", "C#m", "G#m", "D#m", "Bbm", "Fm", "Cm", "Gm", "Dm"];
export const DEGREES = ["I", "ii", "iii", "IV", "V", "vi", "vii°"];

export const DIATONIC = {
  C: ["C", "Dm", "Em", "F", "G", "Am", "B°"],
  G: ["G", "Am", "Bm", "C", "D", "Em", "F#°"],
  D: ["D", "Em", "F#m", "G", "A", "Bm", "C#°"],
  A: ["A", "Bm", "C#m", "D", "E", "F#m", "G#°"],
  E: ["E", "F#m", "G#m", "A", "B", "C#m", "D#°"],
  B: ["B", "C#m", "D#m", "E", "F#", "G#m", "A#°"],
  "F#": ["F#", "G#m", "A#m", "B", "C#", "D#m", "E#°"],
  Db: ["Db", "Ebm", "Fm", "Gb", "Ab", "Bbm", "C°"],
  Ab: ["Ab", "Bbm", "Cm", "Db", "Eb", "Fm", "G°"],
  Eb: ["Eb", "Fm", "Gm", "Ab", "Bb", "Cm", "D°"],
  Bb: ["Bb", "Cm", "Dm", "Eb", "F", "Gm", "A°"],
  F: ["F", "Gm", "Am", "Bb", "C", "Dm", "E°"],
};

export const PROGRESSIONS = [
  { name: "Pop", degrees: [0, 4, 5, 3], tempo: 100 },
  { name: "Balada de los 50", degrees: [0, 5, 3, 4], tempo: 72 },
  { name: "Emotiva", degrees: [5, 3, 0, 4], tempo: 80 },
  { name: "Clásica", degrees: [0, 3, 4, 0], tempo: 96 },
  { name: "Jazz", degrees: [1, 4, 0], tempo: 120 },
  { name: "Canon", degrees: [0, 4, 5, 2, 3, 0, 3, 4], tempo: 70 },
];

// Grados: 0=I 1=ii 2=iii 3=IV 4=V 5=vi. Las urbanas giran sobre el relativo menor (vi)
export const GENRE_PROGRESSIONS = {
  reggaeton: [
    { name: "Perreo", degrees: [5, 3, 0, 4], tempo: 96 },
    { name: "Oscuro", degrees: [5, 4, 3, 4], tempo: 92 },
    { name: "Romántico", degrees: [0, 4, 5, 3], tempo: 88 },
    { name: "Dos acordes", degrees: [5, 2, 5, 2], tempo: 100 },
  ],
  dancehall: [
    { name: "Isla", degrees: [0, 3, 4, 3], tempo: 102 },
    { name: "Vaivén", degrees: [0, 1, 0, 1], tempo: 96 },
    { name: "Tropical", degrees: [0, 5, 1, 4], tempo: 106 },
    { name: "Melódico", degrees: [5, 3, 0, 4], tempo: 90 },
  ],
  trap: [
    { name: "Oscura", degrees: [5, 5, 3, 3], tempo: 140 },
    { name: "Menor", degrees: [5, 1, 2, 5], tempo: 132 },
    { name: "Cinemática", degrees: [5, 3, 4, 5], tempo: 150 },
    { name: "Tensa", degrees: [5, 2, 3, 2], tempo: 145 },
  ],
};

const SHARPS = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const FLATS = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];
const FLAT_KEYS = new Set(["F", "Bb", "Eb", "Ab", "Db", "Dm", "Gm", "Cm", "Fm", "Bbm"]);
const LETTER_PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const SOLFEGE = { C: "Do", D: "Re", E: "Mi", F: "Fa", G: "Sol", A: "La", B: "Si" };
const FROM_SOLFEGE = Object.fromEntries(Object.entries(SOLFEGE).map(([k, v]) => [v, k]));

const ROOT = "(?:Do|Re|Mi|Fa|Sol|La|Si|[A-G])[#b♯♭]?";
const SUFFIX = "(?:maj|min|dim|aug|sus|add|m|M|°|º|ø|\\+|-|\\d|[#b](?=\\d)|\\(|\\))*";
const CHORD_RE = new RegExp(`^(${ROOT})(${SUFFIX})(?:/(${ROOT}))?(\\**)$`);

// "Solb" -> "Gb"
function toLetter(note) {
  const m = note.replace("♯", "#").replace("♭", "b").match(/^(Do|Re|Mi|Fa|Sol|La|Si|[A-G])([#b]?)$/);
  return (FROM_SOLFEGE[m[1]] ?? m[1]) + m[2];
}

export function noteToPc(note) {
  const n = toLetter(note);
  const shift = n[1] === "#" ? 1 : n[1] === "b" ? -1 : 0;
  return (LETTER_PC[n[0]] + shift + 12) % 12;
}

export function parseChord(text) {
  const m = text.match(CHORD_RE);
  if (!m) return null;
  return { root: toLetter(m[1]), suffix: m[2], bass: m[3] ? toLetter(m[3]) : null, mark: m[4] };
}

// Muestra un acorde en cifrado americano o en Do-Re-Mi
export function formatChord(chord, notation) {
  const c = parseChord(chord);
  if (!c) return chord;
  const name = (n) => (notation === "solfege" ? SOLFEGE[n[0]] + n.slice(1) : n);
  return name(c.root) + c.suffix + (c.bass ? "/" + name(c.bass) : "") + c.mark;
}

export function transposeChord(chord, semitones, targetKey) {
  const c = parseChord(chord);
  if (!c) return chord;
  const names = FLAT_KEYS.has(targetKey) ? FLATS : SHARPS;
  const move = (n) => names[(noteToPc(n) + semitones + 120) % 12];
  return move(c.root) + c.suffix + (c.bass ? "/" + move(c.bass) : "") + c.mark;
}

export const keyRoot = (key) => noteToPc(key.replace(/m$/, ""));
export const semitonesBetween = (from, to) => (keyRoot(to) - keyRoot(from) + 12) % 12;

const FILLER = /^(\||\|\||-|\/|%|\(?x\d+\)?|N\.?C\.?)$/i;

// Las letras copiadas de la web suelen traer caracteres invisibles entre los acordes:
// unos se ven como un espacio en blanco y otros no ocupan nada
const cleanLine = (line) =>
  line.replace(/[\u115F\u1160\u2800\u3164\uFFA0\p{Co}]/gu, " ").replace(/[\p{Cf}\u034F]/gu, "");

// Etiquetas de sección como [Intro] o [First Part]; [C] o [G#m] son acordes, no etiquetas
const stripLabels = (line) => line.replace(/\[([^\]]*)\]/g, (all, inner) => (parseChord(inner) ? all : " "));

// Una línea es de acordes si todo lo que contiene son acordes o separadores
export function isChordLine(line) {
  const tokens = stripLabels(cleanLine(line)).trim().split(/\s+/).filter((t) => !FILLER.test(t));
  return tokens.length > 0 && tokens.every((t) => parseChord(t));
}

function mapChordLine(line, fn) {
  let out = "";
  for (const { 0: token, index } of line.matchAll(/\[[^\]]*\]|[^\s[]+/g)) {
    // Cada acorde se queda en su columna para no desalinear la letra
    const gap = Math.max(index - out.length, out ? 1 : 0);
    out += " ".repeat(gap) + (parseChord(token) ? fn(token) : token);
  }
  return out;
}

// Aplica fn a cada acorde de una canción: líneas de acordes o [Acorde] dentro de la letra
export function mapSong(text, fn) {
  return text
    .split(/\r?\n/)
    .map(cleanLine)
    .map((line) =>
      isChordLine(line)
        ? mapChordLine(line, fn)
        : line.replace(/\[([^\]]+)\]/g, (all, chord) => (parseChord(chord) ? `[${fn(chord)}]` : all))
    )
    .join("\n");
}

// Adivina el tono a partir del primer acorde
export function guessKey(text) {
  let first = null;
  mapSong(text, (chord) => {
    first ??= chord;
    return chord;
  });
  if (!first) return null;
  const { root, suffix } = parseChord(first);
  const minor = /^(m(?!aj)|-)/.test(suffix);
  return (minor ? MINORS : MAJORS).find((k) => keyRoot(k) === noteToPc(root)) ?? null;
}

// Trastes donde poner la cejilla para tocar con posiciones abiertas
export function capoOptions(key) {
  const minor = key.endsWith("m");
  const easy = minor ? ["Am", "Em", "Dm"] : ["C", "G", "D", "A", "E"];
  return easy
    .map((shape) => ({ shape, fret: semitonesBetween(shape, key) }))
    .filter((o) => o.fret <= 7)
    .sort((a, b) => a.fret - b.fret);
}

export function chordType(chord) {
  const { suffix } = parseChord(chord);
  if (/°|º|dim/.test(suffix)) return "dim";
  return /^(m(?!aj)|-)/.test(suffix) ? "min" : "maj";
}

const INTERVALS = { maj: [0, 4, 7], min: [0, 3, 7], dim: [0, 3, 6] };

const EXTENDED = { 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11], sus4: [0, 5, 7], sus2: [0, 2, 7], 5: [0, 7] };

// Tipo de acorde que se sabe dibujar y tocar; "exact" es false si se simplificó
export function chordQuality(chord) {
  const suffix = parseChord(chord).suffix.replace(/[()]/g, "");
  const aliases = {
    "": "maj", M: "maj", maj: "maj", m: "min", min: "min", "-": "min", "°": "dim", "º": "dim", dim: "dim",
    7: "7", m7: "m7", min7: "m7", "-7": "m7", maj7: "maj7", M7: "maj7", "7M": "maj7", 5: "5", sus: "sus4", sus4: "sus4", sus2: "sus2",
  };
  const quality = aliases[suffix];
  return quality ? { quality, exact: true } : { quality: chordType(chord), exact: false };
}

// Notas como semitonos desde Do (la raíz va primero)
export function chordNotes(chord) {
  const root = noteToPc(parseChord(chord).root);
  const { quality } = chordQuality(chord);
  return (EXTENDED[quality] ?? INTERVALS[quality]).map((i) => root + i);
}

// Nota del bajo: la de "D/F#" o, si no la hay, la raíz
export function bassNote(chord) {
  const { root, bass } = parseChord(chord);
  return noteToPc(bass ?? root);
}

const OPEN_SHAPES = {
  "0maj": [-1, 3, 2, 0, 1, 0],
  "2maj": [-1, -1, 0, 2, 3, 2],
  "4maj": [0, 2, 2, 1, 0, 0],
  "7maj": [3, 2, 0, 0, 0, 3],
  "9maj": [-1, 0, 2, 2, 2, 0],
  "2min": [-1, -1, 0, 2, 3, 1],
  "4min": [0, 2, 2, 0, 0, 0],
  "9min": [-1, 0, 2, 2, 1, 0],
};

const OPEN_EXTENDED = {
  "25": [-1, -1, 0, 2, 3, -1],
  "45": [0, 2, 2, -1, -1, -1],
  "95": [-1, 0, 2, 2, -1, -1],
  "07": [-1, 3, 2, 3, 1, 0],
  "27": [-1, -1, 0, 2, 1, 2],
  "47": [0, 2, 0, 1, 0, 0],
  "77": [3, 2, 0, 0, 0, 1],
  "97": [-1, 0, 2, 0, 2, 0],
  "117": [-1, 2, 1, 2, 0, 2],
  "2m7": [-1, -1, 0, 2, 1, 1],
  "4m7": [0, 2, 0, 0, 0, 0],
  "9m7": [-1, 0, 2, 0, 1, 0],
  "0maj7": [-1, 3, 2, 0, 0, 0],
  "2maj7": [-1, -1, 0, 2, 2, 2],
  "5maj7": [-1, -1, 3, 2, 1, 0],
  "7maj7": [3, 2, 0, 0, 0, 2],
  "9maj7": [-1, 0, 2, 1, 2, 0],
  "2sus4": [-1, -1, 0, 2, 3, 3],
  "4sus4": [0, 2, 2, 2, 0, 0],
  "9sus4": [-1, 0, 2, 2, 3, 0],
  "2sus2": [-1, -1, 0, 2, 3, 0],
  "9sus2": [-1, 0, 2, 2, 0, 0],
};

// Posiciones con cejilla, relativas al traste de la raíz (null = no se toca)
const E_SHAPES = { 5: [0, 2, 2, null, null, null], 7: [0, 2, 0, 1, 0, 0], m7: [0, 2, 0, 0, 0, 0], maj7: [0, null, 1, 1, 0, null], sus4: [0, 2, 2, 2, 0, 0] };
const A_SHAPES = { 5: [null, 0, 2, 2, null, null], 7: [null, 0, 2, 0, 2, 0], m7: [null, 0, 2, 0, 1, 0], maj7: [null, 0, 2, 1, 2, 0], sus4: [null, 0, 2, 2, 3, 0], sus2: [null, 0, 2, 2, 0, 0] };

function extendedShape(root, quality) {
  const open = OPEN_EXTENDED[root + quality];
  if (open) return open;
  const e = (root - 4 + 12) % 12;
  const a = (root - 9 + 12) % 12;
  const useE = E_SHAPES[quality] && e > 0 && (e < a || a === 0);
  const [shape, fret] = useE ? [E_SHAPES[quality], e] : [A_SHAPES[quality], a];
  return shape.map((offset) => (offset === null ? -1 : fret + offset));
}

const OPEN_PCS = [4, 9, 2, 7, 11, 4];

// Pone el bajo de "D/F#" en una cuerda grave, si queda a mano
function withBass(frets, pc) {
  const fretted = frets.filter((f) => f > 0);
  const position = fretted.length ? Math.min(...fretted) : 1;
  for (const string of [0, 1, 2]) {
    const fret = (pc - OPEN_PCS[string] + 12) % 12;
    const reachable = fret === 0 ? position <= 3 : Math.abs(fret - position) <= 3;
    const rest = frets.slice(string + 1).filter((f) => f >= 0).length;
    if (reachable && rest >= 3) return [...Array(string).fill(-1), fret, ...frets.slice(string + 1)];
  }
  return frets;
}

// Notas MIDI que suenan: piano con bajo aparte; guitarra con las posiciones del diagrama
export function voicing(chord, instrument) {
  if (instrument === "guitar") {
    const strings = [40, 45, 50, 55, 59, 64];
    return { low: null, notes: guitarShape(chord).flatMap((fret, s) => (fret < 0 ? [] : [strings[s] + fret])) };
  }
  return { low: 36 + bassNote(chord), notes: chordNotes(chord).map((n) => 60 + n) };
}

// Trastes de la 6.ª a la 1.ª cuerda; -1 = no se toca
export function guitarShape(chord) {
  const root = noteToPc(parseChord(chord).root);
  const { quality } = chordQuality(chord);
  const frets = E_SHAPES[quality] || A_SHAPES[quality] ? extendedShape(root, quality) : triadShape(chord);
  return parseChord(chord).bass ? withBass(frets, bassNote(chord)) : frets;
}

// Verdadero si el dibujo refleja el acorde completo, con su bajo
export function isExactShape(chord) {
  const lowest = guitarShape(chord).findIndex((f) => f >= 0);
  const played = (OPEN_PCS[lowest] + guitarShape(chord)[lowest]) % 12;
  return chordQuality(chord).exact && played === bassNote(chord);
}

function triadShape(chord) {
  const root = noteToPc(parseChord(chord).root);
  const type = chordType(chord);
  const open = OPEN_SHAPES[root + type];
  if (open) return open;
  const e = (root - 4 + 12) % 12; // raíz en la 6.ª cuerda
  const a = (root - 9 + 12) % 12; // raíz en la 5.ª cuerda
  if (type === "dim") return [-1, a, a + 1, a + 2, a + 1, -1];
  const third = type === "maj" ? 1 : 0;
  if (e > 0 && (e < a || a === 0)) return [e, e + 2, e + 2, e + third, e, e];
  return [-1, a, a + 2, a + 2, a + 1 + third, a];
}

const OPEN_FINGERS = {
  "0maj": [0, 3, 2, 0, 1, 0],
  "2maj": [0, 0, 0, 1, 3, 2],
  "4maj": [0, 2, 3, 1, 0, 0],
  "7maj": [2, 1, 0, 0, 0, 3],
  "9maj": [0, 0, 1, 2, 3, 0],
  "2min": [0, 0, 0, 2, 3, 1],
  "4min": [0, 2, 3, 0, 0, 0],
  "9min": [0, 0, 2, 3, 1, 0],
};

// Dedo por cuerda (1 índice ... 4 meñique; 0 = ninguno), en el orden de guitarShape
export function guitarFingers(chord) {
  const root = noteToPc(parseChord(chord).root);
  const { quality } = chordQuality(chord);
  const plain = !parseChord(chord).bass;
  const frets = guitarShape(chord);
  if (plain && (quality === "maj" || quality === "min")) {
    if (OPEN_FINGERS[root + quality]) return OPEN_FINGERS[root + quality];
    if (frets[0] >= 0) return quality === "maj" ? [1, 3, 4, 2, 1, 1] : [1, 3, 4, 1, 1, 1];
    return quality === "maj" ? [0, 1, 2, 3, 4, 1] : [0, 1, 3, 4, 2, 1];
  }
  return assignFingers(frets);
}

// Reparte los dedos por orden de traste, usando cejilla si no hay cuerdas al aire en medio
function assignFingers(frets) {
  const pressed = frets.flatMap((fret, string) => (fret > 0 ? [{ fret, string }] : []));
  pressed.sort((a, b) => a.fret - b.fret || a.string - b.string);
  const fingers = [0, 0, 0, 0, 0, 0];
  if (!pressed.length) return fingers;
  const low = pressed[0].fret;
  const atLow = pressed.filter((p) => p.fret === low);
  const barre = atLow.length > 1 && !frets.slice(atLow[0].string).includes(0) && (pressed.length > 4 || frets[atLow[0].string] === low && atLow.at(-1).string === 5);
  let next = 1;
  if (barre) {
    atLow.forEach((p) => (fingers[p.string] = 1));
    next = 2;
  }
  for (const p of pressed) {
    if (!fingers[p.string]) fingers[p.string] = Math.min(next++, 4);
  }
  return fingers;
}
