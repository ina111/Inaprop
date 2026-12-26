import { useState } from "react";
export function NumberField({
  label,
  unit = "",
  value,
  change,
  disabled = false,
  invalid = false,
  precision,
}: {
  label: string;
  unit?: string;
  value: number;
  change: (n: number) => void;
  disabled?: boolean;
  invalid?: boolean;
  precision?: number;
}) {
  const [editing, setEditing] = useState(false);
  const shown =
    precision && !editing ? Number(value.toPrecision(precision)) : value;
  return (
    <label>
      {label}
      <span className="field">
        <input
          type="number"
          aria-label={label}
          step="any"
          aria-invalid={invalid || !Number.isFinite(value)}
          disabled={disabled}
          value={Number.isFinite(shown) ? shown : ""}
          title={precision ? String(value) : undefined}
          onBlur={() => setEditing(false)}
          onChange={(e) => {
            if (precision) setEditing(true);
            change(e.target.valueAsNumber);
          }}
        />
        {unit && <small>{unit}</small>}
      </span>
    </label>
  );
}
