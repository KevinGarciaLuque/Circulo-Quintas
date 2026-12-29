import { useRef, useState } from "react";
import { renderSong, setlistText } from "../music/song.js";
import { cleanSongs, pack } from "../music/library.js";
import { formatChord } from "../music/theory.js";
import { download } from "../music/files.js";
import { isNative } from "../music/native.js";
import { FREE, showDate } from "../music/plan.js";

// Un enlace a localhost no le abre a nadie más
const isPublic = !["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname);

export default function Songbook({ songs, setlist, onSetlist, onOpen, onDelete, onImport, onStage, onPrint, notation, session, onStartSession, onEndSession, library, canLead, needsPlan }) {
  const { band, bands, canEdit, localSongs } = library;
  const [message, setMessage] = useState("");
  const file = useRef(null);
  const list = setlist.flatMap((id) => songs.find((s) => s.id === id) ?? []);
  const keyOf = (song) => {
    const { to } = renderSong(song, song.index, notation);
    return to ? formatChord(to, notation) : "sin tono";
  };

  const move = (i, step) => {
    const ids = list.map((s) => s.id);
    [ids[i], ids[i + step]] = [ids[i + step], ids[i]];
    onSetlist(ids);
  };

  const link = async () => `${window.location.origin}${window.location.pathname}#lista=${await pack(list)}`;

  const share = async () => {
    // En la app el enlace externo abre WhatsApp directamente
    if (isNative) {
      window.location.href = `https://wa.me/?text=${encodeURIComponent(setlistText(list, notation, isPublic ? await link() : ""))}`;
      return;
    }
    // La ventana se abre antes de esperar, para que el navegador no la bloquee
    const tab = window.open("", "_blank");
    const text = setlistText(list, notation, isPublic ? await link() : "");
    const url = `https://wa.me/?text=${encodeURIComponent(text)}`;
    if (tab) {
      tab.opener = null;
      tab.location.href = url;
    } else setMessage("El navegador bloqueó la ventana. Permite las ventanas emergentes.");
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(await link());
      setMessage(isPublic ? "Enlace copiado." : "Enlace copiado. Solo funcionará en este equipo hasta que publiques la app.");
    } catch {
      setMessage("No se pudo copiar el enlace.");
    }
  };

  const sessionLink = session && `${session.base}/#sala=${session.id}`;
  const attempt = (action) => async () => {
    setMessage("");
    try {
      await action();
    } catch (error) {
      setMessage(error.message);
    }
  };

  const backup = () => {
    download(JSON.stringify(songs, null, 2), `repertorio-${new Date().toISOString().slice(0, 10)}.json`, "application/json");
  };

  const restore = async (e) => {
    const [chosen] = e.target.files;
    e.target.value = "";
    if (!chosen) return;
    try {
      const incoming = cleanSongs(JSON.parse(await chosen.text()));
      await upload(incoming);
    } catch (error) {
      setMessage(error.message.startsWith("No se guardó") ? error.message : "Ese archivo no es una copia de repertorio válida.");
    }
  };

  const upload = async (incoming) => {
    await onImport(incoming);
    setMessage(`${incoming.length} canciones importadas.`);
  };
  // Canciones de este equipo que la banda todavía no tiene
  const missing = canEdit ? localSongs.filter((s) => !songs.some((other) => other.id === s.id)) : [];

  return (
    <div className="grid items-start gap-4 xl:grid-cols-2">
      {(band || library.error) && (
        <div className="card flex flex-wrap items-center justify-between gap-2 xl:col-span-2">
          <div className="min-w-0">
            <div className="text-xs text-mute">Repertorio en la nube</div>
            {bands.length > 1 ? (
              <select className="field !w-auto" aria-label="Banda" value={band.id} onChange={(e) => library.selectBand(Number(e.target.value))}>
                {bands.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
            ) : (
              <div className="title truncate">{band?.name}</div>
            )}
            {band && canEdit && (
              <div className="text-xs text-mute">
                {band.active ? `Plan activo hasta el ${showDate(band.paidUntil)}` : `Plan gratis · ${songs.length} de ${FREE.songs} canciones`}
              </div>
            )}
          </div>
          {!canEdit && <p className="text-sm text-mute">El director mantiene las canciones y la lista.</p>}
          {missing.length > 0 && (
            <button className="btn" onClick={attempt(() => upload(missing))}>Subir {missing.length} canciones de este equipo</button>
          )}
          {library.error && <p className="w-full text-sm text-red-400" role="alert">{library.error}</p>}
        </div>
      )}
      <div className="card space-y-3">
        <h2 className="title">Lista del día</h2>
        {!list.length && <p className="text-sm text-mute">Añade canciones desde tu repertorio en el orden en que se van a tocar.</p>}
        <ol className="space-y-2">
          {list.map((song, i) => (
            <li key={song.id} className="flex items-center gap-2 rounded-2xl border border-line bg-raised/60 p-2 pl-4">
              <span className="text-gold">{i + 1}</span>
              <button className="min-w-0 flex-1 truncate text-left" onClick={() => onStage(list, i)}>
                {song.title} <span className="text-sm text-mute">· {keyOf(song)}</span>
              </button>
              {canEdit && (<><button className="btn !px-3" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Subir ${song.title}`}>↑</button>
              <button className="btn !px-3" onClick={() => move(i, 1)} disabled={i === list.length - 1} aria-label={`Bajar ${song.title}`}>↓</button>
              <button className="btn !px-3" onClick={() => onSetlist(setlist.filter((id) => id !== song.id))} aria-label={`Quitar ${song.title}`}>×</button></>)}
            </li>
          ))}
        </ol>
        {list.length > 0 && (
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-on" onClick={() => onStage(list, 0)}>Modo escenario</button>
            <button className="btn" onClick={share}>Enviar por WhatsApp</button>
            <button className="btn" onClick={copy}>Copiar enlace</button>
            <button className="btn web-only" onClick={() => onPrint(list)}>PDF</button>
          </div>
        )}
        {needsPlan && list.length > 0 && !session && (
          <p className="border-t border-line pt-3 text-sm text-mute">El ensayo en vivo es parte del plan pagado. Pide al administrador activarlo para tu banda.</p>
        )}
        {(canLead || session) && (list.length > 0 || session) && (
          <div className="space-y-2 border-t border-line pt-3">
            <h3 className="font-semibold">Ensayo en vivo</h3>
            {!session ? (
              <>
                <p className="text-sm text-mute">Tu banda ve en su celular la canción y el acorde por donde vas.</p>
                <button className="btn btn-on" onClick={attempt(onStartSession)}>Iniciar ensayo</button>
              </>
            ) : (
              <>
                <input className="field text-sm" readOnly value={sessionLink} aria-label="Enlace del ensayo" onFocus={(e) => e.target.select()} />
                <div className="flex flex-wrap gap-2">
                  <button className="btn" onClick={attempt(async () => { await navigator.clipboard.writeText(sessionLink); setMessage("Enlace copiado."); })}>Copiar</button>
                  <a className="btn" href={`https://wa.me/?text=${encodeURIComponent(`Ensayo en vivo: ${sessionLink}`)}`} target="_blank" rel="noreferrer">WhatsApp</a>
                  <button className="btn" onClick={attempt(onEndSession)}>Terminar ensayo</button>
                </div>
                <p className="text-sm text-mute">Abre el Modo escenario de la lista del día para dirigir.</p>
              </>
            )}
          </div>
        )}
      </div>

      <div className="card space-y-3">
        <h2 className="title">Repertorio</h2>
        {!songs.length && <p className="text-sm text-mute">Todavía no hay canciones. Guárdalas desde Transportar.</p>}
        <ul className="space-y-2">
          {songs.map((song) => (
            <li key={song.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line bg-raised/60 p-3">
              <div className="min-w-0">
                <div className="truncate font-semibold">{song.title}</div>
                <div className="text-sm text-mute">{keyOf(song)} · {song.bpm ?? 90} BPM</div>
              </div>
              <div className="flex flex-wrap gap-2">
                {canEdit && <button className="btn !px-3" disabled={setlist.includes(song.id)} onClick={() => onSetlist([...setlist, song.id])}>
                  {setlist.includes(song.id) ? "En la lista" : "+ Lista"}
                </button>}
                <button className="btn !px-3" onClick={() => onStage([song], 0)}>Tocar</button>
                <button className="btn !px-3" onClick={() => onOpen(song)}>{canEdit ? "Editar" : "Abrir"}</button>
                {canEdit && <button className="btn !px-3" onClick={() => window.confirm(`¿Borrar "${song.title}"?`) && onDelete(song.id)}>Borrar</button>}
              </div>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-2 border-t border-line pt-3">
          <button className="btn" onClick={backup} disabled={!songs.length}>Descargar copia</button>
          {canEdit && <button className="btn" onClick={() => file.current.click()}>Restaurar copia</button>}
          <input ref={file} type="file" accept=".json,application/json" className="hidden" onChange={restore} />
        </div>
        {message && <p className="text-sm text-gold" role="status">{message}</p>}
      </div>
    </div>
  );
}
