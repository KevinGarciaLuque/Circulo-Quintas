import { useEffect, useRef, useState } from "react";
import { DEGREES, DIATONIC, GENRE_PROGRESSIONS, MAJORS, PROGRESSIONS, formatChord } from "../music/theory.js";
import { playChord, playSequence, preload, renderWav, stopAudio } from "../music/audio.js";
import { RHYTHMS, barSeconds, findRhythm } from "../music/drums.js";
import { buildMidi } from "../music/midi.js";
import { download } from "../music/files.js";
import ChordDiagrams from "./ChordDiagrams.jsx";
import { Play, Stop } from "./Icons.jsx";

const TONES = ["gold", "mint", "mint", "gold", "gold", "mint", "mute"];
const STYLES = {
  gold: "text-gold",
  mint: "text-mint",
  mute: "text-mute",
};

// Se monta de nuevo al cambiar de tonalidad (ver key en App)
export default function KeyPanel({ index, notation, instrument, onInstrument }) {
  const chords = DIATONIC[MAJORS[index]];
  const [selected, setSelected] = useState(0);
  const [playing, setPlaying] = useState(null); // { progression, step }
  const [bpm, setBpm] = useState(90);
  const [auto, setAuto] = useState(true); // tempo según la progresión o el género
  const [rhythm, setRhythm] = useState(""); // "" = sin batería
  const progressions = GENRE_PROGRESSIONS[rhythm] ?? PROGRESSIONS;
  const timers = useRef([]);
  const busy = useRef(false); // este panel inició una progresión
  const [error, setError] = useState("");
  const fail = (e) => setError(e.message);

  const clear = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };
  const stop = () => {
    clear();
    stopAudio();
    setPlaying(null);
  };
  // Solo detiene el audio propio, para no cortar el acorde que suena al girar la rueda
  useEffect(() => () => {
    clear();
    if (busy.current) stopAudio();
  }, []);

  // Tempo, acordes y duración de una progresión; lo usan la reproducción y la exportación
  const settings = (p) => {
    const tempo = auto ? p.tempo : bpm;
    const drums = rhythm ? findRhythm(rhythm) : null;
    return {
      tempo,
      drums,
      chords: p.degrees.map((d) => chords[d]),
      // Con batería cada acorde dura un compás
      seconds: drums ? barSeconds(drums, tempo) : (60 / tempo) * 2,
    };
  };

  const exportProgression = async (p, format) => {
    setError("");
    const s = settings(p);
    const name = `${p.name}-${formatChord(MAJORS[index], notation)}-${s.tempo}bpm`.replace(/\s+/g, "-").replace("#", "s");
    try {
      if (format === "mid") {
        download(buildMidi({ chords: s.chords, bpm: s.tempo, instrument, rhythm: s.drums }), `${name}.mid`, "audio/midi");
      } else {
        download(await renderWav({ chords: s.chords, secondsPerChord: s.seconds, instrument, rhythm: s.drums, bpm: s.tempo }), `${name}.wav`, "audio/wav");
      }
    } catch (e) {
      fail(e);
    }
  };

  const playProgression = async (p) => {
    stop();
    setError("");
    busy.current = true;
    const { tempo, seconds, chords: sequence } = settings(p);
    setBpm(tempo);
    const started = await playSequence(sequence, seconds, instrument, rhythm ? { id: rhythm, bpm: tempo } : null).catch(fail);
    if (!started) return;
    p.degrees.forEach((degree, step) => {
      timers.current.push(
        setTimeout(() => {
          setSelected(degree);
          setPlaying({ progression: p.name, step });
        }, step * seconds * 1000)
      );
    });
    timers.current.push(setTimeout(() => setPlaying(null), p.degrees.length * seconds * 1000));
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
        {DEGREES.map((degree, i) => (
          <button
            key={degree}
            onClick={() => { stop(); setSelected(i); setError(""); playChord(chords[i], instrument).catch(fail); }}
            aria-pressed={selected === i}
            className={`rounded-2xl border p-3 transition hover:-translate-y-0.5 active:scale-95 ${selected === i ? "border-gold bg-gold/15" : "border-line bg-panel"}`}
          >
            <span className={`block text-xs font-semibold ${STYLES[TONES[i]]}`}>{degree}</span>
            <span className="block font-display text-xl">{formatChord(chords[i], notation)}</span>
          </button>
        ))}
      </div>

      <div className="grid items-start gap-4 2xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <ChordDiagrams chord={chords[selected]} notation={notation} />

        <div className="card">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h2 className="title">
              Progresiones{GENRE_PROGRESSIONS[rhythm] && <span className="text-gold"> · {findRhythm(rhythm).name}</span>}
            </h2>
            <div className="segment" role="group" aria-label="Sonido">
              {[["piano", "Piano"], ["guitar", "Guitarra"]].map(([id, label]) => (
                <button key={id} aria-pressed={instrument === id} onClick={() => { stop(); onInstrument(id); preload(id).catch(fail); }}>
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="mb-3 flex items-center justify-between gap-3 text-sm text-mute">
            <span>Tempo</span>
            <div className="segment" role="group" aria-label="Modo de tempo">
              <button aria-pressed={auto} onClick={() => { stop(); setAuto(true); const tempo = findRhythm(rhythm)?.tempo; if (tempo) setBpm(tempo); }}>Automático</button>
              <button aria-pressed={!auto} onClick={() => { stop(); setAuto(false); }}>Manual</button>
            </div>
          </div>
          <div className="mb-3 flex items-center gap-3 text-sm text-mute">
            <span className="w-16 shrink-0 tabular-nums">{bpm} BPM</span>
            <input className="min-w-0 flex-1 accent-gold" type="range" min="50" max="180" value={bpm} aria-label="Velocidad" onChange={(e) => { stop(); setAuto(false); setBpm(Number(e.target.value)); }} />
            <button className="btn" onClick={stop} disabled={!playing}><Stop /> Detener</button>
          </div>
          <label className="mb-3 flex items-center gap-3 text-sm text-mute">
            <span className="w-16 shrink-0">Batería</span>
            <select className="field !py-2" value={rhythm} onChange={(e) => { stop(); setRhythm(e.target.value); const tempo = findRhythm(e.target.value)?.tempo; if (auto && tempo) setBpm(tempo); }}>
              <option value="">Sin batería</option>
              {RHYTHMS.map((r) => (
                <option key={r.id} value={r.id}>{r.name}</option>
              ))}
            </select>
          </label>
          {error && <p className="mb-2 text-sm text-red-400">{error}</p>}
          <p className="mb-2 text-xs text-mute">MIDI y WAV exportan la progresión con el ritmo y tempo elegidos.</p>
          <ul className="grid gap-2 md:grid-cols-2 2xl:grid-cols-1">
            {progressions.map((p) => (
              <li key={p.name} className="flex items-center gap-2 rounded-2xl border border-line bg-raised/60 p-3 transition hover:border-gold/60">
                <button className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => playProgression(p)}>
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-gold/15 text-gold"><Play /></span>
                  <span className="min-w-0">
                    <span className="block text-xs text-mute">{p.name} · {p.degrees.map((d) => DEGREES[d]).join(" ")}</span>
                    <span className="flex flex-wrap gap-x-2 font-semibold">
                      {p.degrees.map((d, step) => (
                        <span key={step} className={playing?.progression === p.name && playing.step === step ? "text-gold underline underline-offset-4" : ""}>
                          {formatChord(chords[d], notation)}
                        </span>
                      ))}
                    </span>
                  </span>
                </button>
                <span className="flex shrink-0 flex-col gap-1">
                  {[["mid", "MIDI"], ["wav", "WAV"]].map(([format, label]) => (
                    <button key={format} className="btn !min-h-7 !px-2.5 !text-xs" onClick={() => exportProgression(p, format)} aria-label={`Exportar ${p.name} en ${label}`}>
                      {label}
                    </button>
                  ))}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
