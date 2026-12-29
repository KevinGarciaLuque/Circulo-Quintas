import { useCallback, useEffect, useRef, useState } from "react";
import CircleOfFifths from "./components/CircleOfFifths.jsx";
import KeyPanel from "./components/KeyPanel.jsx";
import Transposer from "./components/Transposer.jsx";
import Songbook from "./components/Songbook.jsx";
import { playChord } from "./music/audio.js";
import { MAJORS } from "./music/theory.js";
import StageMode from "./components/StageMode.jsx";
import PrintSheet from "./components/PrintSheet.jsx";
import { EMPTY_SONG } from "./music/song.js";
import { mergeSongs, unpack } from "./music/library.js";
import { Book, Chords, Left, Right, Swap } from "./components/Icons.jsx";

const TABS = [["key", "Acordes", Chords], ["transpose", "Transportar", Swap], ["songs", "Repertorio", Book]];

function usePersisted(name, initial) {
  const [value, setValue] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(name)) ?? initial;
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(name, JSON.stringify(value));
    } catch {
      // Sin espacio o en modo privado: la app sigue funcionando sin guardar
    }
  }, [name, value]);
  return [value, setValue];
}

export default function App() {
  const [index, setIndex] = usePersisted("cq.index", 0);
  const [notation, setNotation] = usePersisted("cq.notation", "solfege");
  const [instrument, setInstrument] = usePersisted("cq.instrument", "piano");
  const [songs, setSongs] = usePersisted("cq.songs", []);
  const [song, setSong] = usePersisted("cq.draft", EMPTY_SONG);
  const [setlist, setSetlist] = usePersisted("cq.setlist", []);
  const [voice, setVoice] = usePersisted("cq.voice", { low: null, high: null });
  const [stage, setStage] = useState(null); // { songs, start }
  const [printing, setPrinting] = useState(null);
  const closeStage = useCallback(() => setStage(null), []);
  const endPrint = useCallback(() => setPrinting(null), []);
  const [tab, setTab] = useState("key");

  // La rueda suena solo cuando la mueve el usuario. Se hace en un efecto para que
  // ocurra después de que el panel anterior haya detenido su audio
  const soundPending = useRef(false);
  useEffect(() => {
    if (!soundPending.current) return;
    soundPending.current = false;
    playChord(MAJORS[index], instrument).catch((error) => console.warn(error.message));
  }, [index, instrument]);

  const move = (step) => {
    soundPending.current = true;
    setIndex((i) => (i + step + 12) % 12);
    if (song.capo) setSong({ ...song, capo: 0 });
  };
  const select = (i) => {
    soundPending.current = i !== index;
    setIndex(i);
    if (i !== index && song.capo) setSong({ ...song, capo: 0 });
  };

  // Importa la lista que llega en un enlace (#lista=...)
  const importing = useRef(false);
  useEffect(() => {
    const read = async () => {
      const code = window.location.hash.match(/^#lista=([\w-]+)$/)?.[1];
      if (!code || importing.current) return;
      importing.current = true;
      window.history.replaceState(null, "", window.location.pathname);
      try {
        const incoming = await unpack(code);
        if (window.confirm(`Te compartieron una lista de ${incoming.length} canciones. ¿Guardarla?`)) {
          setSongs((current) => mergeSongs(current, incoming));
          setSetlist(incoming.map((s) => s.id));
          setTab("songs");
        }
      } catch {
        window.alert("El enlace de la lista está incompleto o dañado.");
      } finally {
        importing.current = false;
      }
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, [setSongs, setSetlist]);

  // Tempo y ritmo elegidos en el escenario se guardan con la canción
  const changeSong = (id, changes) => {
    setSongs((current) => current.map((s) => (s.id === id ? { ...s, ...changes } : s)));
    setSong((current) => (current.id === id ? { ...current, ...changes } : current));
  };

  const save = () => {
    const saved = { ...song, id: song.id ?? Date.now(), index };
    setSong(saved);
    setSongs([saved, ...songs.filter((s) => s.id !== saved.id)]);
    setTab("songs");
  };

  const tabs = (className) =>
    TABS.map(([id, label, icon]) => {
      const TabIcon = icon;
      return (
      <button key={id} className={className} aria-pressed={tab === id} onClick={() => setTab(id)}>
        <TabIcon className="size-5 md:size-4" /> {label}
      </button>
      );
    });

  return (
    <div className="min-h-screen pb-24 md:pb-6">
      <header className="sticky top-0 z-20 border-b border-line bg-night/80 backdrop-blur">
        <div className="mx-auto flex max-w-[1800px] items-center justify-between gap-3 px-4 py-3 lg:px-6">
          <div className="flex items-center gap-3">
            <span className="hidden size-9 shrink-0 place-items-center min-[420px]:grid rounded-full border-2 border-gold font-display text-gold">5</span>
            <h1 className="whitespace-nowrap font-display text-base leading-tight sm:text-xl">Círculo de Quintas</h1>
          </div>
          <nav className="segment hidden md:inline-flex">{tabs("inline-flex items-center gap-2 !px-4")}</nav>
          <div className="segment" role="group" aria-label="Notación">
            {[["solfege", "Do Re Mi"], ["letters", "C D E"]].map(([id, label]) => (
              <button key={id} className="whitespace-nowrap" aria-pressed={notation === id} onClick={() => setNotation(id)}>{label}</button>
            ))}
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-[1800px] items-start gap-4 p-3 sm:p-4 lg:grid-cols-[minmax(320px,2fr)_minmax(0,3fr)] lg:gap-6 lg:p-6 xl:grid-cols-[minmax(380px,520px)_minmax(0,1fr)]">
        <section className="card mx-auto w-full max-w-xl lg:sticky lg:top-20 lg:max-w-[min(100%,calc(100vh-8rem))] lg:min-w-[320px]">
          <CircleOfFifths index={index} onChange={select} notation={notation} />
          <div className="mt-3 flex items-center justify-between gap-2">
            <button className="btn" onClick={() => move(-1)} aria-label="Una quinta abajo"><Left /> +1♭</button>
            <p className="text-center text-xs text-mute">Arrastra el círculo</p>
            <button className="btn" onClick={() => move(1)} aria-label="Una quinta arriba">+1♯ <Right /></button>
          </div>
        </section>

        <section className="min-w-0 space-y-4">
          {tab === "key" && <KeyPanel key={index} index={index} notation={notation} instrument={instrument} onInstrument={setInstrument} />}
          {tab === "transpose" && (
            <>
              <button className="btn" onClick={() => setSong(EMPTY_SONG)}>Nueva canción</button>
              <Transposer
                song={song}
                onChange={setSong}
                index={index}
                onSave={save}
                onStage={() => setStage({ songs: [{ ...song, index }], start: 0 })}
                onPrint={() => setPrinting([{ ...song, index }])}
                onKey={select}
                voice={voice}
                onVoice={setVoice}
                notation={notation}
              />
            </>
          )}
          {tab === "songs" && (
            <Songbook
              songs={songs}
              notation={notation}
              setlist={setlist}
              onSetlist={setSetlist}
              onImport={(incoming) => setSongs(mergeSongs(songs, incoming))}
              onStage={(list, start) => setStage({ songs: list, start })}
              onPrint={setPrinting}
              onOpen={(s) => { setSong(s); setIndex(s.index); setTab("transpose"); }}
              onDelete={(id) => {
                setSongs(songs.filter((s) => s.id !== id));
                setSetlist(setlist.filter((x) => x !== id));
                if (song.id === id) setSong({ ...song, id: null });
              }}
            />
          )}
        </section>
      </main>

      <footer className="px-4 text-center text-xs text-mute">
        Sonidos: FluidR3_GM, licencia <a className="underline" href="https://creativecommons.org/licenses/by/3.0/">CC BY 3.0</a>
      </footer>

      {stage && (
        <StageMode songs={stage.songs} start={stage.start} notation={notation} onClose={closeStage} onChange={changeSong} onPrint={setPrinting} />
      )}
      {printing && <PrintSheet songs={printing} notation={notation} onDone={endPrint} />}

      <nav className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-3 border-t border-line bg-panel/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
        {tabs("flex flex-col items-center gap-1 py-2.5 text-xs text-mute aria-pressed:text-gold")}
      </nav>
    </div>
  );
}
