// Sirve la aplicación compilada y las salas de ensayo en vivo
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer } from "node:http";
import { networkInterfaces } from "node:os";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { adminApi, currentUser, firstAdmin } from "./admin.js";
import { bandApi, canEdit, openBands } from "./bands.js";
import { openStore } from "./db.js";
import { openUsers } from "./users.js";
import { applyChange, hashKey, newId, newKey, newRoom, sameKey } from "./rooms.js";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const DIST = resolve(ROOT, "dist");
const PORT = Number(process.env.PORT) || 3000;
const MAX_BODY = 2_000_000;
const MAX_ROOMS = 2000;
const ROOMS_PER_HOUR = 20;
const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json", ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml",
  ".png": "image/png", ".mp3": "audio/mpeg", ".txt": "text/plain; charset=utf-8",
};

try {
  process.loadEnvFile(join(ROOT, ".env.local"));
} catch {
  // En producción las variables las pone el servidor
}

// Sin base de datos la aplicación funciona igual; solo falta el ensayo en vivo
let store = null;
let users = null;
let bands = null;
if (process.env.MYSQL_URL) {
  try {
    store = await openStore(process.env.MYSQL_URL);
    await store.clean();
    setInterval(() => store.clean().catch((e) => console.error(e.message)), 86_400_000).unref();
    console.log("Base de datos conectada");
    users = await openUsers(store.pool);
    bands = await openBands(store.pool);
    await firstAdmin(users, process.env).catch((error) => console.error(`No se creó el super admin: ${error.message}`));
  } catch (error) {
    console.error(`No se pudo conectar con MySQL: ${error.message}`);
  }
} else console.warn("Falta MYSQL_URL: el ensayo en vivo está desactivado");

const rooms = new Map(); // salas en memoria, respaldadas en MySQL
const viewers = new Map(); // conexiones abiertas por sala
const created = new Map(); // control de abuso al crear salas

async function findRoom(id) {
  if (rooms.has(id)) return rooms.get(id);
  const room = await store.read(id);
  if (room) rooms.set(id, room);
  return room;
}

const event = (name, data) => `event: ${name}\ndata: ${JSON.stringify(data)}\n\n`;
const broadcast = (id, message) => viewers.get(id)?.forEach((res) => res.write(message));

function send(res, status, data) {
  res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  res.end(JSON.stringify(data));
}

async function body(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw Object.assign(new Error("Demasiado grande"), { status: 413 });
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString());
  } catch {
    throw Object.assign(new Error("Datos no válidos"), { status: 400 });
  }
}

// En local, la dirección que sí pueden abrir los demás equipos de la red
function lanAddress(req) {
  if (!/^(localhost|127\.0\.0\.1)(:|$)/.test(req.headers.host ?? "")) return null;
  // Se descartan los adaptadores de máquinas virtuales, que el celular no puede alcanzar
  const found = Object.entries(networkInterfaces())
    .filter(([name]) => !/virtual|vethernet|vmware|vbox/i.test(name))
    .flatMap(([, list]) => list)
    .find((n) => n.family === "IPv4" && !n.internal && /^(192\.168|10\.)/.test(n.address) && !/^(0a:00:27|00:50:56|00:0c:29)/i.test(n.mac));
  return found ? `http://${found.address}:${PORT}` : null;
}

const clientIp = (req) => String(req.headers["x-forwarded-for"] ?? req.socket.remoteAddress).split(",").pop().trim();

function tooMany(req) {
  const ip = clientIp(req);
  const hour = Date.now() - 3_600_000;
  const recent = (created.get(ip) ?? []).filter((t) => t > hour);
  if (recent.length >= ROOMS_PER_HOUR) return true;
  created.set(ip, [...recent, Date.now()]);
  return false;
}

async function api(req, res, path) {
  if (/^\/api\/(auth|users)(\/|$)/.test(path)) {
    if (!users) return send(res, 503, { error: "Las cuentas no están disponibles sin base de datos" });
    return adminApi(req, res, path, { users, send, body, ip: clientIp(req) });
  }
  if (/^\/api\/bands(\/|$)/.test(path)) {
    if (!bands) return send(res, 503, { error: "Las bandas no están disponibles sin base de datos" });
    const me = await currentUser(users, req);
    if (!me) return send(res, 401, { error: "Inicia sesión" });
    return bandApi(req, res, path, { bands, me, send, body });
  }
  if (!store || !users) return send(res, 503, { error: "El ensayo en vivo no está disponible" });
  // Las salas son solo para usuarios registrados
  const me = await currentUser(users, req);
  if (!me) return send(res, 401, { error: "Inicia sesión" });

  if (path === "/api/rooms" && req.method === "POST") {
    if (!canEdit(me)) return send(res, 403, { error: "Solo el director inicia ensayos" });
    if (tooMany(req) || (await store.count()) >= MAX_ROOMS) return send(res, 429, { error: "Demasiadas salas, intenta más tarde" });
    const data = await body(req);
    // El ensayo en vivo es parte del plan pagado de la banda
    const bandId = Number(data.band) || 0;
    if (me.role !== "superadmin" && !(bandId && (await bands.isMember(bandId, me.id)) && (await bands.active(bandId)))) {
      return send(res, 402, { error: "El ensayo en vivo es parte del plan pagado de la banda" });
    }
    const room = newRoom(data.songs);
    const id = newId();
    const key = newKey();
    room.keyHash = hashKey(key);
    await store.create(id, room.keyHash, room);
    rooms.set(id, room);
    return send(res, 201, { id, key, lan: lanAddress(req) });
  }

  const [, id, events] = path.match(/^\/api\/rooms\/([\w-]{1,16})(\/events)?$/) ?? [];
  const room = id && (await findRoom(id));
  if (!room) return send(res, 404, { error: "La sala no existe o ya terminó" });

  if (events && req.method === "GET") {
    res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", "X-Accel-Buffering": "no" });
    res.write(event("songs", room.songs) + event("live", room.live));
    const list = viewers.get(id) ?? new Set();
    viewers.set(id, list.add(res));
    req.on("close", () => {
      list.delete(res);
      if (!list.size) viewers.delete(id);
    });
    return;
  }

  // Lo demás solo lo puede hacer quien creó la sala
  if (!sameKey(req.headers["x-leader-key"], room.keyHash)) return send(res, 403, { error: "Solo el director puede cambiar la sala" });

  if (req.method === "PUT") {
    const change = await body(req);
    const current = rooms.get(id) ?? room;
    const next = applyChange(current, change);
    rooms.set(id, next);
    if (change.songs) broadcast(id, event("songs", next.songs));
    broadcast(id, event("live", next.live));
    await store.update(id, { live: next.live, songs: change.songs && next.songs });
    return send(res, 200, { viewers: viewers.get(id)?.size ?? 0 });
  }

  if (req.method === "DELETE") {
    await store.remove(id);
    rooms.delete(id);
    broadcast(id, event("end", null));
    viewers.get(id)?.forEach((viewer) => viewer.end());
    viewers.delete(id);
    return send(res, 200, {});
  }
  return send(res, 405, { error: "Método no permitido" });
}

async function file(req, res, path) {
  let target = resolve(DIST, `.${path}`);
  if (target !== DIST && !target.startsWith(DIST + sep)) return send(res, 404, { error: "No encontrado" });
  let info = await stat(target).catch(() => null);
  if (!info?.isFile()) {
    // Una ruta sin extensión es la propia aplicación
    if (extname(path)) return send(res, 404, { error: "No encontrado" });
    target = join(DIST, "index.html");
    info = await stat(target).catch(() => null);
    if (!info) return send(res, 404, { error: "Falta compilar la aplicación (npm run build)" });
  }
  res.writeHead(200, {
    "Content-Type": TYPES[extname(target)] ?? "application/octet-stream",
    "Content-Length": info.size,
    "Cache-Control": path.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "no-cache",
  });
  createReadStream(target).pipe(res);
}

createServer(async (req, res) => {
  try {
    const path = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    if (path.startsWith("/api/")) await api(req, res, path);
    else await file(req, res, path);
  } catch (error) {
    const status = error.status ?? (error instanceof URIError || error.message === "La lista está vacía" ? 400 : 500);
    if (status === 500) console.error(error);
    if (!res.headersSent) send(res, status, { error: status === 500 ? "Error del servidor" : error.message });
    else res.end();
  }
}).listen(PORT, () => console.log(`Servidor en http://localhost:${PORT}`));

// Un comentario periódico evita que los intermediarios corten las conexiones quietas
setInterval(() => viewers.forEach((list) => list.forEach((res) => res.write(": sigo\n\n"))), 25_000).unref();
