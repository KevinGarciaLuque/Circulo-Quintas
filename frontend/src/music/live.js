// Comunicación con las salas de ensayo en vivo
async function request(path, options) {
  const res = await fetch(path, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error ?? "No se pudo conectar con el servidor"), { status: res.status });
  return data;
}

const headers = (key) => ({ "Content-Type": "application/json", ...(key && { "x-leader-key": key }) });

export const createRoom = (songs, band) => request("/api/rooms", { method: "POST", headers: headers(), body: JSON.stringify({ songs, band }) });

export const endRoom = ({ id, key }) => request(`/api/rooms/${id}`, { method: "DELETE", headers: headers(key) });

// Envía los cambios de uno en uno; mientras hay un envío, los nuevos se juntan
export function publisher({ id, key }, onLost) {
  let pending = null;
  let busy = false;
  const flush = async () => {
    if (busy || !pending) return;
    busy = true;
    const change = pending;
    pending = null;
    let wait = 0;
    try {
      await request(`/api/rooms/${id}`, { method: "PUT", headers: headers(key), body: JSON.stringify(change) });
    } catch (error) {
      if (error.status === 404 || error.status === 403) onLost();
      else {
        pending = { ...change, ...pending };
        wait = 2000; // sin conexión: reintentar
      }
    }
    setTimeout(() => {
      busy = false;
      flush();
    }, wait);
  };
  return (change) => {
    pending = { ...pending, ...change };
    flush();
  };
}
