import { useState } from "react";
import Fretboard from "./Fretboard.jsx";
import SongSheet from "./SongSheet.jsx";
import VoiceKey from "./VoiceKey.jsx";
import { renderSong } from "../music/song.js";
import { MAJORS, MINORS, formatChord, guessKey, isExactShape } from "../music/theory.js";

export default function Transposer({ song, onChange, index, onSave, canSave = true, onStage, onPrint, onKey, voice, onVoice, notation }) {
  const { title, text, originalKey, bpm = 90 } = song;
  const [selected, setSelected] = useState(null);
  const { from, to, result, chords, options, chosen } = renderSong(song, index, notation);
  const current = chords.includes(selected) ? selected : chords[0];
  const set = (changes) => onChange({ ...song, ...changes });
  const guess = guessKey(text);

  return (
    <div className="grid items-start gap-4 xl:grid-cols-2">
      <div className="space-y-4">
        <div className="card space-y-3">
          <h2 className="title">Tu canción</h2>
          <input className="field" placeholder="Nombre de la canción" maxLength={120} value={title} onChange={(e) => set({ title: e.target.value })} />
          <textarea
            className="field h-72 whitespace-pre font-mono text-sm"
            maxLength={20000}
            placeholder={"Pega aquí la letra con acordes, por ejemplo:\n\nC        G        Am\nLetra de la canción\n\no así: [C]Letra de la [G]canción"}
            value={text}
            onChange={(e) => set({ text: e.target.value })}
          />
          <div className="flex flex-wrap items-center gap-4 text-sm">
            <label>
              Tono original{" "}
              <select className="field !w-auto" value={originalKey} onChange={(e) => set({ originalKey: e.target.value, capo: 0, low: null, high: null })}>
                <option value="">Automático{guess ? ` (${formatChord(guess, notation)})` : ""}</option>
                {[...MAJORS, ...MINORS].map((k) => (
                  <option key={k} value={k}>{formatChord(k, notation)}</option>
                ))}
              </select>
            </label>
            <label>
              Tempo{" "}
              <input type="number" min="40" max="220" className="field !w-24" value={bpm} onChange={(e) => set({ bpm: Number(e.target.value) })} onBlur={() => set({ bpm: Math.min(220, Math.max(40, bpm || 90)) })} />
            </label>
          </div>
          <p className="text-sm text-mute">El tono nuevo se elige girando el círculo.</p>
        </div>
        {from && <VoiceKey voice={voice} onVoice={onVoice} song={song} onSong={set} from={from} notation={notation} onApply={onKey} />}
      </div>

      {!to && <div className="card text-center text-mute">Pega una canción y aquí verás el resultado en el tono del círculo.</div>}
      {to && (
        <div className="card space-y-3">
          <div className="title text-gold">
            {formatChord(from, notation)} → {formatChord(to, notation)}
          </div>
          {options.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span>Cejilla:</span>
              <button className={`btn ${!chosen ? "btn-on" : ""}`} onClick={() => set({ capo: 0 })}>Sin cejilla</button>
              {options.filter((o) => o.fret > 0).map((o) => (
                <button key={o.fret} className={`btn ${chosen?.fret === o.fret ? "btn-on" : ""}`} onClick={() => set({ capo: o.fret })}>
                  Traste {o.fret}, como en {formatChord(o.shape, notation)}
                </button>
              ))}
            </div>
          )}
          {current && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span>Ver en el mástil:</span>
                {chords.map((c) => (
                  <button key={c} className={`btn ${c === current ? "btn-on" : ""}`} onClick={() => setSelected(c)}>
                    {formatChord(c, notation)}
                  </button>
                ))}
              </div>
              <Fretboard chord={current} notation={notation} />
              {chosen && <p className="text-xs text-mute">Con cejilla en el traste {chosen.fret}, cuenta los trastes desde la cejilla.</p>}
              {!isExactShape(current) && <p className="text-xs text-gold">El dibujo es una versión simplificada de este acorde.</p>}
            </div>
          )}
          <SongSheet text={result} className="max-h-[32rem] overflow-auto rounded-2xl border border-line bg-night p-4 text-sm" />
          <div className="flex flex-wrap gap-2">
            {canSave && <button className="btn btn-on" onClick={onSave} disabled={!title.trim()}>Guardar en repertorio</button>}
            <button className="btn" onClick={onStage}>Modo escenario</button>
            <button className="btn web-only" onClick={onPrint}>PDF</button>
            <button className="btn" onClick={() => navigator.clipboard?.writeText(result)}>Copiar</button>
          </div>
          {!canSave && <p className="text-xs text-mute">Solo el director guarda canciones en la banda.</p>}
          {canSave && !title.trim() && <p className="text-xs text-mute">Ponle un nombre para poder guardarla.</p>}
        </div>
      )}
    </div>
  );
}
