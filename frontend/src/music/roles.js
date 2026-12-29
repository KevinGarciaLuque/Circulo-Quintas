export const ROLE_NAMES = { superadmin: "Super admin", director: "Director", musico: "Músico" };

// "Ana María Pérez" -> "AM"
export const initials = (name) => name.trim().split(/\s+/).slice(0, 2).map((word) => word[0]).join("").toUpperCase();
