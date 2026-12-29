import test from "node:test";
import assert from "node:assert/strict";
import { applyChange, hashKey, newRoom, sameKey } from "../server/rooms.js";

const songs = [1, 2, 3].map((id) => ({ id, title: `Canción ${id}`, text: "C G" }));

test("al reordenar la lista, la sala sigue en la misma canción y el mismo acorde", () => {
  const room = applyChange(newRoom(songs), { position: 1, cursor: 4, playing: true });
  const moved = applyChange(room, { songs: [songs[1], songs[0], songs[2]] });
  assert.deepEqual(moved.live, { position: 0, cursor: 4, playing: true });
});

test("al cambiar de canción se empieza desde el primer acorde", () => {
  const room = applyChange(newRoom(songs), { cursor: 3, playing: true });
  assert.deepEqual(applyChange(room, { position: 2 }).live, { position: 2, cursor: 0, playing: false });
});

test("la sala rechaza datos no válidos y claves ajenas", () => {
  assert.throws(() => newRoom([]));
  assert.equal(applyChange(newRoom(songs), { position: 99, cursor: -1 }).live.position, 0);
  assert.ok(sameKey("secreta", hashKey("secreta")));
  assert.ok(!sameKey(undefined, hashKey("secreta")));
});
