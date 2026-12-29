import { useEffect, useRef, useState } from "react";
import SongSheet from "./SongSheet.jsx";
import useFollow from "./useFollow.js";
import useWakeLock from "./useWakeLock.js";
import { chordPositions } from "../music/follow.js";
import { Left, Play, Right, Stop } from "./Icons.jsx";
import { renderSong } from "../music/song.js";
import { formatChord } from "../music/theory.js";
import { startDrums, startMetronome } from "../music/audio.js";
import { RHYTHMS } from "../music/drums.js";

export default function StageMode({ songs, start, instrument: usualInstrument, notation, onClose, onChange, onPrint, onLive }) {
  const [position, setPosition] = useState(start);
  const [scrolling, setScrolling] = useState(false);
  const [speed, setSpeed] = useState(20); // píxeles por segundo
  const [size, setSize] = useState(18);
  const [metronome, setMetronome] = useState(false);
  const [drums, setDrums] = useState(false);
  const [edits, setEdits] = useState({}); // tempo y ritmo cambiados en esta sesión
  const [error, setError] = useState("");
  const box = useRef(null);
  const song = songs[position];
  const bpm = edits[position]?.bpm ?? song.bpm ?? 90;
  const rhythm = edits[position]?.rhythm ?? song.rhythm ?? "pop";
  const { to, chosen, result } = renderSong(song, song.index, notation);
  useWakeLock();

  const [instrument, setInstrument] = useState(usualInstrument);
  const [withDrums, setWithDrums] = useState(true);
  const value = (name) => (edits[position] && name in edits[position] ? edits[position][name] : song[name]);
  const bars = value("bars") ?? 1;
  const timing = value("timing");
  // Suena el tono real: con cejilla, las posiciones escritas no son las notas que se oyen
  const sounding = renderSong({ ...song, capo: 0 }, song.index, "letters").result;
  const follow = useFollow({
    chords: chordPositions(sounding).map((c) => c.chord),
    timing, bars, bpm, rhythm, instrument,
    drums: withDrums,
    onTiming: (beats) => change({ timing: beats }),
    onError: setError,
  });
  const silence = () => {
    setScrolling(false);
    setMetronome(false);
    setDrums(false);
    setError("");
  };

  // En un ensayo en vivo, los demás ven la misma canción y el mismo acorde
  const playing = follow.mode !== null;
  useEffect(() => {
    onLive?.({ position, cursor: follow.cursor, playing });
  }, [onLive, position, follow.cursor, playing]);

  // La pantalla sigue al acorde que suena
  useEffect(() => {
    if (!follow.mode) return;
    box.current.querySelector(`[data-chord="${follow.cursor}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [follow.mode, follow.cursor]);

  const go = (step) => {
    setPosition((p) => Math.min(songs.length - 1, Math.max(0, p + step)));
    setScrolling(false);
    follow.reset();
    box.current.scrollTo(0, 0);
  };

  useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => (document.body.style.overflow = "");
  }, []);

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    if (!scrolling) return;
    const el = box.current;
    let last = performance.now();
    let y = el.scrollTop;
    let frame = requestAnimationFrame(function step(now) {
      // Si el músico desplaza con el dedo, se continúa desde ahí
      if (Math.abs(el.scrollTop - y) > 2) y = el.scrollTop;
      y += (speed * (now - last)) / 1000;
      last = now;
      el.scrollTop = y;
      if (y >= el.scrollHeight - el.clientHeight) setScrolling(false);
      else frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [scrolling, speed]);

  const beats = RHYTHMS.find((r) => r.id === rhythm).pulses;
  useEffect(() => (metronome ? startMetronome(bpm, beats) : undefined), [metronome, bpm, beats]);
  useEffect(() => (drums ? startDrums(rhythm, bpm, (e) => setError(e.message)) : undefined), [drums, rhythm, bpm]);

  const change = (changes) => {
    setEdits({ ...edits, [position]: { ...edits[position], ...changes } });
    onChange(song.id, changes);
  };
  const changeBpm = (value) => change({ bpm: value });

  return (
    <div className="safe-top fixed inset-0 z-50 flex flex-col bg-night" data-closable role="dialog" aria-modal="true" aria-label="Modo escenario">
      <header className="flex items-center justify-between gap-2 border-b border-line px-3 py-2">
        <div className="min-w-0">
          <div className="title truncate">{song.title || "Canción"}</div>
          <div className="truncate text-sm text-mute">
            {to && <span className="text-gold">{formatChord(to, notation)}</span>}
            {chosen && ` · cejilla ${chosen.fret}`}
            {songs.length > 1 && ` · ${position + 1} de ${songs.length}`}
            {onLive && <span className="text-mint"> · en vivo</span>}
          </div>
        </div>
        <div className="flex gap-2">
          <button className="btn" onClick={() => setSize((s) => Math.max(12, s - 2))} aria-label="Letra más pequeña">A−</button>
          <button className="btn" onClick={() => setSize((s) => Math.min(40, s + 2))} aria-label="Letra más grande">A+</button>
          <button className="btn" onClick={onClose}>Salir</button>
        </div>
      </header>

      <div ref={box} className="flex-1 overflow-auto px-4 py-6">
        <div style={{ fontSize: size }} className="mx-auto w-fit min-w-[min(100%,40rem)] pb-[60vh] leading-relaxed">
          <SongSheet text={result} active={follow.cursor} onPick={follow.pick} />
        </div>
      </div>

      <div className={`flex flex-wrap items-center justify-center gap-2 border-t border-line px-3 py-2 text-sm ${follow.mode === "mark" ? "" : "max-sm:flex-nowrap max-sm:justify-start max-sm:overflow-x-auto max-sm:*:shrink-0"}`}>
        {follow.mode === "mark" ? (
          <>
            <button className="btn btn-on !px-10 !py-3 text-base" onClick={follow.tap} autoFocus>
              {follow.tapped === 0 ? "Toca al empezar" : "Cambio de acorde"}
            </button>
            <button className="btn" onClick={follow.finish} disabled={follow.tapped < 2}>Guardar hasta aquí</button>
            <button className="btn" onClick={follow.cancel}>Cancelar</button>
            <span className="text-mute">Marca cada cambio al ritmo de {bpm} BPM</span>
          </>
        ) : (
          <>
            <button className={`btn ${follow.mode === "play" ? "btn-on" : ""}`} onClick={() => { if (follow.mode) follow.stop(); else { silence(); follow.play(); } }}>
              {follow.mode === "play" ? <Stop /> : <Play />} Acompañar
            </button>
            <button className="btn" onClick={() => { follow.pick(0); box.current.scrollTo(0, 0); }}>Al inicio</button>
            <select className="field !w-auto !rounded-full !py-2" value={instrument} aria-label="Instrumento" onChange={(e) => setInstrument(e.target.value)}>
              <option value="piano">Piano</option>
              <option value="guitar">Guitarra</option>
            </select>
            <button className={`btn ${withDrums ? "btn-on" : ""}`} aria-pressed={withDrums} onClick={() => setWithDrums(!withDrums)}>Con batería</button>
            <select className="field !w-auto !rounded-full !py-2" value={bars} aria-label="Duración de cada acorde" onChange={(e) => change({ bars: Number(e.target.value) })}>
              <option value="0.5">½ compás por acorde</option>
              <option value="1">1 compás por acorde</option>
              <option value="2">2 compases por acorde</option>
            </select>
            <button className="btn" onClick={() => { silence(); follow.mark(); }}>Marcar cambios</button>
            {timing?.length > 0 && <button className="btn" onClick={() => change({ timing: null })}>Borrar marcas</button>}
          </>
        )}
      </div>

      <footer className="flex flex-wrap items-center justify-center gap-2 border-t border-line px-3 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] text-sm max-sm:flex-nowrap max-sm:justify-start max-sm:overflow-x-auto max-sm:*:shrink-0">
        {songs.length > 1 && (
          <button className="btn" onClick={() => go(-1)} disabled={position === 0} aria-label="Canción anterior"><Left /></button>
        )}
        <button className={`btn ${scrolling ? "btn-on" : ""}`} onClick={() => { follow.stop(); setScrolling(!scrolling); }}>
          {scrolling ? <Stop /> : <Play />} Desplazar
        </button>
        <input type="range" className="w-24 accent-gold" min="5" max="80" value={speed} aria-label="Velocidad de desplazamiento" onChange={(e) => setSpeed(Number(e.target.value))} />
        <button className={`btn ${metronome ? "btn-on" : ""}`} onClick={() => { if (follow.mode === "play") follow.stop(); setMetronome(!metronome); setDrums(false); }}>Metrónomo</button>
        <button className={`btn ${drums ? "btn-on" : ""}`} onClick={() => { follow.stop(); setDrums(!drums); setMetronome(false); setError(""); }}>Batería</button>
        <select className="field !w-auto !rounded-full !py-2" value={rhythm} aria-label="Ritmo" onChange={(e) => {
          const { tempo } = RHYTHMS.find((r) => r.id === e.target.value);
          change({ rhythm: e.target.value, ...(tempo && { bpm: tempo }) });
        }}>
          {RHYTHMS.map((r) => (
            <option key={r.id} value={r.id}>{r.name}</option>
          ))}
        </select>
        {error && <span className="text-red-400">{error}</span>}
        <button className="btn" onClick={() => changeBpm(Math.max(40, bpm - 2))} aria-label="Más lento">−</button>
        <span className="w-16 text-center tabular-nums">{bpm} BPM</span>
        <button className="btn" onClick={() => changeBpm(Math.min(220, bpm + 2))} aria-label="Más rápido">+</button>
        <button className="btn web-only" onClick={() => onPrint(songs)}>PDF</button>
        {songs.length > 1 && (
          <button className="btn" onClick={() => go(1)} disabled={position === songs.length - 1} aria-label="Canción siguiente"><Right /></button>
        )}
      </footer>
    </div>
  );
}
