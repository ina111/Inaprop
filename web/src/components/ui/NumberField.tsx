export function NumberField({
  label,
  unit = "",
  value,
  change,
  disabled = false,
}: {
  label: string;
  unit?: string;
  value: number;
  change: (n: number) => void;
  disabled?: boolean;
}) {
  return (
    <label>
      {label}
      <span className="field">
        <input
          type="number"
          aria-label={label}
          step="any"
          disabled={disabled}
          value={Number.isFinite(value) ? value : ""}
          onChange={(e) => change(e.target.valueAsNumber)}
        />
        {unit && <small>{unit}</small>}
      </span>
    </label>
  );
}
