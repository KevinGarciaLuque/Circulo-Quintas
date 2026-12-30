import { useEffect, useRef, useState } from "react";
import ChordBox from "./ChordBox.jsx";
import usePersisted from "./usePersisted.js";
import useWakeLock from "./useWakeLock.js";
import { playChord, stopAudio } from "../music/audio.js";
import { playChime } from "../music/chime.js";
import { LEVELS, ROUND, nextChord, stars } from "../music/levels.js";
import { SIZE, listenTo, matchChord } from "../music/listen.js";
import { microphoneError, openMicrophone } from "../music/microphone.js";
import { DIATONIC, formatChord } from "../music/theory.js";

const EVERY = 120; // milisegundos entre lecturas
const PAUSE = 1100; // lo que se ve el ✓ antes del siguiente acorde
const NOTE_NAMES = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];

const Stars = ({ count }) => (
  <span className="text-gold" aria-label={`${count} de 5 estrellas`}>
    {"★".repeat(count)}
    <span className="text-line">{"★".repeat(5 - count)}</span>
  </span>
);

// Una partida: enseña un acorde, escucha la guitarra y marca cuando suena bien
function Round({ level, timed, notation, onExit, onFinish }) {
  const [chord, setChord] = useState(() => (timed ? nextChord(level.chords, null) : level.chords[0]));
  const [score, setScore] = useState(0);
  const [good, setGood] = useState(false);
  const [hint, setHint] = useState("Toca todas las cuerdas del acorde");
  const [left, setLeft] = useState(ROUND);
  const [error, setError] = useState("");
  const live = useRef({ chord, score: 0, hits: [], wait: 0 });
  const over = timed && left <= 0;
  useWakeLock();

  const show = (next) => {
    live.current.chord = next;
    live.current.hits = [];
    setChord(next);
    setGood(false);
    setHint("Toca todas las cuerdas del acorde");
  };

  const onSamples = (samples, rate) => {
    const state = live.current;
    if (performance.now() < state.wait) return;
    const reading = listenTo(samples, rate);
    if (!reading) {
      state.hits = [];
      return;
    }
    const { ok, missing } = matchChord(reading, state.chord);
    state.hits = [...state.hits.slice(-2), ok];
    // Vale con dos lecturas buenas de las tres últimas
    if (state.hits.filter(Boolean).length < 2) {
      if (!ok) setHint(missing.length ? `No oigo ${missing.map((n) => formatChord(NOTE_NAMES[n], notation)).join(" ni ")}` : "Casi: revisa los dedos y vuelve a rasguear");
      return;
    }
    state.wait = performance.now() + PAUSE;
    state.score++;
    setScore(state.score);
    setGood(true);
    setHint("¡Bien!");
    playChime();
    setTimeout(() => live.current.chord === state.chord && show(nextChord(level.chords, state.chord)), PAUSE - 100);
  };

  const handler = useRef(onSamples);
  useEffect(() => {
    handler.current = onSamples;
  });

  useEffect(() => {
    if (over) return;
    let release;
    let gone = false;
    openMicrophone(SIZE, EVERY, (samples, rate) => handler.current(samples, rate))
      .then((stop) => (gone ? stop() : (release = stop)))
      .catch((e) => setError(microphoneError(e)));
    return () => {
      gone = true;
      release?.();
    };
  }, [over]);

  useEffect(() => () => stopAudio(), []);

  // Al salir de la pantalla se suelta el micrófono
  useEffect(() => {
    const onHidden = () => document.visibilityState === "hidden" && onExit();
    document.addEventListener("visibilitychange", onHidden);
    return () => document.removeEventListener("visibilitychange", onHidden);
  }, [onExit]);

  useEffect(() => {
    if (!timed || error) return;
    const timer = setInterval(() => setLeft((s) => s - 1), 1000);
    return () => clearInterval(timer);
  }, [timed, error]);

  useEffect(() => {
    if (over) onFinish(live.current.score);
  }, [over]); // eslint-disable-line react-hooks/exhaustive-deps

  const hear = () => {
    live.current.wait = performance.now() + 2600; // que no se apruebe con el sonido de la app
    live.current.hits = [];
    playChord(chord, "guitar");
  };

  return (
    <div className="card space-y-3 text-center" data-closable>
      <div className="flex items-center justify-between gap-2">
        <button className="btn !px-4" onClick={onExit}>Salir</button>
        <strong className="font-display text-3xl tabular-nums" aria-label="Acordes acertados">{score}</strong>
        <span className="min-w-16 text-right tabular-nums text-mute">{timed ? `${Math.max(0, left)} s` : "Libre"}</span>
      </div>

      {over ? (
        <div className="space-y-3 py-6">
          <p className="title">Tiempo</p>
          <p className="text-3xl"><Stars count={stars(score)} /></p>
          <p className="text-mute">Tocaste bien {score} {score === 1 ? "acorde" : "acordes"} en {ROUND} segundos.</p>
          <button className="btn btn-on !px-8" onClick={onExit}>Continuar</button>
        </div>
      ) : (
        <>
          <div className={`rounded-3xl border p-3 transition ${good ? "border-mint bg-mint/10" : "border-line bg-night/60"}`}>
            <p data-chord={chord} className={`font-display text-5xl ${good ? "text-mint" : "text-ink"}`}>
              {formatChord(chord, notation)} {good && <span aria-label="correcto">✓</span>}
            </p>
            <ChordBox chord={chord} notation={notation} />
            <p className={`min-h-6 font-semibold ${good ? "text-mint" : "text-gold"}`} role="status">{error || hint}</p>
          </div>
          <div className="flex justify-center gap-2">
            <button className="btn !px-5" onClick={hear}>Oír</button>
            <button className="btn !px-5" onClick={() => show(nextChord(level.chords, chord))}>Saltar</button>
          </div>
        </>
      )}
    </div>
  );
}

export default function Practice({ notation, keyName }) {
  const [best, setBest] = usePersisted("cq.practice", {});
  const [round, setRound] = useState(null); // { level, timed }
  const own = { id: `key-${keyName}`, name: `Acordes de ${formatChord(keyName, notation)}`, level: "El tono del círculo", chords: DIATONIC[keyName].slice(0, 6) };

  if (round) {
    const record = (score) => setBest((all) => ({ ...all, [round.level.id]: Math.max(score, all[round.level.id] ?? 0) }));
    return <Round {...round} notation={notation} onExit={() => setRound(null)} onFinish={record} />;
  }

  return (
    <div className="card space-y-3">
      <h2 className="title">Toca los acordes que ves</h2>
      <p className="text-sm text-mute">La app escucha tu guitarra y marca ✓ cuando el acorde suena bien. Afina antes de empezar.</p>
      <ul className="divide-y divide-line">
        {[...LEVELS.slice(0, 1), own, ...LEVELS.slice(1)].map((level) => (
          <li key={level.id} className="space-y-2 py-3">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <p className="text-sm text-mute">{level.name} · {level.level}</p>
              <p className="text-sm"><Stars count={stars(best[level.id] ?? 0)} /> <span className="text-mute tabular-nums">récord {best[level.id] ?? 0}</span></p>
            </div>
            <p className="text-lg font-semibold">{level.chords.map((c) => formatChord(c, notation)).join(", ")}</p>
            <div className="flex gap-2">
              <button className="btn btn-on !px-5" onClick={() => setRound({ level, timed: true })}>Contra reloj</button>
              <button className="btn !px-5" onClick={() => setRound({ level, timed: false })}>Sin tiempo</button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
