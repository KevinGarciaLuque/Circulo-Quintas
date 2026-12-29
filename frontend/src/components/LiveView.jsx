import { useEffect, useRef, useState } from "react";
import SongSheet from "./SongSheet.jsx";
import useWakeLock from "./useWakeLock.js";
import { renderSong } from "../music/song.js";
import { formatChord } from "../music/theory.js";

const noop = () => {};

// Lo que ve cada músico: la pantalla sigue al director, sin controles sobre la lista
export default function LiveView({ room, notation, onNotation }) {
  const [songs, setSongs] = useState([]);
  const [live, setLive] = useState({ position: 0, cursor: 0, playing: false });
  const [status, setStatus] = useState("connecting"); // connecting, on, retrying, ended, missing
  const [size, setSize] = useState(18);
  const box = useRef(null);
  useWakeLock();

  useEffect(() => {
    const source = new EventSource(`/api/rooms/${room}/events`);
    source.addEventListener("songs", (e) => setSongs(JSON.parse(e.data)));
    source.addEventListener("live", (e) => {
      setLive(JSON.parse(e.data));
      setStatus("on");
    });
    source.addEventListener("end", () => {
      source.close();
      setStatus("ended");
    });
    // El navegador reintenta solo, salvo que el servidor responda que la sala no está
    source.onerror = () => setStatus(source.readyState === EventSource.CLOSED ? "missing" : "retrying");
    return () => source.close();
  }, [room]);

  const song = songs[live.position];
  const next = songs[live.position + 1];
  const view = song && renderSong(song, song.index, notation);

  useEffect(() => {
    box.current?.scrollTo(0, 0);
  }, [song?.id]);

  useEffect(() => {
    box.current?.querySelector(`[data-chord="${live.cursor}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [song?.id, live.cursor, live.playing, size]);

  const notice = {
    connecting: "Conectando con la sala…",
    retrying: "Se perdió la conexión. Reintentando…",
    ended: "El director terminó el ensayo.",
    missing: "Esta sala no existe o ya terminó. Pide un enlace nuevo.",
  }[status];

  return (
    <div className="fixed inset-0 flex flex-col bg-night">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-3 py-2">
        <div className="min-w-0">
          <div className="title truncate">{song?.title ?? "Ensayo en vivo"}</div>
          {view && (
            <div className="truncate text-sm text-mute">
              {view.to && <span className="text-gold">{formatChord(view.to, notation)}</span>}
              {view.chosen && ` · cejilla ${view.chosen.fret}`}
              {` · ${live.position + 1} de ${songs.length}`}
              {live.playing && <span className="text-mint"> · sonando</span>}
            </div>
          )}
        </div>
        <div className="flex gap-2">
          <button className="btn" onClick={() => onNotation(notation === "solfege" ? "letters" : "solfege")}>{notation === "solfege" ? "C D E" : "Do Re Mi"}</button>
          <button className="btn" onClick={() => setSize((s) => Math.max(12, s - 2))} aria-label="Letra más pequeña">A−</button>
          <button className="btn" onClick={() => setSize((s) => Math.min(40, s + 2))} aria-label="Letra más grande">A+</button>
        </div>
      </header>

      {notice && <p className="border-b border-line px-3 py-2 text-center text-sm text-gold" role="status">{notice}</p>}

      <div ref={box} className="flex-1 overflow-auto px-4 py-6">
        {view && (
          <div style={{ fontSize: size }} className="mx-auto w-fit min-w-[min(100%,40rem)] pb-[60vh] leading-relaxed">
            <SongSheet text={view.result} active={live.cursor} onPick={noop} />
          </div>
        )}
      </div>

      {next && <footer className="truncate border-t border-line px-3 py-2 text-center text-sm text-mute">Sigue: {next.title}</footer>}
    </div>
  );
}
