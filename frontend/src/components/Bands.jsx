import { useEffect, useState } from "react";
import { api } from "../music/account.js";
import { ROLE_NAMES } from "../music/roles.js";
import { FREE, showDate } from "../music/plan.js";
import Plan from "./Plan.jsx";

// Bandas y sus miembros, dentro del panel de administración
export default function Bands({ users, attempt }) {
  const [bands, setBands] = useState([]);
  const [name, setName] = useState("");
  const [open, setOpen] = useState(null); // { id, view }: banda y sección abiertas
  const shows = (band, view) => open?.id === band.id && open.view === view;
  const show = (band, view) => setOpen(shows(band, view) ? null : { id: band.id, view });

  const reload = async () => setBands(await api("bands/all"));
  useEffect(() => {
    api("bands/all").then(setBands, () => {});
  }, []);

  const change = (action, done) => attempt(async () => {
    await action();
    await reload();
  }, done);

  const create = (e) => {
    e.preventDefault();
    change(async () => {
      await api("bands", "POST", { name });
      setName("");
    }, "Banda creada.");
  };
  const rename = (band) => {
    const next = window.prompt("Nombre de la banda", band.name);
    if (next?.trim()) change(() => api(`bands/${band.id}`, "PUT", { name: next }), "Banda guardada.");
  };
  const remove = (band) =>
    window.confirm(`¿Borrar "${band.name}" con todas sus canciones? No se puede deshacer.`) &&
    change(() => api(`bands/${band.id}`, "DELETE"), "Banda borrada.");
  const toggle = (band, id) => {
    const members = band.members.includes(id) ? band.members.filter((m) => m !== id) : [...band.members, id];
    change(() => api(`bands/${band.id}`, "PUT", { members }), "");
  };

  return (
    <div className="card space-y-3">
      <h2 className="title">Bandas</h2>
      <form className="flex flex-wrap gap-2" onSubmit={create}>
        <input className="field min-w-0 flex-1" placeholder="Nombre de la banda nueva" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
        <button className="btn btn-on">Crear banda</button>
      </form>
      {!bands.length && <p className="text-sm text-mute">Todavía no hay bandas.</p>}
      <ul className="space-y-2">
        {bands.map((band) => (
          <li key={band.id} className="space-y-2 rounded-2xl border border-line bg-raised/60 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="truncate font-semibold">{band.name}</div>
                <div className="text-sm text-mute">{band.members.length} miembros</div>
                <div className="text-xs">
                  {band.active ? <span className="text-mint">Plan activo hasta el {showDate(band.paidUntil)}</span>
                    : <span className="text-mute">{band.paidUntil ? `Venció el ${showDate(band.paidUntil)}` : "Plan gratis"}</span>}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button className="btn !px-3" aria-expanded={shows(band, "members")} onClick={() => show(band, "members")}>Miembros</button>
                <button className="btn !px-3" aria-expanded={shows(band, "plan")} onClick={() => show(band, "plan")}>Plan</button>
                <button className="btn !px-3" onClick={() => rename(band)}>Renombrar</button>
                <button className="btn !px-3" onClick={() => remove(band)}>Borrar</button>
              </div>
            </div>
            {shows(band, "plan") && <Plan band={band} change={change} />}
            {shows(band, "members") && !band.active && <p className="text-xs text-mute">El plan gratis admite {FREE.members} miembros, sin contar al super admin.</p>}
            {shows(band, "members") && (
              <ul className="grid gap-1 sm:grid-cols-2">
                {users.map((user) => (
                  <li key={user.id}>
                    <label className="flex cursor-pointer items-center gap-2 rounded-xl px-2 py-1.5 text-sm hover:bg-raised">
                      <input type="checkbox" className="size-4 accent-gold" checked={band.members.includes(user.id)} onChange={() => toggle(band, user.id)} />
                      <span className="min-w-0 truncate">{user.name}</span>
                      <span className="text-xs text-mute">{ROLE_NAMES[user.role]}</span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
