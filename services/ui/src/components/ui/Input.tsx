import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from "react";

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  helperText?: string;
  error?: string;
  endAdornment?: ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  (
    { label, helperText, error, endAdornment, id, className = "", ...rest },
    ref,
  ) => {
    const autoId = useId();
    const inputId = id ?? autoId;
    const errorId = error ? `${inputId}-error` : undefined;
    const helperId = helperText ? `${inputId}-helper` : undefined;
    const describedBy =
      [errorId, helperId].filter(Boolean).join(" ") || undefined;

    return (
      <div className="flex flex-col gap-1.5">
        {label && (
          <label
            htmlFor={inputId}
            className="text-13 font-medium text-ink"
          >
            {label}
          </label>
        )}
        <div className="relative flex items-center">
          <input
            ref={ref}
            id={inputId}
            aria-invalid={Boolean(error) || undefined}
            aria-describedby={describedBy}
            className={`w-full rounded-control border bg-surface px-3 py-2 text-14 text-ink placeholder:text-ink-muted transition-dossier ${
              error ? "border-nogo" : "border-line hover:border-ink-muted"
            } ${endAdornment ? "pr-10" : ""} ${className}`}
            {...rest}
          />
          {endAdornment && (
            <div className="absolute right-2 flex items-center">
              {endAdornment}
            </div>
          )}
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
  },
);

Input.displayName = "Input";
