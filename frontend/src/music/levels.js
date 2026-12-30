// Grupos de acordes para practicar
export const LEVELS = [
  { id: "first", name: "Primeros 4 acordes", level: "Principiante", chords: ["G", "D", "Em", "C"] },
  { id: "open", name: "Acordes abiertos", level: "Principiante", chords: ["A", "E", "Am", "Dm", "F"] },
  { id: "fifths", name: "Acordes de quinta", level: "Principiante", chords: ["G5", "D5", "E5", "A5", "C5"] },
  { id: "sevenths", name: "Acordes de séptima", level: "Intermedio", chords: ["G7", "A7", "E7", "D7", "B7", "C7"] },
  { id: "family", name: "Familia de Sol", level: "Intermedio", chords: ["G", "C", "D", "Em", "Am", "Bm"] },
  { id: "soft", name: "Séptimas mayores y menores", level: "Intermedio", chords: ["Cmaj7", "Fmaj7", "Am7", "Em7", "Dm7"] },
  { id: "sus", name: "Suspendidos", level: "Intermedio", chords: ["Dsus4", "Dsus2", "Asus4", "Asus2", "Esus4"] },
];

export const ROUND = 60; // segundos de la partida contra reloj
const GOALS = [3, 6, 9, 12, 16]; // acordes para ganar cada estrella

export const stars = (score) => GOALS.filter((goal) => score >= goal).length;

// Otro acorde del grupo, distinto del actual
export function nextChord(chords, current, random = Math.random) {
  const rest = chords.filter((chord) => chord !== current);
  return rest[Math.floor(random() * rest.length)] ?? chords[0];
}
