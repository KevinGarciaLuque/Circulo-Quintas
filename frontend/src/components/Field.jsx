export default function Field({ label, ...props }) {
  return (
    <label className="block space-y-1 text-sm">
      <span className="text-mute">{label}</span>
      <input className="field" {...props} />
    </label>
  );
}
