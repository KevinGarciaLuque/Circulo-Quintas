import { useState } from "react";
import Field from "./Field.jsx";
import { api } from "../music/account.js";
import { ROLE_NAMES, initials } from "../music/roles.js";

export default function Profile({ user, onUser, onLogout }) {
  const [name, setName] = useState(user.name);
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [notice, setNotice] = useState(null); // { text, error }

  const submit = (action, done) => async (e) => {
    e.preventDefault();
    setNotice(null);
    try {
      await action();
      setNotice({ text: done });
    } catch (error) {
      if (error.status === 401) onLogout();
      setNotice({ text: error.message, error: true });
    }
  };
  const saveName = submit(async () => onUser(await api("auth/profile", "PUT", { name })), "Perfil guardado.");
  const savePassword = submit(async () => {
    await api("auth/password", "PUT", { current, password });
    setCurrent("");
    setPassword("");
  }, "Contraseña cambiada.");

  return (
    <div className="min-h-screen">
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-xl items-center justify-between gap-2 px-4 py-3">
          <h1 className="font-display text-lg sm:text-xl">Mi perfil</h1>
          <a className="btn" href="#">Ir a la app</a>
        </div>
      </header>
      <main className="mx-auto max-w-xl space-y-4 p-3 sm:p-4">
        <div className="card flex items-center gap-3">
          <span className="grid size-14 shrink-0 place-items-center rounded-full bg-gold text-xl font-bold text-night">{initials(user.name)}</span>
          <div className="min-w-0">
            <div className="title truncate">{user.name}</div>
            <div className="truncate text-sm text-mute">{user.email}</div>
            <div className="text-sm text-gold">{ROLE_NAMES[user.role]}</div>
          </div>
        </div>
        {notice && <p className={`text-sm ${notice.error ? "text-red-400" : "text-mint"}`} role="status">{notice.text}</p>}
        <form className="card space-y-3" onSubmit={saveName}>
          <h2 className="title">Mis datos</h2>
          <Field label="Nombre" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
          <p className="text-xs text-mute">El correo y el rol los cambia el administrador.</p>
          <button className="btn btn-on">Guardar</button>
        </form>
        <form className="card space-y-3" onSubmit={savePassword}>
          <h2 className="title">Cambiar contraseña</h2>
          <Field label="Contraseña actual" type="password" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} />
          <Field label="Contraseña nueva (mínimo 8 caracteres)" type="password" autoComplete="new-password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
          <button className="btn btn-on">Cambiar</button>
        </form>
        <button className="btn w-full justify-center" onClick={onLogout}>Cerrar sesión</button>
      </main>
    </div>
  );
}
