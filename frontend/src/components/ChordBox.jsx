import { formatChord, guitarFingers, guitarShape } from "../music/theory.js";

const x = (string) => 30 + string * 32;
const y = (fret) => 42 + (fret - 0.5) * 46;

// Diagrama de un acorde visto de frente: la cuerda más grave a la izquierda
export default function ChordBox({ chord, notation }) {
  const frets = guitarShape(chord);
  const fingers = guitarFingers(chord);
  const highest = Math.max(...frets);
  const first = highest <= 4 ? 1 : Math.min(...frets.filter((f) => f > 0));
  const rows = Math.max(4, highest - first + 1);
  const bottom = 42 + rows * 46;
  return (
    <svg viewBox={`0 0 220 ${bottom + 8}`} className="mx-auto w-full max-w-56" role="img" aria-label={`Cómo se toca ${formatChord(chord, notation)}`}>
      <rect x="30" y="42" width="160" height={rows * 46} rx="4" fill="#2b1d17" />
      {Array.from({ length: rows + 1 }, (_, f) => (
        <line key={f} x1="30" x2="190" y1={42 + f * 46} y2={42 + f * 46} stroke={f === 0 && first === 1 ? "#eef0f6" : "#7d7468"} strokeWidth={f === 0 && first === 1 ? 7 : 2} />
      ))}
      {Array.from({ length: rows }, (_, f) => (
        <text key={f} x="12" y={y(f + 1) + 5} textAnchor="middle" fontSize="13" fill="#8b93a9">{first + f}</text>
      ))}
      {frets.map((fret, s) => (
        <g key={s}>
          <line x1={x(s)} x2={x(s)} y1="42" y2={bottom} stroke={fret < 0 ? "#f8717166" : "#b9bdcb"} strokeWidth={3 - s * 0.35} />
          {fret < 0 && <text x={x(s)} y="30" textAnchor="middle" fontSize="18" fill="#f87171">×</text>}
          {fret === 0 && <circle cx={x(s)} cy="24" r="7" fill="none" stroke="#e9b45a" strokeWidth="2" />}
          {fret > 0 && (
            <>
              <circle cx={x(s)} cy={y(fret - first + 1)} r="13" fill="#e9b45a" />
              <text x={x(s)} y={y(fret - first + 1) + 5} textAnchor="middle" fontSize="14" fontWeight="bold" fill="#0b0d14">{fingers[s] || ""}</text>
            </>
          )}
        </g>
      ))}
    </svg>
  );
}
