// Usuarios y sesiones en MySQL
const DAYS = 7;
const PUBLIC = "id, name, email, role, active, created_at AS createdAt, last_login AS lastLogin";

const shape = (row) => row && { ...row, active: Boolean(row.active) };

export async function openUsers(pool) {
  await pool.query(`CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(80) NOT NULL,
    email VARCHAR(160) NOT NULL UNIQUE,
    password VARCHAR(200) NOT NULL,
    role ENUM('superadmin', 'director', 'musico') NOT NULL,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_login TIMESTAMP NULL
  ) CHARACTER SET utf8mb4`);
  await pool.query(`CREATE TABLE IF NOT EXISTS sessions (
    token_hash CHAR(64) PRIMARY KEY,
    user_id INT NOT NULL,
    expires_at TIMESTAMP NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
  )`);

  return {
    async list() {
      const [rows] = await pool.query(`SELECT ${PUBLIC} FROM users ORDER BY name`);
      return rows.map(shape);
    },
    async find(id) {
      const [[row]] = await pool.query(`SELECT ${PUBLIC} FROM users WHERE id = ?`, [id]);
      return shape(row);
    },
    async credentials(email) {
      const [[row]] = await pool.query("SELECT id, password, active FROM users WHERE email = ?", [email]);
      return shape(row);
    },
    async password(id) {
      const [[row]] = await pool.query("SELECT password FROM users WHERE id = ?", [id]);
      return row?.password;
    },
    async create({ name, email, role, active = true }, password) {
      const [result] = await pool.query("INSERT INTO users SET ?", [{ name, email, role, active, password }]);
      return result.insertId;
    },
    async update(id, fields) {
      await pool.query("UPDATE users SET ? WHERE id = ?", [fields, id]);
    },
    async remove(id) {
      await pool.query("DELETE FROM users WHERE id = ?", [id]);
    },
    async hasAdmin() {
      const [[row]] = await pool.query("SELECT COUNT(*) AS total FROM users WHERE role = 'superadmin'");
      return row.total > 0;
    },
    async startSession(tokenHash, userId) {
      await pool.query("DELETE FROM sessions WHERE expires_at < NOW()");
      await pool.query("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, NOW() + INTERVAL ? DAY)", [tokenHash, userId, DAYS]);
      await pool.query("UPDATE users SET last_login = NOW() WHERE id = ?", [userId]);
      return DAYS * 86400;
    },
    // Quien está conectado, o nada si la sesión venció o la cuenta se desactivó
    async session(tokenHash) {
      const [[row]] = await pool.query(
        `SELECT u.id, u.name, u.email, u.role FROM sessions s JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = ? AND s.expires_at > NOW() AND u.active`,
        [tokenHash]
      );
      return row ?? null;
    },
    async endSession(tokenHash) {
      await pool.query("DELETE FROM sessions WHERE token_hash = ?", [tokenHash]);
    },
    async endSessions(userId, except = "") {
      await pool.query("DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?", [userId, except]);
    },
  };
}
