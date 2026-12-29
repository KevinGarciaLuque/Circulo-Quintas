import { chordNotes, formatChord, guitarShape } from "../music/theory.js";
import Fretboard from "./Fretboard.jsx";

function Guitar({ chord }) {
  const frets = guitarShape(chord);
  const used = frets.filter((f) => f > 0);
  const base = Math.max(...used) <= 4 ? 1 : Math.min(...used);
  const x = (string) => 22 + string * 16;
  const y = (row) => 24 + row * 22;
  return (
    <svg viewBox="0 0 120 120" className="w-32 shrink-0 fill-ink" role="img" aria-label={`Guitarra: ${chord}`}>
      {[0, 1, 2, 3, 4].map((r) => (
        <line key={r} x1={x(0)} x2={x(5)} y1={y(r)} y2={y(r)} stroke="#8b93a9" strokeWidth={r === 0 && base === 1 ? 4 : 1} />
      ))}
      {frets.map((f, s) => (
        <g key={s}>
          <line x1={x(s)} x2={x(s)} y1={y(0)} y2={y(4)} stroke="#8b93a9" />
          {f > 0 ? (
            <circle cx={x(s)} cy={y(f - base) + 11} r="6" fill="#e9b45a" />
          ) : (
            <text x={x(s)} y={17} textAnchor="middle" fontSize="11">{f === 0 ? "○" : "×"}</text>
          )}
        </g>
      ))}
      {base > 1 && <text x="2" y={y(0) + 15} fontSize="10">{base}fr</text>}
    </svg>
  );
}

const WHITE = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19, 21, 23];
const BLACK = [[1, 1], [3, 2], [6, 4], [8, 5], [10, 6], [13, 8], [15, 9], [18, 11], [20, 12], [22, 13]];

function Piano({ chord }) {
  const on = new Set(chordNotes(chord));
  return (
    <svg viewBox="0 0 224 80" className="w-full max-w-72" role="img" aria-label={`Piano: ${chord}`}>
      {WHITE.map((pc, i) => (
        <rect key={pc} x={i * 16} y="0" width="16" height="80" fill={on.has(pc) ? "#e9b45a" : "#eef0f6"} stroke="#8b93a9" />
      ))}
      {BLACK.map(([pc, pos]) => (
        <rect key={pc} x={pos * 16 - 5} y="0" width="10" height="50" fill={on.has(pc) ? "#e9b45a" : "#0b0d14"} stroke="#0b0d14" />
      ))}
    </svg>
  );
}

export default function ChordDiagrams({ chord, notation }) {
  return (
    <div className="card space-y-4">
      <div className="flex flex-wrap items-center justify-around gap-4">
        <div className="min-w-20 text-center">
          <div className="text-xs uppercase tracking-[0.2em] text-mute">Acorde</div>
          <div className="font-display text-4xl text-gold">{formatChord(chord, notation)}</div>
        </div>
        <Guitar chord={chord} />
        <Piano chord={chord} />
      </div>
      <Fretboard chord={chord} notation={notation} />
    </div>
  );
}
