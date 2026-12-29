import { useEffect } from "react";
import { createPortal } from "react-dom";
import SongSheet from "./SongSheet.jsx";
import { renderSong } from "../music/song.js";
import { formatChord } from "../music/theory.js";

// Hoja que solo se ve al imprimir; desde ahí se guarda como PDF
export default function PrintSheet({ songs, notation, onDone }) {
  useEffect(() => {
    window.addEventListener("afterprint", onDone, { once: true });
    const timer = setTimeout(() => window.print(), 100);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("afterprint", onDone);
    };
  }, [onDone]);

  return createPortal(
    <div className="print-sheet">
      {songs.map((song, i) => {
        const { to, chosen, result } = renderSong(song, song.index, notation);
        return (
          <article key={i}>
            <h1>{song.title || "Canción"}</h1>
            <p>
              {to && `Tono: ${formatChord(to, notation)}`}
              {chosen && ` · Cejilla en el traste ${chosen.fret}`}
              {` · ${song.bpm ?? 90} BPM`}
            </p>
            <SongSheet text={result} />
          </article>
        );
      })}
    </div>,
    document.body
  );
}
