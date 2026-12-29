// Cada carácter es una subdivisión del compás: X fuerte, x normal, . silencio.
// "pulses" es lo que marca el tempo (en 6/8, la negra con puntillo)
export const RHYTHMS = [
  { id: "pop", name: "Pop", pulses: 4, steps: 4, tracks: {
    kick: "X.......X.x.....",
    snare: "....X.......X...",
    hat: "X.x.X.x.X.x.X.x.",
  } },
  { id: "balada", name: "Balada", pulses: 4, steps: 4, tracks: {
    kick: "X.........x.....",
    stick: "....X.......X...",
    hat: "x.x.x.x.x.x.x.x.",
  } },
  { id: "rock", name: "Rock", pulses: 4, steps: 4, tracks: {
    kick: "X.....x.X.x.....",
    snare: "....X.......X...",
    hat: "X.x.X.x.X.x.X.x.",
  } },
  { id: "cumbia", name: "Cumbia", pulses: 4, steps: 4, tracks: {
    kick: "X...x...X...x...",
    guiroLong: "X...X...X...X...",
    guiroShort: "..xx..xx..xx..xx",
    congaHigh: "..x...x...x...x.",
    congaLow: "......xx......xx",
  } },
  { id: "vals", name: "Vals 3/4", pulses: 3, steps: 4, tracks: {
    kick: "X...........",
    stick: "....x...x...",
    hat: "X...x...x...",
  } },
  { id: "seis", name: "6/8", pulses: 2, steps: 3, tracks: {
    kick: "X.....",
    snare: "...X..",
    hat: "XxxXxx",
  } },
  // Urbanos: "tempo" es la velocidad habitual del género
  { id: "reggaeton", name: "Reggaetón", pulses: 4, steps: 4, tempo: 95, tracks: {
    kickUrban: "X...X...X...X...",
    snareUrban: "...x..X....x..X.",
    hatUrban: "x.x.x.x.x.x.x.x.",
  } },
  { id: "dancehall", name: "Dancehall", pulses: 4, steps: 4, tempo: 100, tracks: {
    kickUrban: "X..X....X..X....",
    clap: "......X.......X.",
    hatUrban: "..X...X...X...x.",
    hatOpen: "..............x.",
  } },
  // Trap a medio tiempo, con redobles de platillo en fusas
  { id: "trap", name: "Trap", pulses: 4, steps: 8, tempo: 140, tracks: {
    kick808: "X.............x.....X...........",
    clap: "................X...............",
    hatUrban: "X.x.x.x.X.x.x.x.X.x.x.x.X.x.xxxx",
  } },
];

export const PIECES = ["kick", "snare", "stick", "hat", "crash", "guiroLong", "guiroShort", "congaHigh", "congaLow", "kick808", "kickUrban", "clap", "snareUrban", "hatUrban", "hatOpen"];

const LEVELS = { kick: 1, snare: 0.8, stick: 0.6, hat: 0.35, crash: 0.5, guiroLong: 0.45, guiroShort: 0.4, congaHigh: 0.55, congaLow: 0.65,
  kick808: 0.9, kickUrban: 0.95, clap: 0.6, snareUrban: 0.55, hatUrban: 0.3, hatOpen: 0.25 };

export const findRhythm = (id) => RHYTHMS.find((r) => r.id === id);
export const barSeconds = (rhythm, bpm) => (rhythm.pulses * 60) / bpm;

// Golpes de un compás, con el segundo en que suena cada uno
export function barHits(rhythm, bpm) {
  const stepSeconds = 60 / bpm / rhythm.steps;
  return Object.entries(rhythm.tracks).flatMap(([piece, pattern]) =>
    [...pattern].flatMap((mark, i) =>
      mark === "." ? [] : [{ piece, time: i * stepSeconds, volume: LEVELS[piece] * (mark === "X" ? 1 : 0.65) }]
    )
  );
}
