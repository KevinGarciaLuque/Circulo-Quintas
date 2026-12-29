// Inicio de sesión (/api/auth) y gestión de usuarios (/api/users)
import { checkNewPassword, checkPassword, cleanUser, hashPassword, hashToken, invalid, newToken, readCookie } from "./auth.js";

const COOKIE = "cq_session";
const WINDOW = 15 * 60_000;
const MAX_FAILS = 5; // por correo y dirección
const MAX_FAILS_IP = 30;
// Con "mantener mi sesión" dura más; sin marcarlo se cierra con el navegador (o al día)
const KEEP_DAYS = 30;

const failures = new Map();
const recent = (key) => (failures.get(key) ?? []).filter((t) => t > Date.now() - WINDOW);
const fail = (key) => failures.set(key, [...recent(key), Date.now()]);

// Para que un correo inexistente tarde lo mismo que una clave equivocada
const dummy = hashPassword("sin-usuario");

// Crea el primer super admin con las variables de entorno
export async function firstAdmin(users, { ADMIN_EMAIL, ADMIN_PASSWORD }) {
  if (await users.hasAdmin()) return;
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) {
    console.warn("No hay super admin: define ADMIN_EMAIL y ADMIN_PASSWORD");
    return;
  }
  const user = cleanUser({ name: "Super admin", email: ADMIN_EMAIL, role: "superadmin" });
  await users.create(user, await hashPassword(checkNewPassword(ADMIN_PASSWORD)));
  console.log(`Super admin creado: ${user.email}`);
}

// Quien hace la petición, o nada si no ha entrado
export async function currentUser(users, req) {
  const token = readCookie(req.headers.cookie, COOKIE);
  return token ? users.session(hashToken(token)) : null;
}

const duplicated = (error) => {
  throw error.code === "ER_DUP_ENTRY" ? invalid("Ya existe un usuario con ese correo", 409) : error;
};

export async function adminApi(req, res, path, { users, send, body, ip }) {
  // Otra página web no puede enviar esta cabecera sin permiso: evita peticiones falsificadas
  if (req.method !== "GET" && !req.headers["content-type"]?.startsWith("application/json")) throw invalid("Petición no válida");
  const secure = req.headers["x-forwarded-proto"] === "https" ? "; Secure" : "";
  const setCookie = (value, age) => res.setHeader("Set-Cookie", `${COOKIE}=${value}; Path=/api; HttpOnly; SameSite=Strict; ${age === undefined ? "" : `Max-Age=${age}`}${secure}`);
  const token = readCookie(req.headers.cookie, COOKIE);
  const tokenHash = token ? hashToken(token) : "";

  if (path === "/api/auth/login" && req.method === "POST") {
    const data = await body(req);
    const email = String(data.email ?? "").trim().toLowerCase();
    const key = `${ip} ${email}`;
    if (recent(key).length >= MAX_FAILS || recent(ip).length >= MAX_FAILS_IP) throw invalid("Demasiados intentos. Espera 15 minutos", 429);
    const found = await users.credentials(email);
    const right = await checkPassword(data.password ?? "", found?.password ?? (await dummy));
    if (!found?.active || !right) {
      fail(key);
      fail(ip);
      throw invalid("Correo o contraseña incorrectos", 401);
    }
    failures.delete(key);
    const next = newToken();
    const keep = data.keep === true;
    await users.startSession(hashToken(next), found.id, keep ? KEEP_DAYS : 1);
    setCookie(next, keep ? KEEP_DAYS * 86400 : undefined);
    return send(res, 200, await users.find(found.id));
  }

  const me = token && (await users.session(tokenHash));
  if (path === "/api/auth/me") return send(res, 200, { user: me || null });
  if (!me) throw invalid("Inicia sesión", 401);

  if (path === "/api/auth/logout" && req.method === "POST") {
    await users.endSession(tokenHash);
    setCookie("", 0);
    return send(res, 200, {});
  }

  if (path === "/api/auth/profile" && req.method === "PUT") {
    // Cada uno solo puede cambiar su nombre: el correo y el rol son del administrador
    const { name } = cleanUser({ name: (await body(req)).name ?? "" }, true);
    await users.update(me.id, { name });
    return send(res, 200, { ...me, name });
  }

  if (path === "/api/auth/password" && req.method === "PUT") {
    const data = await body(req);
    if (!(await checkPassword(data.current ?? "", await users.password(me.id)))) throw invalid("La contraseña actual no es correcta");
    await users.update(me.id, { password: await hashPassword(checkNewPassword(data.password)) });
    await users.endSessions(me.id, tokenHash); // cierra los demás equipos
    return send(res, 200, {});
  }

  if (me.role !== "superadmin") throw invalid("No tienes permiso", 403);

  if (path === "/api/users" && req.method === "GET") return send(res, 200, await users.list());

  if (path === "/api/users" && req.method === "POST") {
    const data = await body(req);
    const user = cleanUser(data);
    const id = await users.create(user, await hashPassword(checkNewPassword(data.password))).catch(duplicated);
    return send(res, 201, await users.find(id));
  }

  const id = Number(path.match(/^\/api\/users\/(\d+)$/)?.[1]);
  if (!id || !(await users.find(id))) throw invalid("Usuario no encontrado", 404);

  if (req.method === "PUT") {
    const data = await body(req);
    const fields = cleanUser(data, true);
    // Así siempre queda al menos un super admin activo
    if (id === me.id && (fields.active === false || (fields.role && fields.role !== me.role))) {
      throw invalid("No puedes quitarte el acceso a ti mismo");
    }
    if (data.password) fields.password = await hashPassword(checkNewPassword(data.password));
    if (Object.keys(fields).length) await users.update(id, fields).catch(duplicated);
    if (id !== me.id && (fields.password || fields.active === false || fields.role)) await users.endSessions(id);
    return send(res, 200, await users.find(id));
  }

  if (req.method === "DELETE") {
    if (id === me.id) throw invalid("No puedes borrar tu propia cuenta");
    await users.remove(id);
    return send(res, 200, {});
  }
  throw invalid("Método no permitido", 405);
}
