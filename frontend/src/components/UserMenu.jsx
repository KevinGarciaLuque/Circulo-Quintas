import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ROLE_NAMES, initials } from "../music/roles.js";
import { canPrompt, install, needsSteps, subscribe } from "../music/install.js";
import { isNative } from "../music/native.js";

const item = "block w-full rounded-xl px-3 py-2.5 text-left text-sm hover:bg-raised";

export default function UserMenu({ user, onLogout }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  const installable = useSyncExternalStore(subscribe, canPrompt);
  const [steps, setSteps] = useState(false);

  // Se cierra al tocar fuera o con Escape
  useEffect(() => {
    if (!open) return;
    const onPointer = (e) => !box.current.contains(e.target) && setOpen(false);
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={box} className="relative shrink-0">
      <button className="flex cursor-pointer items-center gap-2 rounded-full border border-line bg-raised/60 p-1 xl:pr-3" aria-expanded={open} aria-label={`Menú de ${user.name}`} onClick={() => setOpen(!open)}>
        <span className="grid size-8 place-items-center rounded-full bg-gold text-sm font-bold text-night">{initials(user.name)}</span>
        <span className="hidden max-w-40 text-left leading-tight xl:block">
          <span className="block truncate text-sm font-semibold">{user.name}</span>
          <span className="block text-[10px] uppercase tracking-wide text-mute">{ROLE_NAMES[user.role]}</span>
        </span>
        <span aria-hidden="true" className="hidden text-xs text-mute xl:inline">▾</span>
      </button>
      {open && (
        <div data-closable className="absolute right-0 z-30 mt-2 w-60 rounded-2xl border border-line bg-panel p-2 shadow-2xl">
          <div className="border-b border-line px-3 pb-2">
            <div className="truncate font-semibold">{user.name}</div>
            <div className="truncate text-xs text-mute">{user.email}</div>
            <div className="text-xs text-gold">{ROLE_NAMES[user.role]}</div>
          </div>
          <a className={item} href="#perfil">Mi perfil</a>
          {user.role === "superadmin" && <a className={item} href="#admin">Administración</a>}
          {!isNative && installable && <button className={item} onClick={install}>Instalar en este equipo</button>}
          {!isNative && !installable && needsSteps() && (
            <>
              <button className={item} aria-expanded={steps} onClick={() => setSteps(!steps)}>Instalar en el iPhone</button>
              {steps && <p className="px-3 pb-2 text-xs text-mute">En Safari toca Compartir y luego «Añadir a pantalla de inicio».</p>}
            </>
          )}
          <button className={`${item} cursor-pointer text-red-400`} onClick={onLogout}>Cerrar sesión</button>
        </div>
      )}
    </div>
  );
}
