// Peticiones de cuentas y usuarios
export async function api(path, method = "GET", data) {
  const res = await fetch(`/api/${path}`, {
    method,
    headers: method === "GET" ? undefined : { "Content-Type": "application/json" },
    body: data && JSON.stringify(data),
  });
  const result = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(result.error ?? "No se pudo conectar con el servidor"), { status: res.status });
  return result;
}
