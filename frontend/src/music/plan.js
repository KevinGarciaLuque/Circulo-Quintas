// Reglas del plan de cada banda. Las usan el servidor y la aplicación

// Lo que admite una banda sin plan pagado
export const FREE = { songs: 10, members: 3 };

// Se cuenta con 12 horas de retraso para que el último día pagado dure completo en América
export const today = (now = Date.now()) => new Date(now - 12 * 3_600_000).toISOString().slice(0, 10);

export const isActive = (paidUntil, day = today()) => Boolean(paidUntil) && paidUntil >= day;

export function addMonths(date, months) {
  const [year, month, day] = date.split("-").map(Number);
  const last = new Date(Date.UTC(year, month - 1 + months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month - 1 + months, Math.min(day, last))).toISOString().slice(0, 10);
}

// Un pago anticipado se suma a lo que queda; uno atrasado cuenta desde hoy
export const extend = (paidUntil, months, day = today()) => addMonths(isActive(paidUntil, day) ? paidUntil : day, months);

export const showDate = (date) => date.split("-").reverse().join("/");

// Sin plan se puede seguir usando y quitando lo que ya había, pero no pasar del límite
export function fits(limit, current, next) {
  const before = new Set(current);
  return new Set(next).size <= limit || next.every((id) => before.has(id));
}
