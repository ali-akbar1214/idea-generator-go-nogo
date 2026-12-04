import { forwardRef, useId, type SelectHTMLAttributes } from "react";

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  ({ label, error, id, className = "", children, ...rest }, ref) => {
    const autoId = useId();
    const selectId = id ?? autoId;
    const errorId = error ? `${selectId}-error` : undefined;

    return (
      <div className="flex flex-col gap-1.5">
        {label && (
          <label htmlFor={selectId} className="text-13 font-medium text-ink">
            {label}
          </label>
        )}
        <select
          ref={ref}
          id={selectId}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={errorId}
          className={`rounded-control border bg-surface px-2.5 py-2 text-14 text-ink transition-dossier ${
            error ? "border-nogo" : "border-line hover:border-ink-muted"
          } ${className}`}
          {...rest}
        >
          {children}
        </select>
        {error && (
          <p id={errorId} role="alert" className="text-12 text-nogo">
            {error}
          </p>
        )}
      </div>
    );
  },
);

Select.displayName = "Select";
