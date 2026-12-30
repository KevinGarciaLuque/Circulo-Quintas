import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import LiveView from "./components/LiveView.jsx";
import AdminPanel from "./components/AdminPanel.jsx";
import AccessGate from "./components/AccessGate.jsx";
import Profile from "./components/Profile.jsx";
import UserMenu from "./components/UserMenu.jsx";
import useLibrary from "./components/useLibrary.js";
import usePersisted from "./components/usePersisted.js";
import { createRoom, endRoom, publisher } from "./music/live.js";
import CircleOfFifths from "./components/CircleOfFifths.jsx";
import KeyPanel from "./components/KeyPanel.jsx";
import Transposer from "./components/Transposer.jsx";
import Songbook from "./components/Songbook.jsx";
import Tuner from "./components/Tuner.jsx";
import Practice from "./components/Practice.jsx";
import { playChord } from "./music/audio.js";
import { MAJORS } from "./music/theory.js";
import StageMode from "./components/StageMode.jsx";
import PrintSheet from "./components/PrintSheet.jsx";
import { EMPTY_SONG } from "./music/song.js";
import { unpack } from "./music/library.js";
import { Book, Chords, Fork, Target, Left, Right, Swap } from "./components/Icons.jsx";

const TABS = [["key", "Acordes", Chords], ["transpose", "Transportar", Swap], ["songs", "Repertorio", Book], ["tuner", "Afinador", Fork], ["practice", "Práctica", Target]];

const roomInLink = () => window.location.hash.match(/^#sala=([\w-]+)$/)?.[1] ?? null;

const pageInLink = () => (["#admin", "#perfil"].includes(window.location.hash) ? window.location.hash : null);

// Con un enlace de ensayo se abre solo la pantalla del músico; #admin y #perfil, sus páginas
function Screens({ user, onUser, onLogout }) {
  const [room, setRoom] = useState(roomInLink);
  const [page, setPage] = useState(pageInLink);
  const [notation, setNotation] = usePersisted("cq.notation", "solfege");
  useEffect(() => {
    const read = () => {
      setRoom(roomInLink());
      setPage(pageInLink());
    };
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  if (page === "#admin" && user.role === "superadmin") return <AdminPanel user={user} onLogout={onLogout} />;
  if (page) return <Profile user={user} onUser={onUser} onLogout={onLogout} />;
  return room ? <LiveView key={room} room={room} notation={notation} onNotation={setNotation} /> : <Studio notation={notation} setNotation={setNotation} user={user} onLogout={onLogout} />;
}

export default function App() {
  return <AccessGate>{(user, logout, update) => <Screens user={user} onUser={update} onLogout={logout} />}</AccessGate>;
}

function Studio({ notation, setNotation, user, onLogout }) {
  const [index, setIndex] = usePersisted("cq.index", 0);
  const [instrument, setInstrument] = usePersisted("cq.instrument", "piano");
  const library = useLibrary(user);
  const { songs, setlist } = library;
  const [song, setSong] = usePersisted("cq.draft", EMPTY_SONG);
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

  // Los fallos al guardar ya se muestran en el repertorio
  const quiet = (promise) => promise.catch((error) => console.warn(error.message));
  const libraryRef = useRef(library);
  useEffect(() => {
    libraryRef.current = library;
  });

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
        if (!libraryRef.current.canEdit) {
          window.alert("Solo el director puede añadir canciones al repertorio de la banda.");
        } else if (window.confirm(`Te compartieron una lista de ${incoming.length} canciones. ¿Guardarla?`)) {
          quiet(libraryRef.current.importSongs(incoming, incoming.map((s) => s.id)));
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
  }, []);

  // Tempo y ritmo elegidos en el escenario se guardan con la canción
  const changeSong = (id, changes) => {
    quiet(library.changeSong(id, changes));
    setSong((current) => (current.id === id ? { ...current, ...changes } : current));
  };

  // Ensayo en vivo: este equipo es el director mientras guarde la clave de la sala
  const [session, setSession] = usePersisted("cq.session", null); // { id, key, base }
  const liveList = useMemo(() => setlist.flatMap((id) => songs.find((s) => s.id === id) ?? []), [setlist, songs]);
  const publish = useMemo(() => (session ? publisher(session, () => setSession(null)) : null), [session, setSession]);
  useEffect(() => {
    if (liveList.length) publish?.({ songs: liveList });
  }, [publish, liveList]);

  const startSession = async () => {
    const { id, key, lan } = await createRoom(liveList, library.band?.id);
    setSession({ id, key, base: lan ?? window.location.origin });
  };
  const endSession = async () => {
    await endRoom(session).catch((error) => {
      if (error.status !== 404) throw error;
    });
    setSession(null);
  };
  // Solo se transmite cuando en el escenario está la lista del día
  const openStage = (list, start) => {
    const live = list.length === liveList.length && list.every((s, i) => s.id === liveList[i].id);
    setStage({ songs: list, start, live });
  };

  const save = () => {
    const saved = { ...song, id: song.id ?? Date.now(), index };
    setSong(saved);
    quiet(library.saveSong(saved));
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
      <header className="safe-top sticky top-0 z-20 border-b border-line bg-night/80 backdrop-blur">
        <div className="mx-auto flex max-w-[1800px] items-center justify-between gap-3 px-4 py-3 lg:px-6">
          <div className="flex items-center gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-full border-2 border-gold font-display text-gold">5</span>
            <h1 className="whitespace-nowrap font-display text-base leading-tight max-[480px]:sr-only sm:text-xl md:max-xl:sr-only">Círculo de Quintas</h1>
          </div>
          <nav className="segment hidden md:inline-flex">{tabs("inline-flex items-center gap-2 !px-2.5 md:max-xl:[&>svg]:hidden xl:!px-4")}</nav>
          <div className="flex items-center gap-2">
          <div className="segment" role="group" aria-label="Notación">
            {[["solfege", "Do Re Mi"], ["letters", "C D E"]].map(([id, label]) => (
              <button key={id} className="whitespace-nowrap" aria-pressed={notation === id} onClick={() => setNotation(id)}>{label}</button>
            ))}
          </div>
          <UserMenu user={user} onLogout={onLogout} />
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-[1800px] items-start gap-4 p-3 sm:p-4 lg:grid-cols-[minmax(320px,2fr)_minmax(0,3fr)] lg:gap-6 lg:p-6 xl:grid-cols-[minmax(380px,520px)_minmax(0,1fr)]">
        <section className={`${tab === "tuner" || tab === "practice" ? "max-lg:hidden" : ""} card mx-auto w-full max-w-xl lg:sticky lg:top-20 lg:max-w-[min(100%,calc(100vh-8rem))] lg:min-w-[320px]`}>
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
                canSave={library.canEdit}
                onStage={() => setStage({ songs: [{ ...song, index }], start: 0 })}
                onPrint={() => setPrinting([{ ...song, index }])}
                onKey={select}
                voice={voice}
                onVoice={setVoice}
                notation={notation}
              />
            </>
          )}
          {tab === "tuner" && <Tuner notation={notation} />}
          {tab === "practice" && <Practice notation={notation} keyName={MAJORS[index]} />}
          {tab === "songs" && (
            <Songbook
              songs={songs}
              notation={notation}
              setlist={setlist}
              onSetlist={(ids) => quiet(library.setSetlist(ids))}
              onImport={(incoming) => library.importSongs(incoming)}
              library={library}
              canLead={user.role === "superadmin" || (user.role === "director" && Boolean(library.band?.active))}
              needsPlan={user.role === "director" && !library.band?.active}
              onStage={openStage}
              session={session}
              onStartSession={startSession}
              onEndSession={endSession}
              onPrint={setPrinting}
              onOpen={(s) => { setSong(s); setIndex(s.index); setTab("transpose"); }}
              onDelete={(id) => {
                quiet(library.removeSong(id));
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
        <StageMode instrument={instrument} songs={stage.songs} start={stage.start} notation={notation} onClose={closeStage} onChange={changeSong} onPrint={setPrinting} onLive={stage.live && publish ? publish : undefined} />
      )}
      {printing && <PrintSheet songs={printing} notation={notation} onDone={endPrint} />}

      <nav className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-line bg-panel/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
        {tabs("flex flex-col items-center gap-1 py-2.5 text-xs text-mute aria-pressed:text-gold")}
      </nav>
    </div>
  );
}
