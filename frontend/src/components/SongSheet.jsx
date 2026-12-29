import { isChordLine } from "../music/theory.js";
import { chordPositions } from "../music/follow.js";

const GOLD = "chord-line font-bold text-gold";

// Línea en la que cada acorde se puede tocar; "active" es el número del que suena
function Clickable({ line, chords, active, onPick }) {
  const parts = [];
  let end = 0;
  for (const c of chords) {
    parts.push(line.slice(end, c.start));
    parts.push(
      <button
        key={c.i}
        type="button"
        data-chord={c.i}
        aria-current={c.i === active || undefined}
        className={`${GOLD} cursor-pointer rounded aria-[current]:bg-gold aria-[current]:text-night`}
        onClick={() => onPick(c.i)}
      >
        {line.slice(c.start, c.end)}
      </button>
    );
    end = c.end;
  }
  parts.push(line.slice(end));
  return parts;
}

// Texto de la canción con los acordes resaltados, respetando las columnas
export default function SongSheet({ text, className = "", active, onPick }) {
  const positions = onPick ? chordPositions(text).map((c, i) => ({ ...c, i })) : [];
  return (
    <pre className={`font-mono ${className}`}>
      {text.split("\n").map((line, i) => {
        const chords = positions.filter((c) => c.line === i);
        const playing = chords.some((c) => c.i === active);
        return (
          <div key={i} className={`${isChordLine(line) ? GOLD : ""} ${playing ? "rounded bg-raised" : ""}`}>
            {chords.length > 0 ? (
              <Clickable line={line} chords={chords} active={active} onPick={onPick} />
            ) : isChordLine(line) ? (
              line
            ) : (
              line.split(/(\[[^\]]+\])/).map((part, j) => (j % 2 ? <span key={j} className={GOLD}>{part}</span> : part))
            )}
            {line ? "" : " "}
          </div>
        );
      })}
    </pre>
  );
}
