type Props<T extends string | number> = {
  label: string;
  name: string;
  options: readonly T[];
  value: T;
  readOnly: boolean;
  busy: boolean;
  unavailable?: (option: T) => boolean;
  format?: (option: T) => string;
  onChange: (option: T) => void;
};

/** Native radio behavior for hosts; the same full-contrast choices as text for guests. */
export function LobbySettingChoices<T extends string | number>({
  label,
  name,
  options,
  value,
  readOnly,
  busy,
  unavailable,
  format = String,
  onChange,
}: Props<T>) {
  return (
    <fieldset className="lobby-setting">
      <legend>{label}</legend>
      <div className="lobby-choices">
        {options.map((option) =>
          readOnly ? (
            <span
              key={option}
              className="lobby-choice"
              data-selected={option === value}
            >
              {format(option)}
              {option === value && <span className="sr-only"> (selected)</span>}
            </span>
          ) : (
            <label key={option} className="lobby-choice">
              <input
                type="radio"
                name={name}
                value={option}
                checked={option === value}
                disabled={unavailable?.(option)}
                aria-disabled={busy || undefined}
                onChange={() => {
                  if (!busy) onChange(option);
                }}
              />
              <span>{format(option)}</span>
            </label>
          ),
        )}
      </div>
    </fieldset>
  );
}
