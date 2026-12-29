import { useEffect, useState } from "react";

const ROLE_NAMES = { superadmin: "Super admin", director: "Director", musico: "Músico" };
const EMPTY = { id: null, name: "", email: "", role: "musico", active: true, password: "" };

async function api(path, method = "GET", data) {
  const res = await fetch(`/api/${path}`, {
    method,
    headers: method === "GET" ? undefined : { "Content-Type": "application/json" },
    body: data && JSON.stringify(data),
  });
  const result = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(result.error ?? "No se pudo conectar con el servidor"), { status: res.status });
  return result;
}

const date = (value) => (value ? new Date(value).toLocaleDateString("es", { day: "2-digit", month: "short", year: "numeric" }) : "nunca");

function Field({ label, ...props }) {
  return (
    <label className="block space-y-1 text-sm">
      <span className="text-mute">{label}</span>
      <input className="field" {...props} />
    </label>
  );
}

function Login({ onLogin, error }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  return (
    <form className="card mx-auto w-full max-w-sm space-y-3" onSubmit={(e) => { e.preventDefault(); onLogin({ email, password }); }}>
      <h2 className="title">Iniciar sesión</h2>
      <Field label="Correo" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
      <Field label="Contraseña" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
      <button className="btn btn-on w-full justify-center">Entrar</button>
      {error && <p className="text-sm text-red-400" role="alert">{error}</p>}
    </form>
  );
}

function UserForm({ user, isMe, onSave, onCancel }) {
  const [data, setData] = useState(user);
  const set = (name) => (e) => setData({ ...data, [name]: e.target.value });
  return (
    <form className="card space-y-3" onSubmit={(e) => { e.preventDefault(); onSave(data); }}>
      <h2 className="title">{data.id ? "Editar usuario" : "Nuevo usuario"}</h2>
      <Field label="Nombre" required maxLength={80} value={data.name} onChange={set("name")} />
      <Field label="Correo" type="email" required maxLength={160} value={data.email} onChange={set("email")} />
      <label className="block space-y-1 text-sm">
        <span className="text-mute">Rol</span>
        <select className="field" value={data.role} disabled={isMe} onChange={set("role")}>
          {Object.entries(ROLE_NAMES).map(([id, name]) => (
            <option key={id} value={id}>{name}</option>
          ))}
        </select>
      </label>
      <Field label={data.id ? "Contraseña nueva (vacía para no cambiarla)" : "Contraseña (mínimo 8 caracteres)"} type="password" autoComplete="new-password" minLength={8} required={!data.id} value={data.password} onChange={set("password")} />
      <div className="flex flex-wrap gap-2">
        <button className="btn btn-on">Guardar</button>
        <button type="button" className="btn" onClick={onCancel}>Cancelar</button>
      </div>
    </form>
  );
}

function PasswordForm({ onSave, onCancel }) {
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  return (
    <form className="card space-y-3" onSubmit={(e) => { e.preventDefault(); onSave({ current, password }); }}>
      <h2 className="title">Cambiar mi contraseña</h2>
      <Field label="Contraseña actual" type="password" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} />
      <Field label="Contraseña nueva" type="password" autoComplete="new-password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
      <div className="flex flex-wrap gap-2">
        <button className="btn btn-on">Cambiar</button>
        <button type="button" className="btn" onClick={onCancel}>Cancelar</button>
      </div>
    </form>
  );
}

export default function AdminPanel() {
  const [me, setMe] = useState(undefined); // undefined: comprobando; null: sin sesión
  const [users, setUsers] = useState([]);
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState(null);
  const [changing, setChanging] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const admin = me?.role === "superadmin";

  // Ejecuta una acción mostrando su error; si la sesión venció, vuelve a la entrada
  const attempt = async (action, done = "") => {
    setError("");
    setMessage("");
    try {
      await action();
      setMessage(done);
    } catch (e) {
      if (e.status === 401) setMe(null);
      setError(e.message);
    }
  };
  const reload = async () => setUsers(await api("users"));

  useEffect(() => {
    api("auth/me").then(({ user }) => setMe(user), (e) => {
      setError(e.message);
      setMe(null);
    });
  }, []);

  useEffect(() => {
    if (admin) api("users").then(setUsers, (e) => setError(e.message));
  }, [admin]);

  const login = (data) => attempt(async () => setMe(await api("auth/login", "POST", data)));
  const logout = () => attempt(async () => {
    await api("auth/logout", "POST");
    setMe(null);
    setUsers([]);
    setEditing(null);
    setChanging(false);
  });
  const save = (data) => attempt(async () => {
    const { id, name, email, role, password } = data;
    await api(id ? `users/${id}` : "users", id ? "PUT" : "POST", { name, email, role, ...(password && { password }) });
    setEditing(null);
    await reload();
  }, "Usuario guardado.");
  const toggle = (user) => attempt(async () => {
    await api(`users/${user.id}`, "PUT", { active: !user.active });
    await reload();
  });
  const remove = (user) => window.confirm(`¿Borrar la cuenta de ${user.name}? No se puede deshacer.`) && attempt(async () => {
    await api(`users/${user.id}`, "DELETE");
    await reload();
  }, "Usuario borrado.");

  const found = users.filter((u) => `${u.name} ${u.email}`.toLowerCase().includes(search.trim().toLowerCase()));

  return (
    <div className="min-h-screen">
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-3">
          <h1 className="font-display text-lg sm:text-xl">Administración</h1>
          <div className="flex flex-wrap gap-2">
            <a className="btn" href="#">Ir a la app</a>
            {me && <button className="btn" onClick={() => { setChanging(true); setEditing(null); }}>Mi contraseña</button>}
            {me && <button className="btn" onClick={logout}>Salir</button>}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-4 p-3 sm:p-4">
        {me === undefined && <p className="text-center text-mute">Comprobando la sesión…</p>}
        {me === null && <Login onLogin={login} error={error} />}
        {me && (
          <>
            <p className="text-sm text-mute">{me.name} · {ROLE_NAMES[me.role]}</p>
            {error && <p className="text-sm text-red-400" role="alert">{error}</p>}
            {message && <p className="text-sm text-mint" role="status">{message}</p>}
            {changing && (
              <PasswordForm
                onCancel={() => setChanging(false)}
                onSave={(data) => attempt(async () => {
                  await api("auth/password", "PUT", data);
                  setChanging(false);
                }, "Contraseña cambiada.")}
              />
            )}
            {editing && <UserForm key={editing.id ?? "new"} user={editing} isMe={editing.id === me.id} onSave={save} onCancel={() => setEditing(null)} />}
            {!admin && !changing && <p className="card text-mute">Tu cuenta no administra usuarios.</p>}
            {admin && (
              <div className="card space-y-3">
                <div className="grid grid-cols-3 gap-2 text-center">
                  {[["Usuarios", users.length], ["Activos", users.filter((u) => u.active).length], ["Directores", users.filter((u) => u.role === "director").length]].map(([label, total]) => (
                    <div key={label} className="rounded-2xl border border-line bg-raised/60 p-3">
                      <div className="title text-gold">{total}</div>
                      <div className="text-xs text-mute">{label}</div>
                    </div>
                  ))}
                </div>
                <div className="flex flex-wrap gap-2">
                  <input className="field min-w-0 flex-1" type="search" placeholder="Buscar por nombre o correo" value={search} onChange={(e) => setSearch(e.target.value)} />
                  <button className="btn btn-on" onClick={() => { setEditing(EMPTY); setChanging(false); }}>Nuevo usuario</button>
                </div>
                <ul className="space-y-2">
                  {found.map((user) => (
                    <li key={user.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line bg-raised/60 p-3">
                      <div className="min-w-0 max-w-full">
                        <div className="truncate font-semibold">{user.name}</div>
                        <div className="truncate text-sm text-mute">{user.email}</div>
                        <div className="text-xs text-mute">
                          <span className="text-gold">{ROLE_NAMES[user.role]}</span> · {user.active ? "Activo" : <span className="text-red-400">Desactivado</span>} · Último acceso: {date(user.lastLogin)}
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button className="btn !px-3" onClick={() => { setEditing({ ...user, password: "" }); setChanging(false); window.scrollTo(0, 0); }}>Editar</button>
                        {user.id !== me.id && <button className="btn !px-3" onClick={() => toggle(user)}>{user.active ? "Desactivar" : "Activar"}</button>}
                        {user.id !== me.id && <button className="btn !px-3" onClick={() => remove(user)}>Borrar</button>}
                      </div>
                    </li>
                  ))}
                </ul>
                {!found.length && <p className="text-sm text-mute">No hay usuarios con esa búsqueda.</p>}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
