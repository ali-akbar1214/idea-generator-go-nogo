import { useId, useState, type KeyboardEvent } from "react";
import { X } from "lucide-react";

export interface TokenInputProps {
  label: string;
  value: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
  helperText?: string;
  error?: string;
}

export function TokenInput({
  label,
  value,
  onChange,
  placeholder = "Type and press Enter",
  helperText,
  error,
}: TokenInputProps) {
  const inputId = useId();
  const [draft, setDraft] = useState("");
  const errorId = error ? `${inputId}-error` : undefined;
  const helperId = helperText ? `${inputId}-helper` : undefined;
  const describedBy = [errorId, helperId].filter(Boolean).join(" ") || undefined;

  const commitToken = (raw: string) => {
    const cleaned = raw.trim().replace(/,+$/, "").trim();
    if (!cleaned) return;
    if (!value.some((item) => item.toLowerCase() === cleaned.toLowerCase())) {
      onChange([...value, cleaned]);
    }
    setDraft("");
  };

  const removeToken = (token: string) => {
    onChange(value.filter((item) => item !== token));
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      commitToken(draft);
    } else if (e.key === "Backspace" && draft === "" && value.length > 0) {
      e.preventDefault();
      onChange(value.slice(0, -1));
    }
  };

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={inputId} className="text-13 font-medium text-ink">
        {label}
      </label>
      <div
        className={`flex flex-wrap items-center gap-1.5 rounded-control border bg-surface px-2.5 py-2 transition-dossier ${
          error ? "border-nogo" : "border-line focus-within:border-accent"
        }`}
      >
        {value.map((token) => (
          <span
            key={token}
            className="inline-flex items-center gap-1 rounded-control border border-line bg-bg px-2 py-0.5 text-12 text-ink"
          >
            <span>{token}</span>
            <button
              type="button"
              onClick={() => removeToken(token)}
              aria-label={`Remove ${token}`}
              className="rounded-control p-0.5 text-ink-muted transition-dossier hover:text-ink"
            >
              <X size={12} strokeWidth={1.5} aria-hidden="true" />
            </button>
          </span>
        ))}
        <input
          id={inputId}
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={handleKeyDown}
          onBlur={() => {
            if (draft.trim()) commitToken(draft);
          }}
          placeholder={value.length === 0 ? placeholder : ""}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={describedBy}
          className="min-w-[140px] flex-1 bg-transparent text-14 text-ink placeholder:text-ink-muted focus:outline-none"
        />
      </div>
      {helperText && !error && (
        <p id={helperId} className="text-12 text-ink-muted">
          {helperText}
        </p>
      )}
      {error && (
        <p id={errorId} role="alert" className="text-12 text-nogo">
          {error}
        </p>
      )}
    </div>
  );
}
