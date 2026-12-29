import { formatChord, guitarFingers, guitarShape } from "../music/theory.js";

const FRETS = 14;
const NUT = 52;
const FRET_WIDTH = 46;
const STRING_NAMES = ["E", "A", "D", "G", "B", "E"]; // de la 6.ª a la 1.ª
const MARKERS = [3, 5, 7, 9, 12];

const stringY = (s) => 22 + (5 - s) * 24; // la 6.ª cuerda queda abajo
const fretX = (f) => NUT + (f - 0.5) * FRET_WIDTH;

export default function Fretboard({ chord, notation }) {
  const frets = guitarShape(chord);
  const fingers = guitarFingers(chord);
  const name = formatChord(chord, notation);

  // Cejilla: el índice pisa varias cuerdas en el mismo traste
  const barre = fingers.flatMap((finger, s) => (finger === 1 ? [s] : []));

  return (
    <figure className="w-full">
      <div className="overflow-x-auto rounded-2xl bg-night/60 p-2">
        <svg viewBox={`0 0 ${NUT + FRETS * FRET_WIDTH + 8} 176`} className="w-full min-w-[520px] sm:min-w-0" role="img" aria-label={`Mástil de guitarra: ${name}`}>
          <rect x={NUT} y={stringY(5) - 12} width={FRETS * FRET_WIDTH} height={144} fill="#2b1d17" />
          {MARKERS.map((f) => (
            <g key={f} fill="#6b5446">
              {f === 12 ? (
                <>
                  <circle cx={fretX(f)} cy="58" r="6" />
                  <circle cx={fretX(f)} cy="106" r="6" />
                </>
              ) : (
                <circle cx={fretX(f)} cy="82" r="6" />
              )}
              <text x={fretX(f)} y="172" textAnchor="middle" fontSize="11" fill="#8b93a9">{f}</text>
            </g>
          ))}
          {Array.from({ length: FRETS + 1 }, (_, f) => (
            <line key={f} x1={NUT + f * FRET_WIDTH} x2={NUT + f * FRET_WIDTH} y1={stringY(5) - 12} y2={stringY(0) + 12} stroke={f ? "#7d7468" : "#eef0f6"} strokeWidth={f ? 2 : 6} />
          ))}
          {STRING_NAMES.map((letter, s) => (
            <g key={s}>
              <line x1={NUT} x2={NUT + FRETS * FRET_WIDTH} y1={stringY(s)} y2={stringY(s)} stroke="#8b93a9" strokeWidth={3 - s * 0.4} />
              <text x="10" y={stringY(s) + 4} textAnchor="middle" fontSize="11" fill="#8b93a9">
                {formatChord(letter, notation)}
              </text>
            </g>
          ))}

          {barre.length > 1 && (
            <line x1={fretX(frets[barre[0]])} x2={fretX(frets[barre[0]])} y1={stringY(barre.at(-1))} y2={stringY(barre[0])} stroke="#e9b45a" strokeWidth="14" strokeLinecap="round" opacity="0.6" />
          )}

          {frets.map((f, s) => {
            if (f < 0) {
              return <text key={s} x="34" y={stringY(s) + 5} textAnchor="middle" fontSize="16" fill="#f87171">×</text>;
            }
            if (f === 0) {
              return <circle key={s} cx="34" cy={stringY(s)} r="7" fill="none" stroke="#e9b45a" strokeWidth="2" />;
            }
            return (
              <g key={s}>
                <circle cx={fretX(f)} cy={stringY(s)} r="10" fill="#e9b45a" />
                <text x={fretX(f)} y={stringY(s) + 4} textAnchor="middle" fontSize="12" fontWeight="bold" fill="#0b0d14">{fingers[s]}</text>
              </g>
            );
          })}
        </svg>
      </div>
      <figcaption className="text-xs text-mute mt-2">
        Dedos: 1 índice, 2 medio, 3 anular, 4 meñique. ○ cuerda al aire, × no se toca.
      </figcaption>
    </figure>
  );
}
