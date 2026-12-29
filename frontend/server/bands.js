// Bandas: miembros, repertorio y lista del día guardados en la nube
import { invalid } from "./auth.js";
import { cleanSongs } from "../src/music/library.js";
import { FREE, extend, fits, isActive } from "../src/music/plan.js";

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

  // Las bandas creadas antes del cobro quedan en el plan gratis
  const [columns] = await pool.query("SHOW COLUMNS FROM bands LIKE 'paid_until'");
  if (!columns.length) await pool.query("ALTER TABLE bands ADD COLUMN paid_until CHAR(10) NULL");
  await pool.query(`CREATE TABLE IF NOT EXISTS payments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    band_id INT NOT NULL,
    months INT NOT NULL,
    amount DECIMAL(10,2) NOT NULL,
    note VARCHAR(160) NOT NULL,
    previous_until CHAR(10) NULL,
    paid_until CHAR(10) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (band_id) REFERENCES bands (id) ON DELETE CASCADE
  ) CHARACTER SET utf8mb4`);

  const withPlan = (b) => ({ id: b.id, name: b.name, paidUntil: b.paid_until, active: isActive(b.paid_until) });

  // El pago y la nueva fecha se guardan juntos, o no se guarda ninguno
  async function transaction(id, work) {
    const db = await pool.getConnection();
    try {
      await db.beginTransaction();
      const [[band]] = await db.query("SELECT paid_until FROM bands WHERE id = ? FOR UPDATE", [id]);
      await work(db, band.paid_until);
      await db.commit();
    } catch (error) {
      await db.rollback();
      throw error;
    } finally {
      db.release();
    }
  }

  return {
    async all() {
      const [bands] = await pool.query("SELECT id, name, paid_until FROM bands ORDER BY name");
      const [members] = await pool.query("SELECT band_id, user_id FROM band_members");
      return bands.map((b) => ({ ...withPlan(b), members: members.filter((m) => m.band_id === b.id).map((m) => m.user_id) }));
    },
    async of(userId) {
      const [rows] = await pool.query("SELECT b.id, b.name, b.paid_until FROM bands b JOIN band_members m ON m.band_id = b.id WHERE m.user_id = ? ORDER BY b.name", [userId]);
      return rows.map(withPlan);
    },
    async active(id) {
      const [[band]] = await pool.query("SELECT paid_until FROM bands WHERE id = ?", [id]);
      return isActive(band?.paid_until);
    },
    async memberIds(id) {
      const [rows] = await pool.query("SELECT user_id FROM band_members WHERE band_id = ?", [id]);
      return rows.map((r) => r.user_id);
    },
    // El super admin no ocupa un puesto del plan
    async countable(userIds) {
      if (!userIds.length) return [];
      const [rows] = await pool.query("SELECT id FROM users WHERE id IN (?) AND role <> 'superadmin'", [userIds]);
      return rows.map((r) => r.id);
    },
    async payments(id) {
      const [rows] = await pool.query("SELECT id, months, amount, note, paid_until AS paidUntil, created_at AS createdAt FROM payments WHERE band_id = ? ORDER BY id DESC LIMIT 50", [id]);
      return rows.map((r) => ({ ...r, amount: Number(r.amount) }));
    },
    async addPayment(id, { months, amount, note }) {
      await transaction(id, async (db, previous) => {
        const until = extend(previous, months);
        await db.query("INSERT INTO payments (band_id, months, amount, note, previous_until, paid_until) VALUES (?, ?, ?, ?, ?, ?)", [id, months, amount, note, previous, until]);
        await db.query("UPDATE bands SET paid_until = ? WHERE id = ?", [until, id]);
      });
    },
    // Para corregir un error: se anula el último pago y vuelve la fecha anterior
    async undoPayment(id) {
      await transaction(id, async (db) => {
        const [[last]] = await db.query("SELECT id, previous_until FROM payments WHERE band_id = ? ORDER BY id DESC LIMIT 1", [id]);
        if (!last) throw invalid("Esta banda no tiene pagos", 404);
        await db.query("DELETE FROM payments WHERE id = ?", [last.id]);
        await db.query("UPDATE bands SET paid_until = ? WHERE id = ?", [last.previous_until, id]);
      });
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

const limitReached = (text) => invalid(`El plan gratis admite ${text}. Pide al administrador activar el plan.`, 402);

function payment(data) {
  const months = Number(data.months);
  const amount = Number(data.amount || 0);
  if (!Number.isInteger(months) || months < 1 || months > 36) throw invalid("Los meses deben ser de 1 a 36");
  if (!Number.isFinite(amount) || amount < 0 || amount > 1_000_000) throw invalid("El monto no es válido");
  return { months, amount, note: String(data.note ?? "").trim().slice(0, 160) };
}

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

  const [, bandId, part, songId] = path.match(/^\/api\/bands\/(\d+)(?:\/(songs|setlist|payments)(?:\/(\d+))?)?$/) ?? [];
  const id = Number(bandId);
  // A quien no es de la banda se le responde igual que si no existiera
  if (!id || !(await bands.exists(id)) || !(admin || (await bands.isMember(id, me.id)))) throw invalid("Banda no encontrada", 404);

  if (!part && req.method === "GET") return send(res, 200, await bands.library(id));

  if (!part) {
    if (!admin) throw invalid("No tienes permiso", 403);
    if (req.method === "PUT") {
      const data = await body(req);
      if (data.name !== undefined) await bands.rename(id, bandName(data.name));
      if (data.members !== undefined) {
        const members = ids(data.members, 200);
        if (!(await bands.active(id)) && !fits(FREE.members, await bands.memberIds(id), await bands.countable(members))) throw limitReached(`${FREE.members} miembros`);
        await bands.setMembers(id, members);
      }
      return send(res, 200, {});
    }
    if (req.method === "DELETE") {
      await bands.remove(id);
      return send(res, 200, {});
    }
  }

  // Los pagos los registra y los ve solo el super admin
  if (part === "payments") {
    if (!admin) throw invalid("No tienes permiso", 403);
    if (req.method === "GET") return send(res, 200, await bands.payments(id));
    if (req.method === "POST") await bands.addPayment(id, payment(await body(req)));
    else if (req.method === "DELETE") await bands.undoPayment(id);
    else throw invalid("Método no permitido", 405);
    return send(res, 200, {});
  }

  if (!canEdit(me)) throw invalid("Solo el director puede cambiar el repertorio", 403);

  if (part === "setlist" && req.method === "PUT") {
    await bands.setSetlist(id, ids((await body(req)).ids, MAX_SONGS));
    return send(res, 200, {});
  }
  if (part === "songs" && req.method === "PUT") {
    const incoming = cleanSongs((await body(req)).songs);
    const current = await bands.songIds(id);
    const next = [...current, ...incoming.map((s) => s.id)];
    if (new Set(next).size > MAX_SONGS) throw invalid(`El repertorio admite hasta ${MAX_SONGS} canciones`);
    if (!(await bands.active(id)) && !fits(FREE.songs, current, next)) throw limitReached(`${FREE.songs} canciones`);
    await bands.saveSongs(id, incoming);
    return send(res, 200, {});
  }
  if (part === "songs" && songId && req.method === "DELETE") {
    await bands.removeSong(id, Number(songId));
    return send(res, 200, {});
  }
  throw invalid("Método no permitido", 405);
}
