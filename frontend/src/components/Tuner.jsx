import { useEffect, useRef, useState } from "react";
import usePersisted from "./usePersisted.js";
import useWakeLock from "./useWakeLock.js";
import { audioContext } from "../music/audio.js";
import { formatChord } from "../music/theory.js";
import { IN_TUNE, TUNINGS, createTracker, detectString, noteHz, parseNote, readString } from "../music/tuner.js";

const EVERY = 60; // milisegundos entre lecturas
const LOOSE = 5; // ya afinada, no se da por desafinada hasta pasar estos cents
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

// Dos campanadas cortas para avisar que la cuerda quedó afinada. Son más agudas
// que cualquier cuerda, así que no se confunden con una
function playChime() {
  const ctx = audioContext();
  [1318.5, 1975.5].forEach((hz, i) => {
    const at = ctx.currentTime + i * 0.11;
    const oscillator = new OscillatorNode(ctx, { frequency: hz });
    const gain = new GainNode(ctx, { gain: 0 });
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(0.35, at + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, at + 0.4);
    oscillator.connect(gain).connect(ctx.destination);
    oscillator.start(at);
    oscillator.stop(at + 0.4);
  });
}

// Escucha el micrófono y entrega la frecuencia de cada lectura
async function listen(onPitch, target) {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error("Este navegador no permite usar el micrófono aquí (se necesita https).");
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  const ctx = audioContext();
  const source = ctx.createMediaStreamSource(stream);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 8192;
  source.connect(analyser);
  const buffer = new Float32Array(analyser.fftSize);
  const timer = setInterval(() => {
    analyser.getFloatTimeDomainData(buffer);
    onPitch(detectString(buffer, ctx.sampleRate, { target: target() }));
  }, EVERY);
  return () => {
    clearInterval(timer);
    source.disconnect();
    stream.getTracks().forEach((track) => track.stop());
  };
}

// Grados de la aguja: cerca del centro se mueve más, para ver las diferencias pequeñas
const angle = (cents) => Math.sign(cents) * (Math.min(50, Math.abs(cents)) / 50) ** 0.65 * 60;

function Needle({ cents, active, inTune }) {
  const color = !active ? "var(--color-mute)" : inTune ? "var(--color-mint)" : "var(--color-gold)";
  return (
    <svg viewBox="0 0 240 140" className="mx-auto w-full max-w-sm" aria-hidden="true">
      {[-50, -30, -20, -10, -5, 0, 5, 10, 20, 30, 50].map((mark) => (
        <line key={mark} x1="120" y1="18" x2="120" y2={mark === 0 ? 36 : 28} transform={`rotate(${angle(mark)} 120 128)`} stroke={mark === 0 ? "var(--color-mint)" : "var(--color-mute)"} strokeWidth={mark === 0 ? 4 : 2} strokeLinecap="round" />
      ))}
      <text x="18" y="96" fill="var(--color-mute)" fontSize="18">♭</text>
      <text x="212" y="96" fill="var(--color-mute)" fontSize="18">♯</text>
      <line x1="120" y1="128" x2="120" y2="30" stroke={color} strokeWidth="4" strokeLinecap="round" style={{ transform: `rotate(${angle(cents)}deg)`, transformOrigin: "120px 128px", transition: "transform 120ms linear" }} />
      <circle cx="120" cy="128" r="8" fill={color} />
    </svg>
  );
}

// Bandas que corren hacia la derecha si la cuerda está alta y hacia la
// izquierda si está baja; cuanto más cerca, más lentas, hasta quedar quietas
function Strobe({ cents, active, inTune }) {
  const bands = useRef(null);
  const state = useRef({});
  useEffect(() => {
    state.current = { cents, active };
  });
  useEffect(() => {
    let frame;
    let last = performance.now();
    let position = 0;
    const move = (now) => {
      const { cents: off, active: on } = state.current;
      // Píxeles por segundo, con tope para que las bandas no parezcan ir al revés
      const speed = on && Math.abs(off) >= 0.3 ? Math.max(-240, Math.min(240, off * 12)) : 0;
      position = (position + (speed * Math.min(now - last, 50)) / 1000) % 40;
      last = now;
      bands.current.style.backgroundPositionX = `${position}px`;
      frame = requestAnimationFrame(move);
    };
    frame = requestAnimationFrame(move);
    return () => cancelAnimationFrame(frame);
  }, []);
  const color = !active ? "var(--color-mute)" : inTune ? "var(--color-mint)" : "var(--color-gold)";
  return (
    <div className="space-y-1">
      <div ref={bands} data-strobe aria-hidden="true" className={`h-12 rounded-xl border border-line ${active ? "" : "opacity-40"}`} style={{ backgroundImage: `linear-gradient(90deg, ${color} 50%, transparent 50%)`, backgroundSize: "40px 100%" }} />
      <p className="text-center text-sm text-mute tabular-nums">{active ? `${cents > 0 ? "+" : ""}${cents.toFixed(1)} cents` : "Las bandas se detienen al afinar"}</p>
    </div>
  );
}

export default function Tuner({ notation }) {
  const [tuningId, setTuningId] = usePersisted("cq.tuning", "standard");
  const [a4, setA4] = usePersisted("cq.a4", 440);
  const [chime, setChime] = usePersisted("cq.chime", true);
  const [strobe, setStrobe] = usePersisted("cq.strobe", false);
  const [chosen, setChosen] = useState(null); // null: reconoce la cuerda sola
  const [on, setOn] = useState(false);
  const [reading, setReading] = useState(null); // { hz, active, inTune }
  const [done, setDone] = useState([]); // cuerdas ya afinadas
  const [error, setError] = useState("");
  const tuning = TUNINGS.find((t) => t.id === tuningId) ?? TUNINGS[0];
  const stop = useRef(null);
  const tracker = useRef(createTracker());
  const silence = useRef(0);
  const steady = useRef(0);
  const muted = useRef(0); // mientras suena la referencia no se escucha
  const tone = useRef(null);
  const alive = useRef(true);
  const current = useRef({});
  const tuned = useRef(null); // cuerda que se está dando por afinada
  useWakeLock();

  useEffect(() => {
    current.current = { strings: tuning.strings, a4, chosen, chime };
  });

  const onPitch = (hz) => {
    if (performance.now() < muted.current) return;
    if (!hz) {
      // Tras un momento sin sonido la lectura queda atenuada
      if (++silence.current === 8) {
        tracker.current.reset();
        steady.current = 0;
        tuned.current = null;
        setReading((last) => last && { ...last, active: false });
      }
      return;
    }
    silence.current = 0;
    const value = tracker.current.push(hz);
    if (!value) return;
    const { strings, a4: reference, chosen: fixed, chime: sound } = current.current;
    const { index, cents } = readString(value, strings, reference, fixed);
    const inTune = Math.abs(cents) <= (tuned.current === index ? LOOSE : IN_TUNE);
    tuned.current = inTune ? index : null;
    setReading({ hz: value, active: true, inTune });
    steady.current = inTune ? steady.current + 1 : 0;
    if (steady.current !== 8) return;
    setDone((all) => (all.includes(index) ? all : [...all, index]));
    if (!sound) return;
    muted.current = performance.now() + 600; // que el micrófono no oiga las campanadas
    playChime();
  };

  const halt = () => {
    stop.current?.();
    stop.current = null;
    tracker.current.reset();
    setOn(false);
    setReading(null);
  };

  const start = async () => {
    setError("");
    setOn(true);
    try {
      const release = await listen(onPitch, () => {
        const { strings, a4: reference, chosen: fixed } = current.current;
        return fixed === null ? null : noteHz(parseNote(strings[fixed]).midi, reference);
      });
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
    tuned.current = null;
    tracker.current.reset();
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
  const inTune = reading?.active && reading.inTune;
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
        <Needle cents={found?.cents ?? 0} active={Boolean(reading?.active)} inTune={inTune} />
        <div className={`font-display text-6xl leading-tight ${inTune ? "text-mint" : reading?.active ? "text-ink" : "text-mute"}`}>
          {target ? label(target) : "–"}
          {target && <sub className="text-xl">{target.octave}</sub>}
        </div>
        {strobe && <Strobe cents={found?.cents ?? 0} active={Boolean(reading?.active)} inTune={inTune} />}
        <p className="text-sm text-mute tabular-nums">
          {reading ? `${reading.hz.toFixed(1)} Hz${strobe ? "" : ` · ${cents > 0 ? "+" : ""}${cents} cents`}` : target ? `${noteHz(target.midi, a4).toFixed(1)} Hz` : " "}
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
        {chosen !== null && target && (
          <p className="text-xs text-gold">Escuchando solo la cuerda {label(target)}{target.octave}. Toca Auto para reconocer cualquiera.</p>
        )}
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

      <label className="flex cursor-pointer items-center gap-2 border-t border-line pt-3 text-sm text-mute">
        <input type="checkbox" className="h-4 w-4 accent-gold" checked={strobe} onChange={(e) => setStrobe(e.target.checked)} />
        Modo estroboscópico (más fino)
      </label>

      <label className="flex cursor-pointer items-center gap-2 text-sm text-mute">
        <input type="checkbox" className="h-4 w-4 accent-gold" checked={chime} onChange={(e) => setChime(e.target.checked)} />
        Sonar cuando la cuerda quede afinada
      </label>

      <div className="flex items-center justify-between gap-2 text-sm">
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
