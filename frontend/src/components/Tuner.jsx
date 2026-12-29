import { useEffect, useRef, useState } from "react";
import usePersisted from "./usePersisted.js";
import useWakeLock from "./useWakeLock.js";
import { audioContext } from "../music/audio.js";
import { detectPitch } from "../music/pitch.js";
import { formatChord } from "../music/theory.js";
import { IN_TUNE, TUNINGS, median, noteHz, parseNote, readString } from "../music/tuner.js";

const EVERY = 60; // milisegundos entre lecturas
const RECENT = 7; // lecturas que se promedian
const TONE = 2.5; // segundos que suena la nota de referencia

// Nota de referencia sintetizada: la frecuencia es exacta, y los armónicos
// hacen que las cuerdas graves se oigan en el altavoz de un celular
function playTone(hz) {
  const ctx = audioContext();
  const sine = [0, 1, 0.6, 0.4, 0.2, 0.1];
  const oscillator = new OscillatorNode(ctx, { frequency: hz, periodicWave: new PeriodicWave(ctx, { real: sine.map(() => 0), imag: sine }) });
  const gain = new GainNode(ctx, { gain: 0 });
  const now = ctx.currentTime;
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(0.5, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.001, now + TONE);
  oscillator.connect(gain).connect(ctx.destination);
  oscillator.start(now);
  oscillator.stop(now + TONE);
  return oscillator;
}

// Escucha el micrófono y entrega la frecuencia de cada lectura
async function listen(onPitch) {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error("Este navegador no permite usar el micrófono aquí (se necesita https).");
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  const ctx = audioContext();
  const source = ctx.createMediaStreamSource(stream);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 4096;
  source.connect(analyser);
  const buffer = new Float32Array(analyser.fftSize);
  const timer = setInterval(() => {
    analyser.getFloatTimeDomainData(buffer);
    onPitch(detectPitch(buffer, ctx.sampleRate, 0.003));
  }, EVERY);
  return () => {
    clearInterval(timer);
    source.disconnect();
    stream.getTracks().forEach((track) => track.stop());
  };
}

function Needle({ cents, active }) {
  const angle = Math.max(-50, Math.min(50, cents)) * 1.2;
  const color = !active ? "var(--color-mute)" : Math.abs(cents) <= IN_TUNE ? "var(--color-mint)" : "var(--color-gold)";
  return (
    <svg viewBox="0 0 240 140" className="mx-auto w-full max-w-sm" aria-hidden="true">
      {[-50, -40, -30, -20, -10, 0, 10, 20, 30, 40, 50].map((mark) => (
        <line key={mark} x1="120" y1="18" x2="120" y2={mark === 0 ? 36 : 28} transform={`rotate(${mark * 1.2} 120 128)`} stroke={mark === 0 ? "var(--color-mint)" : "var(--color-mute)"} strokeWidth={mark === 0 ? 4 : 2} strokeLinecap="round" />
      ))}
      <text x="18" y="96" fill="var(--color-mute)" fontSize="18">♭</text>
      <text x="212" y="96" fill="var(--color-mute)" fontSize="18">♯</text>
      <line x1="120" y1="128" x2="120" y2="30" stroke={color} strokeWidth="4" strokeLinecap="round" style={{ transform: `rotate(${angle}deg)`, transformOrigin: "120px 128px", transition: "transform 120ms linear" }} />
      <circle cx="120" cy="128" r="8" fill={color} />
    </svg>
  );
}

export default function Tuner({ notation }) {
  const [tuningId, setTuningId] = usePersisted("cq.tuning", "standard");
  const [a4, setA4] = usePersisted("cq.a4", 440);
  const [chosen, setChosen] = useState(null); // null: reconoce la cuerda sola
  const [on, setOn] = useState(false);
  const [reading, setReading] = useState(null); // { hz, active }
  const [done, setDone] = useState([]); // cuerdas ya afinadas
  const [error, setError] = useState("");
  const tuning = TUNINGS.find((t) => t.id === tuningId) ?? TUNINGS[0];
  const stop = useRef(null);
  const recent = useRef([]);
  const silence = useRef(0);
  const steady = useRef(0);
  const muted = useRef(0); // mientras suena la referencia no se escucha
  const tone = useRef(null);
  const alive = useRef(true);
  const current = useRef({});
  useWakeLock();

  useEffect(() => {
    current.current = { strings: tuning.strings, a4, chosen };
  });

  const onPitch = (hz) => {
    if (performance.now() < muted.current) return;
    if (!hz) {
      // Tras un momento sin sonido la lectura queda atenuada
      if (++silence.current === 8) {
        recent.current = [];
        steady.current = 0;
        setReading((last) => last && { ...last, active: false });
      }
      return;
    }
    silence.current = 0;
    const list = recent.current;
    // Un salto grande es otra cuerda: no se mezcla con lo anterior
    if (list.length && Math.abs(Math.log2(hz / median(list))) > 1 / 8) list.length = 0;
    list.push(hz);
    if (list.length > RECENT) list.shift();
    if (list.length < 3) return;
    const value = median(list);
    setReading({ hz: value, active: true });
    const { strings, a4: reference, chosen: fixed } = current.current;
    const { index, cents } = readString(value, strings, reference, fixed);
    steady.current = Math.abs(cents) <= IN_TUNE ? steady.current + 1 : 0;
    if (steady.current === 10) setDone((all) => (all.includes(index) ? all : [...all, index]));
  };

  const halt = () => {
    stop.current?.();
    stop.current = null;
    recent.current = [];
    setOn(false);
    setReading(null);
  };

  const start = async () => {
    setError("");
    setOn(true);
    try {
      const release = await listen(onPitch);
      // El permiso puede llegar cuando ya se salió de la pantalla
      if (!alive.current) return release();
      stop.current = release;
    } catch (e) {
      setOn(false);
      setError(e.name === "NotAllowedError" ? "Hay que permitir el micrófono." : e.name === "NotFoundError" ? "No se encontró un micrófono." : e.message);
    }
  };

  useEffect(() => {
    alive.current = true;
    // Con la app en segundo plano se suelta el micrófono
    const onHidden = () => document.visibilityState === "hidden" && stop.current && halt();
    document.addEventListener("visibilitychange", onHidden);
    return () => {
      alive.current = false;
      document.removeEventListener("visibilitychange", onHidden);
      stop.current?.();
      stop.current = null;
      tone.current?.stop();
    };
  }, []);

  const reference = (i) => {
    setChosen(i);
    steady.current = 0;
    recent.current = [];
    tone.current?.stop();
    muted.current = performance.now() + TONE * 1000;
    setReading(null);
    tone.current = playTone(noteHz(parseNote(tuning.strings[i]).midi, a4));
  };
  const changeTuning = (id) => {
    setTuningId(id);
    setChosen(null);
    setDone([]);
    setReading(null);
  };

  const found = reading && readString(reading.hz, tuning.strings, a4, chosen);
  const index = found?.index ?? chosen;
  const target = index === null || index === undefined ? null : parseNote(tuning.strings[index]);
  const cents = found ? Math.round(found.cents) : 0;
  const inTune = reading?.active && Math.abs(found.cents) <= IN_TUNE;
  const label = (note) => formatChord(note.name, notation);
  const advice = !reading
    ? on ? "Toca una cuerda" : "Activa el micrófono y toca una cuerda"
    : inTune ? "¡Afinada!" : cents < 0 ? "Está baja: aprieta la cuerda" : "Está alta: afloja la cuerda";

  return (
    <div className="card space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="title">Afinador</h2>
        <select className="field !w-auto max-w-full" aria-label="Afinación" value={tuning.id} onChange={(e) => changeTuning(e.target.value)}>
          {TUNINGS.map((t) => (
            <option key={t.id} value={t.id}>{t.name}</option>
          ))}
        </select>
      </div>

      <div className={`rounded-3xl border p-3 text-center transition ${inTune ? "border-mint bg-mint/10" : "border-line bg-night/60"}`}>
        <Needle cents={cents} active={Boolean(reading?.active)} />
        <div className={`font-display text-6xl leading-tight ${inTune ? "text-mint" : reading?.active ? "text-ink" : "text-mute"}`}>
          {target ? label(target) : "–"}
          {target && <sub className="text-xl">{target.octave}</sub>}
        </div>
        <p className="text-sm text-mute tabular-nums">
          {reading ? `${reading.hz.toFixed(1)} Hz · ${cents > 0 ? "+" : ""}${cents} cents` : target ? `${noteHz(target.midi, a4).toFixed(1)} Hz` : " "}
        </p>
        <p className={`mt-1 min-h-6 font-semibold ${inTune ? "text-mint" : "text-gold"}`} role="status">{advice}</p>
      </div>

      <button className={`btn w-full ${on ? "" : "btn-on"}`} onClick={on ? halt : start}>
        {on ? "Detener micrófono" : "Activar micrófono"}
      </button>
      {error && <p className="text-sm text-red-400" role="alert">{error}</p>}

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm text-mute">Toca una cuerda para escuchar su nota</p>
          <button className={`btn !px-3 ${chosen === null ? "btn-on" : ""}`} aria-pressed={chosen === null} onClick={() => setChosen(null)}>Auto</button>
        </div>
        <div className={`grid gap-1.5 ${tuning.strings.length === 4 ? "grid-cols-4" : "grid-cols-6"}`}>
          {tuning.strings.map((string, i) => {
            const note = parseNote(string);
            return (
              <button key={string} className={`btn min-w-0 flex-col !gap-0 !rounded-2xl !px-1 py-2 ${index === i ? "!border-gold" : ""} ${done.includes(i) ? "!bg-mint/20" : ""}`} aria-pressed={chosen === i} aria-label={`Cuerda ${label(note)}${note.octave}${done.includes(i) ? ", afinada" : ""}`} onClick={() => reference(i)}>
                <span className="text-base font-bold">{label(note)}</span>
                <span className={`text-xs ${done.includes(i) ? "text-mint" : "text-mute"}`}>{done.includes(i) ? "✓" : note.octave}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-line pt-3 text-sm">
        <span className="text-mute">Referencia La = <strong className="text-ink tabular-nums">{a4} Hz</strong></span>
        <div className="flex gap-2">
          <button className="btn !px-4" aria-label="Bajar la referencia" disabled={a4 <= 430} onClick={() => setA4(a4 - 1)}>−</button>
          <button className="btn !px-4" aria-label="Subir la referencia" disabled={a4 >= 450} onClick={() => setA4(a4 + 1)}>+</button>
          {a4 !== 440 && <button className="btn !px-3" onClick={() => setA4(440)}>440</button>}
        </div>
      </div>
    </div>
  );
}
