// Contraseñas, sesiones y validación de usuarios
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const derive = promisify(scrypt);

export const ROLES = ["superadmin", "director", "musico"];
export const MIN_PASSWORD = 8;

export async function hashPassword(password) {
  const salt = randomBytes(16);
  return `${salt.toString("base64")}:${(await derive(password, salt, 64)).toString("base64")}`;
}

export async function checkPassword(password, stored) {
  const [salt, hash] = stored.split(":").map((part) => Buffer.from(part, "base64"));
  return timingSafeEqual(await derive(String(password), salt, hash.length), hash);
}

export const newToken = () => randomBytes(32).toString("base64url");
export const hashToken = (token) => createHash("sha256").update(token).digest("hex");

export function readCookie(header = "", name) {
  const pair = header.split(";").map((p) => p.trim()).find((p) => p.startsWith(`${name}=`));
  return pair ? pair.slice(name.length + 1) : null;
}

export const invalid = (message, status = 400) => Object.assign(new Error(message), { status });

export function checkNewPassword(password) {
  if (typeof password !== "string" || password.length < MIN_PASSWORD || password.length > 200) {
    throw invalid(`La contraseña debe tener al menos ${MIN_PASSWORD} caracteres`);
  }
  return password;
}

// Solo se aceptan los campos conocidos. "partial" sirve para editar
export function cleanUser(data, partial = false) {
  const user = {};
  if (!partial || data.name !== undefined) {
    user.name = String(data.name ?? "").trim();
    if (!user.name || user.name.length > 80) throw invalid("Escribe el nombre (máximo 80 letras)");
  }
  if (!partial || data.email !== undefined) {
    user.email = String(data.email ?? "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(user.email) || user.email.length > 160) throw invalid("El correo no es válido");
  }
  if (!partial || data.role !== undefined) {
    if (!ROLES.includes(data.role)) throw invalid("El rol no es válido");
    user.role = data.role;
  }
  if (data.active !== undefined) user.active = Boolean(data.active);
  return user;
}
