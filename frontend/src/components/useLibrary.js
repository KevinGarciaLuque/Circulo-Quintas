import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import usePersisted from "./usePersisted.js";
import { api } from "../music/account.js";
import { mergeSongs } from "../music/library.js";

const EMPTY = { songs: [], setlist: [] };

const read = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
};
const write = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Sin espacio: se sigue usando lo que hay en memoria
  }
};

// Repertorio y lista del día. Con banda viven en la nube; sin banda, en este equipo
export default function useLibrary(user) {
  const [localSongs, setLocalSongs] = usePersisted("cq.songs", []);
  const [localSetlist, setLocalSetlist] = usePersisted("cq.setlist", []);
  const prefix = `cq.cloud.${user.id}`;
  const [bands, setBands] = useState(() => read(`${prefix}.bands`, []));
  const [chosen, setChosen] = usePersisted(`${prefix}.band`, null);
  const band = bands.find((b) => b.id === chosen) ?? bands[0] ?? null;
  const bandId = band?.id ?? null;
  const [cloud, setCloud] = useState({ band: null, ...EMPTY });
  const [error, setError] = useState("");
  const pending = useRef(0); // cambios que aún no llegan al servidor
  const version = useRef(0); // sube con cada cambio propio

  // La copia del equipo permite tocar sin internet
  const stored = useMemo(() => read(`${prefix}.${bandId}`, EMPTY), [prefix, bandId]);
  const data = useMemo(
    () => (bandId === null ? { songs: localSongs, setlist: localSetlist } : cloud.band === bandId ? cloud : stored),
    [bandId, localSongs, localSetlist, cloud, stored]
  );
  // Lo último que se sabe, incluidos los cambios hechos hace un instante
  const latest = useRef(data);
  useEffect(() => {
    latest.current = data;
  }, [data]);
  const canEdit = !band || user.role === "superadmin" || user.role === "director";

  const refresh = useCallback(async () => {
    try {
      const mine = await api("bands");
      setBands(mine);
      write(`${prefix}.bands`, mine);
      const id = (mine.find((b) => b.id === chosen) ?? mine[0])?.id;
      if (!id) return;
      const before = version.current;
      const library = await api(`bands/${id}`);
      // Si mientras tanto se guardó algo, esta respuesta ya está vieja
      if (pending.current || before !== version.current) return;
      // Sin novedades no se toca nada, para no volver a enviar la lista al ensayo
      setCloud((old) => (old.band === id && JSON.stringify({ songs: old.songs, setlist: old.setlist }) === JSON.stringify(library) ? old : { band: id, ...library }));
      write(`${prefix}.${id}`, library);
      setError("");
    } catch (problem) {
      // Sin conexión se sigue con la copia; otros errores se muestran
      if (problem.status && problem.status !== 401) setError(problem.message);
    }
  }, [prefix, chosen]);

  useEffect(() => {
    refresh();
    const timer = setInterval(() => document.visibilityState === "visible" && refresh(), 30_000);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [refresh]);

  // Muestra el cambio al momento y lo envía; si el servidor no lo acepta, se vuelve a lo guardado
  const send = async (next, path, method, payload) => {
    latest.current = next;
    version.current++;
    setCloud({ band: bandId, ...next });
    write(`${prefix}.${bandId}`, next);
    setError("");
    pending.current++;
    try {
      await api(path, method, payload);
    } catch (problem) {
      const message = `No se guardó en la nube: ${problem.message}`;
      pending.current--;
      await refresh();
      setError(message);
      throw new Error(message);
    }
    pending.current--;
  };
  const songsPath = `bands/${bandId}/songs`;
  const current = () => latest.current;

  return {
    songs: data.songs,
    setlist: data.setlist,
    bands,
    band,
    canEdit,
    error,
    selectBand: setChosen,
    // Canciones guardadas solo en este equipo, que se pueden subir a la banda
    localSongs: band ? localSongs : [],

    async saveSong(song) {
      if (!band) return setLocalSongs((list) => mergeSongs(list, [song]));
      const now = current();
      await send({ ...now, songs: mergeSongs(now.songs, [song]) }, songsPath, "PUT", { songs: [song] });
    },
    async importSongs(incoming, ids) {
      if (!band) {
        setLocalSongs((list) => mergeSongs(list, incoming));
        if (ids) setLocalSetlist(ids);
        return;
      }
      const now = current();
      await send({ ...now, songs: mergeSongs(now.songs, incoming) }, songsPath, "PUT", { songs: incoming });
      if (ids) await send({ ...current(), setlist: ids }, `bands/${bandId}/setlist`, "PUT", { ids });
    },
    async removeSong(id) {
      const without = (list) => list.filter((s) => s.id !== id);
      if (!band) {
        setLocalSongs(without);
        setLocalSetlist((list) => list.filter((x) => x !== id));
        return;
      }
      const now = current();
      await send({ songs: without(now.songs), setlist: now.setlist.filter((x) => x !== id) }, `${songsPath}/${id}`, "DELETE");
    },
    async setSetlist(ids) {
      if (!band) return setLocalSetlist(ids);
      await send({ ...current(), setlist: ids }, `bands/${bandId}/setlist`, "PUT", { ids });
    },
    // Tempo, ritmo y marcas del escenario. El músico los ve solo en su pantalla
    async changeSong(id, changes) {
      const apply = (list) => list.map((s) => (s.id === id ? { ...s, ...changes } : s));
      if (!band) return setLocalSongs(apply);
      const now = current();
      const song = now.songs.find((s) => s.id === id);
      if (!song) return;
      const next = { ...now, songs: apply(now.songs) };
      if (canEdit) await send(next, songsPath, "PUT", { songs: [{ ...song, ...changes }] });
      else setCloud({ band: bandId, ...next });
    },
  };
}
