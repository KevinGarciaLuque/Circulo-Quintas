import mysql from "mysql2/promise";

// Salas sin usar durante este tiempo se borran
const DAYS = 30;

export async function openStore(url) {
  const address = new URL(url);
  const database = decodeURIComponent(address.pathname.slice(1));
  // MySQL 8 pide una clave pública al entrar sin cifrado. Solo se acepta en el propio
  // equipo o en la red privada de Railway, donde nadie puede ponerse en medio
  const trusted = ["localhost", "127.0.0.1", "[::1]"].includes(address.hostname) || address.hostname.endsWith(".railway.internal");
  const options = { allowPublicKeyRetrieval: trusted };
  // En local la base de datos todavía no existe; en Railway ya viene creada
  if (database) {
    address.pathname = "/";
    const admin = await mysql.createConnection({ uri: address.href, ...options });
    await admin.query("CREATE DATABASE IF NOT EXISTS ??", [database]).catch(() => {});
    await admin.end();
  }
  const pool = mysql.createPool({ uri: url, connectionLimit: 5, charset: "utf8mb4", ...options });
  await pool.query(`CREATE TABLE IF NOT EXISTS rooms (
    id VARCHAR(16) PRIMARY KEY,
    key_hash CHAR(64) NOT NULL,
    songs MEDIUMTEXT NOT NULL,
    live TEXT NOT NULL,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  ) CHARACTER SET utf8mb4`);

  return {
    pool,
    async create(id, keyHash, { songs, live }) {
      await pool.query("INSERT INTO rooms (id, key_hash, songs, live) VALUES (?, ?, ?, ?)", [id, keyHash, JSON.stringify(songs), JSON.stringify(live)]);
    },
    async read(id) {
      const [[row]] = await pool.query("SELECT key_hash, songs, live FROM rooms WHERE id = ?", [id]);
      return row ? { keyHash: row.key_hash, songs: JSON.parse(row.songs), live: JSON.parse(row.live) } : null;
    },
    // La lista solo se reescribe cuando cambia: el acorde cambia cada pocos segundos
    async update(id, { songs, live }) {
      const fields = { live: JSON.stringify(live), ...(songs && { songs: JSON.stringify(songs) }) };
      await pool.query("UPDATE rooms SET ? WHERE id = ?", [fields, id]);
    },
    async remove(id) {
      await pool.query("DELETE FROM rooms WHERE id = ?", [id]);
    },
    async clean() {
      await pool.query("DELETE FROM rooms WHERE updated_at < NOW() - INTERVAL ? DAY", [DAYS]);
    },
    async count() {
      const [[row]] = await pool.query("SELECT COUNT(*) AS total FROM rooms");
      return row.total;
    },
    close: () => pool.end(),
  };
}
