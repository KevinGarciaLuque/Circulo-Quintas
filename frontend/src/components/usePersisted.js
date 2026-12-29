import { useEffect, useState } from "react";

// Estado que se conserva en este equipo
export default function usePersisted(name, initial) {
  const [value, setValue] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(name)) ?? initial;
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(name, JSON.stringify(value));
    } catch {
      // Sin espacio o en modo privado: la app sigue funcionando sin guardar
    }
  }, [name, value]);
  return [value, setValue];
}
