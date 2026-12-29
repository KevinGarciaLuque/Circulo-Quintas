import { useEffect, useState } from "react";
import Field from "./Field.jsx";
import { api } from "../music/account.js";

// Quien entró por última vez: permite seguir usando la app sin internet
const KEY = "cq.user";
const remembered = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY));
  } catch {
    return null;
  }
};
const remember = (user) => {
  try {
    if (user) localStorage.setItem(KEY, JSON.stringify(user));
    else localStorage.removeItem(KEY);
  } catch {
    // En modo privado no se recuerda; habrá que entrar otra vez
  }
};

function Login({ onLogin }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      onLogin(await api("auth/login", "POST", { email, password }));
    } catch (problem) {
      setError(problem.message);
      setBusy(false);
    }
  };
  return (
    <main className="grid min-h-screen place-items-center p-4">
      <form className="card w-full max-w-sm space-y-3" onSubmit={submit}>
        <div className="text-center">
          <span className="mx-auto mb-2 grid size-12 place-items-center rounded-full border-2 border-gold font-display text-xl text-gold">5</span>
          <h1 className="font-display text-xl">Círculo de Quintas</h1>
          <p className="text-sm text-mute">Entra con tu cuenta</p>
        </div>
        <Field label="Correo" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <Field label="Contraseña" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        <button className="btn btn-on w-full justify-center" disabled={busy}>Entrar</button>
        {error && <p className="text-sm text-red-400" role="alert">{error}</p>}
        <p className="text-center text-xs text-mute">¿No tienes cuenta? Pídesela al administrador.</p>
      </form>
    </main>
  );
}

// Nada de la aplicación se muestra sin una cuenta. "children" recibe el usuario y cómo salir
export default function AccessGate({ children }) {
  const [user, setUser] = useState(undefined); // undefined: comprobando; null: sin sesión
  const enter = (next) => {
    remember(next);
    setUser(next);
  };

  useEffect(() => {
    api("auth/me").then(
      (result) => enter(result.user),
      // Sin conexión o con el servidor caído vale la última sesión de este equipo
      () => setUser(remembered())
    );
  }, []);

  const logout = async () => {
    try {
      await api("auth/logout", "POST");
    } catch (error) {
      if (error.status !== 401) {
        window.alert("Sin conexión no se puede cerrar la sesión.");
        return;
      }
    }
    enter(null);
  };

  if (user === undefined) return <p className="p-6 text-center text-mute">Cargando…</p>;
  return user ? children(user, logout, enter) : <Login onLogin={enter} />;
}
