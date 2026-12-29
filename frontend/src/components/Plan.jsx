import { useEffect, useState } from "react";
import Field from "./Field.jsx";
import { api } from "../music/account.js";
import { showDate } from "../music/plan.js";

// Pagos de una banda, registrados a mano por el super admin
export default function Plan({ band, change }) {
  const [payments, setPayments] = useState([]);
  const [data, setData] = useState({ months: "1", amount: "", note: "" });
  const set = (name) => (e) => setData({ ...data, [name]: e.target.value });
  const path = `bands/${band.id}/payments`;

  // Se vuelve a leer cuando cambia la fecha del plan
  useEffect(() => {
    api(path).then(setPayments, () => {});
  }, [path, band.paidUntil]);

  const register = (e) => {
    e.preventDefault();
    if (!window.confirm(`¿Registrar ${data.months} mes(es) para "${band.name}"?`)) return;
    change(async () => {
      await api(path, "POST", data);
      setData({ months: "1", amount: "", note: "" });
    }, "Pago registrado.");
  };
  const undo = () =>
    window.confirm("¿Anular el último pago? La fecha del plan vuelve a la anterior.") &&
    change(() => api(path, "DELETE"), "Pago anulado.");

  return (
    <div className="space-y-3 border-t border-line pt-3">
      <form className="grid items-end gap-2 sm:grid-cols-[7rem_8rem_1fr_auto]" onSubmit={register}>
        <label className="block space-y-1 text-sm">
          <span className="text-mute">Meses</span>
          <select className="field" value={data.months} onChange={set("months")}>
            {[1, 3, 6, 12].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        <Field label="Monto" type="number" min="0" step="0.01" value={data.amount} onChange={set("amount")} />
        <Field label="Nota (opcional)" maxLength={160} placeholder="Transferencia, efectivo..." value={data.note} onChange={set("note")} />
        <button className="btn btn-on">Registrar pago</button>
      </form>
      {payments.length > 0 ? (
        <>
          <ul className="space-y-1 text-sm">
            {payments.map((p) => (
              <li key={p.id} className="flex flex-wrap justify-between gap-x-3 text-mute">
                <span>{new Date(p.createdAt).toLocaleDateString("es")} · {p.months} mes(es) · {p.amount.toFixed(2)}{p.note && ` · ${p.note}`}</span>
                <span>hasta {showDate(p.paidUntil)}</span>
              </li>
            ))}
          </ul>
          <button className="btn !px-3" onClick={undo}>Anular último pago</button>
        </>
      ) : <p className="text-sm text-mute">Sin pagos registrados.</p>}
    </div>
  );
}
