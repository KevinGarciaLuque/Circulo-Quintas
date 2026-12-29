import { useEffect, useRef, useState } from "react";
import { audioContext } from "../music/audio.js";
import { detectPitch, midiFromHz, midiName, midiOctave, suggestKey } from "../music/pitch.js";
import { MAJORS, MINORS, formatChord } from "../music/theory.js";

const SECONDS = 4;

// Graba unos segundos y devuelve la nota que más se sostuvo
async function recordNote(signal) {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error("Este navegador no permite usar el micrófono aquí (se necesita https).");
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  const ctx = audioContext();
  const source = ctx.createMediaStreamSource(stream);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 4096;
  source.connect(analyser);
  const buffer = new Float32Array(analyser.fftSize);
  const counts = new Map();
  try {
    for (let i = 0; i < SECONDS * 10 && !signal.aborted; i++) {
      await new Promise((resolve) => setTimeout(resolve, 100));
      analyser.getFloatTimeDomainData(buffer);
      const hz = detectPitch(buffer, ctx.sampleRate);
      if (hz) counts.set(midiFromHz(hz), (counts.get(midiFromHz(hz)) ?? 0) + 1);
    }
  } finally {
    source.disconnect();
    stream.getTracks().forEach((track) => track.stop());
  }
  const best = [...counts].sort((a, b) => b[1] - a[1])[0];
  if (!best || best[1] < 5) throw new Error("No se escuchó una nota clara. Canta un «aaa» sostenido, cerca del micrófono.");
  return best[0];
}

export default function VoiceKey({ voice, onVoice, song, onSong, from, notation, onApply }) {
  const [recording, setRecording] = useState(null);
  const [error, setError] = useState("");
  const abort = useRef(new AbortController());
  useEffect(() => {
    const controller = new AbortController();
    abort.current = controller;
    return () => controller.abort();
  }, []);

  const record = async (id, save) => {
    setError("");
    setRecording(id);
    try {
      const midi = await recordNote(abort.current.signal);
      if (!abort.current.signal.aborted) save(midi);
    } catch (e) {
      setError(e.name === "NotAllowedError" ? "Hay que permitir el micrófono en el navegador." : e.message);
    } finally {
      setRecording(null);
    }
  };

  const note = (midi) => (midi ? `${formatChord(midiName(midi), notation)}${midiOctave(midi)}` : "Grabar");
  const Button = ({ id, label, value, save }) => (
    <button className="btn" disabled={recording !== null} onClick={() => record(id, save)}>
      {label}: <span className="font-bold text-gold">{recording === id ? "escuchando…" : note(value)}</span>
    </button>
  );

  const complete = voice.low && voice.high && song.low && song.high;
  const valid = complete && voice.low < voice.high && song.low < song.high;
  const suggestion = valid ? suggestKey(voice, song, from) : null;
  const key = suggestion && (from.endsWith("m") ? MINORS : MAJORS)[suggestion.index];

  return (
    <details className="card">
      <summary className="title cursor-pointer">Tono según la voz</summary>
      <div className="mt-3 space-y-3 text-sm">
        <p className="text-mute">1. Quien canta graba su nota cómoda más grave y más aguda.</p>
        <div className="flex flex-wrap gap-2">
          {Button({ id: "vl", label: "Voz grave", value: voice.low, save: (m) => onVoice({ ...voice, low: m }) })}
          {Button({ id: "vh", label: "Voz aguda", value: voice.high, save: (m) => onVoice({ ...voice, high: m }) })}
        </div>
        <p className="text-mute">2. Canta o tararea la nota más grave y la más aguda de esta canción, en su tono original.</p>
        <div className="flex flex-wrap gap-2">
          {Button({ id: "sl", label: "Canción grave", value: song.low, save: (m) => onSong({ low: m }) })}
          {Button({ id: "sh", label: "Canción aguda", value: song.high, save: (m) => onSong({ high: m }) })}
        </div>
        {error && <p className="text-red-400">{error}</p>}
        {complete && !valid && <p className="text-red-400">La nota grave debe ser más baja que la aguda. Graba de nuevo.</p>}
        {suggestion && (
          <div className="space-y-2">
            <p>
              Tono sugerido: <strong className="text-gold">{formatChord(key, notation)}</strong>
              {suggestion.outside > 0 && ` (la canción tiene más rango que la voz: quedan ${suggestion.outside} semitonos fuera)`}
            </p>
            <button className="btn btn-on" onClick={() => onApply(suggestion.index)}>Usar este tono</button>
          </div>
        )}
      </div>
    </details>
  );
}
