import { isChordLine } from "../music/theory.js";

// Texto de la canción con los acordes resaltados, respetando las columnas
export default function SongSheet({ text, className = "" }) {
  return (
    <pre className={`font-mono ${className}`}>
      {text.split("\n").map((line, i) => (
        <div key={i} className={isChordLine(line) ? "chord-line font-bold text-gold" : ""}>
          {isChordLine(line)
            ? line
            : line.split(/(\[[^\]]+\])/).map((part, j) =>
                j % 2 ? <span key={j} className="chord-line font-bold text-gold">{part}</span> : part
              )}
          {line ? "" : " "}
        </div>
      ))}
    </pre>
  );
}
