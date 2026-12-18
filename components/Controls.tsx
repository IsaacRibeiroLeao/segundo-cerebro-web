/** Each option is a native toggle button. The active value stays in the parent. */
export function ChoiceGroup<T extends string | boolean>({
  label, options, value, onChange,
}: {
  label: string;
  options: readonly (readonly [T, string])[];
  value: T;
  onChange: (next: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="switcher">
      {options.map(([id, text]) => (
        <button key={String(id)} type="button" className="segment"
          aria-pressed={id === value} onClick={() => onChange(id)}>
          {text}
        </button>
      ))}
    </div>
  );
}

/** Zero quota is unavailable, not an indeterminate loading state. */
export function Progress({ label, value, max }: { label: string; value: number; max: number }) {
  if (max <= 0) return <div className="meter" aria-hidden="true" />;
  return <progress className="meter" aria-label={label} max={max} value={Math.min(max, Math.max(0, value))} />;
}
