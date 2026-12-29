// Bandas: miembros, repertorio y lista del día guardados en la nube
import { invalid } from "./auth.js";
import { cleanSongs } from "../src/music/library.js";

const MAX_SONGS = 500;
const MAX_BANDS = 500;

export async function openBands(pool) {
  await pool.query(`CREATE TABLE IF NOT EXISTS bands (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(80) NOT NULL,
    setlist TEXT NOT NULL
  ) CHARACTER SET utf8mb4`);
  await pool.query(`CREATE TABLE IF NOT EXISTS band_members (
    band_id INT NOT NULL,
    user_id INT NOT NULL,
    PRIMARY KEY (band_id, user_id),
    FOREIGN KEY (band_id) REFERENCES bands (id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
  )`);
  await pool.query(`CREATE TABLE IF NOT EXISTS songs (
    band_id INT NOT NULL,
    id BIGINT NOT NULL,
    data MEDIUMTEXT NOT NULL,
    updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (band_id, id),
    FOREIGN KEY (band_id) REFERENCES bands (id) ON DELETE CASCADE
  ) CHARACTER SET utf8mb4`);

  return {
    async all() {
      const [bands] = await pool.query("SELECT id, name FROM bands ORDER BY name");
      const [members] = await pool.query("SELECT band_id, user_id FROM band_members");
      return bands.map((b) => ({ ...b, members: members.filter((m) => m.band_id === b.id).map((m) => m.user_id) }));
    },
    async of(userId) {
      const [rows] = await pool.query("SELECT b.id, b.name FROM bands b JOIN band_members m ON m.band_id = b.id WHERE m.user_id = ? ORDER BY b.name", [userId]);
      return rows;
    },
    async exists(id) {
      const [[row]] = await pool.query("SELECT id FROM bands WHERE id = ?", [id]);
      return Boolean(row);
    },
    async isMember(id, userId) {
      const [[row]] = await pool.query("SELECT 1 FROM band_members WHERE band_id = ? AND user_id = ?", [id, userId]);
      return Boolean(row);
    },
    async count() {
      const [[row]] = await pool.query("SELECT COUNT(*) AS total FROM bands");
      return row.total;
    },
    async create(name) {
      const [result] = await pool.query("INSERT INTO bands (name, setlist) VALUES (?, '[]')", [name]);
      return result.insertId;
    },
    async rename(id, name) {
      await pool.query("UPDATE bands SET name = ? WHERE id = ?", [name, id]);
    },
    async setMembers(id, userIds) {
      await pool.query("DELETE FROM band_members WHERE band_id = ?", [id]);
      // Se ignoran los usuarios que ya no existan
      if (userIds.length) await pool.query("INSERT INTO band_members (band_id, user_id) SELECT ?, id FROM users WHERE id IN (?)", [id, userIds]);
    },
    async remove(id) {
      await pool.query("DELETE FROM bands WHERE id = ?", [id]);
    },
    async library(id) {
      const [songs] = await pool.query("SELECT data FROM songs WHERE band_id = ? ORDER BY updated_at DESC, id DESC", [id]);
      const [[band]] = await pool.query("SELECT setlist FROM bands WHERE id = ?", [id]);
      return { songs: songs.map((s) => JSON.parse(s.data)), setlist: JSON.parse(band.setlist) };
    },
    async songIds(id) {
      const [rows] = await pool.query("SELECT id FROM songs WHERE band_id = ?", [id]);
      return rows.map((r) => Number(r.id));
    },
    async saveSongs(id, songs) {
      for (const song of songs) {
        await pool.query("INSERT INTO songs (band_id, id, data) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE data = VALUES(data)", [id, song.id, JSON.stringify(song)]);
      }
    },
    async removeSong(id, songId) {
      await pool.query("DELETE FROM songs WHERE band_id = ? AND id = ?", [id, songId]);
    },
    async setSetlist(id, ids) {
      await pool.query("UPDATE bands SET setlist = ? WHERE id = ?", [JSON.stringify(ids), id]);
    },
  };
}

const bandName = (value) => {
  const name = String(value ?? "").trim();
  if (!name || name.length > 80) throw invalid("Escribe el nombre de la banda (máximo 80 letras)");
  return name;
};

const ids = (value, max) => {
  if (!Array.isArray(value)) throw invalid("Datos no válidos");
  return [...new Set(value.filter((n) => Number.isSafeInteger(n) && n > 0))].slice(0, max);
};

export const canEdit = (user) => user.role === "superadmin" || user.role === "director";

// Rutas /api/bands. "me" ya es un usuario con sesión iniciada
export async function bandApi(req, res, path, { bands, me, send, body }) {
  if (req.method !== "GET" && !req.headers["content-type"]?.startsWith("application/json")) throw invalid("Petición no válida");
  const admin = me.role === "superadmin";

  if (path === "/api/bands" && req.method === "GET") return send(res, 200, await bands.of(me.id));

  // Crear bandas y repartir miembros es tarea del super admin
  if (path === "/api/bands/all" && req.method === "GET") {
    if (!admin) throw invalid("No tienes permiso", 403);
    return send(res, 200, await bands.all());
  }
  if (path === "/api/bands" && req.method === "POST") {
    if (!admin) throw invalid("No tienes permiso", 403);
    if ((await bands.count()) >= MAX_BANDS) throw invalid("Demasiadas bandas", 429);
    return send(res, 201, { id: await bands.create(bandName((await body(req)).name)) });
  }

  const [, bandId, part, songId] = path.match(/^\/api\/bands\/(\d+)(?:\/(songs|setlist)(?:\/(\d+))?)?$/) ?? [];
  const id = Number(bandId);
  // A quien no es de la banda se le responde igual que si no existiera
  if (!id || !(await bands.exists(id)) || !(admin || (await bands.isMember(id, me.id)))) throw invalid("Banda no encontrada", 404);

  if (!part && req.method === "GET") return send(res, 200, await bands.library(id));

  if (!part) {
    if (!admin) throw invalid("No tienes permiso", 403);
    if (req.method === "PUT") {
      const data = await body(req);
      if (data.name !== undefined) await bands.rename(id, bandName(data.name));
      if (data.members !== undefined) await bands.setMembers(id, ids(data.members, 200));
      return send(res, 200, {});
    }
    if (req.method === "DELETE") {
      await bands.remove(id);
      return send(res, 200, {});
    }
  }

  if (!canEdit(me)) throw invalid("Solo el director puede cambiar el repertorio", 403);

  if (part === "setlist" && req.method === "PUT") {
    await bands.setSetlist(id, ids((await body(req)).ids, MAX_SONGS));
    return send(res, 200, {});
  }
  if (part === "songs" && req.method === "PUT") {
    const incoming = cleanSongs((await body(req)).songs);
    const total = new Set([...(await bands.songIds(id)), ...incoming.map((s) => s.id)]).size;
    if (total > MAX_SONGS) throw invalid(`El repertorio admite hasta ${MAX_SONGS} canciones`);
    await bands.saveSongs(id, incoming);
    return send(res, 200, {});
  }
  if (part === "songs" && songId && req.method === "DELETE") {
    await bands.removeSong(id, Number(songId));
    return send(res, 200, {});
  }
  throw invalid("Método no permitido", 405);
}
