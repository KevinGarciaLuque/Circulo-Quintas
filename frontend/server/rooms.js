import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { cleanSongs } from "../src/music/library.js";

export const newId = () => randomBytes(6).toString("base64url");
export const newKey = () => randomBytes(24).toString("base64url");
export const hashKey = (key) => createHash("sha256").update(String(key)).digest("hex");
export const sameKey = (key, hash) => timingSafeEqual(Buffer.from(hashKey(key)), Buffer.from(hash));

const int = (value, max) => (Number.isInteger(value) && value >= 0 && value <= max ? value : 0);

export function newRoom(songs) {
  const list = cleanSongs(songs);
  if (!list.length) throw new Error("La lista está vacía");
  return { songs: list, live: { position: 0, cursor: 0, playing: false } };
}

// Aplica lo que manda el director. Si solo cambia el orden, sigue en la misma canción
export function applyChange(room, change) {
  const songs = change.songs ? newRoom(change.songs).songs : room.songs;
  let position = change.position ?? room.live.position;
  if (change.songs && change.position === undefined) {
    const current = room.songs[room.live.position]?.id;
    const moved = songs.findIndex((s) => s.id === current);
    if (moved >= 0) position = moved;
  }
  const sameSong = songs[position]?.id === room.songs[room.live.position]?.id;
  return {
    ...room,
    songs,
    live: {
      position: Math.min(int(position, songs.length - 1), songs.length - 1),
      cursor: int(change.cursor ?? (sameSong ? room.live.cursor : 0), 5000),
      playing: Boolean(change.playing ?? (sameSong && room.live.playing)),
    },
  };
}
