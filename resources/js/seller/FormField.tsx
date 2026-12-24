import { CircleAlert } from 'lucide-react';
import type { ReactNode } from 'react';

type FieldProps = { id: string; 'aria-invalid': boolean; 'aria-describedby': string | undefined };

/** A label, a field, and under it the hint and the error. `children` gets the attributes that tie them together. */
export function FormField({
  id,
  label,
  required,
  hint,
  count,
  error,
  children,
}: {
  id: string;
  label: string;
  required?: boolean;
  hint?: string;
  /** For example 12/120, at the end of the line of the label. */
  count?: string;
  error: string | undefined;
  children: (field: FieldProps) => ReactNode;
}) {
  const described = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ');
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between gap-3">
        <label htmlFor={id} id={`${id}-label`} className="font-semibold">
          {label}
          {required && <Required />}
        </label>
        {count && <span className="text-tiny text-muted-foreground">{count}</span>}
      </div>
      {children({ id, 'aria-invalid': Boolean(error), 'aria-describedby': described || undefined })}
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-small text-muted-foreground">
          {hint}
        </p>
      )}
      <FieldError id={id} error={error} />
    </div>
  );
}

export function Required() {
  return (
    <span className="text-bad">
      {' '}
      <span aria-hidden="true">*</span>
      <span className="sr-only">(bắt buộc)</span>
    </span>
  );
}

export function FieldError({ id, error }: { id: string; error: string | undefined }) {
  if (!error) return null;
  return (
    <p id={`${id}-error`} className="mt-1 flex gap-1.5 text-small text-bad">
      <CircleAlert aria-hidden="true" className="mt-0.5 size-4.5 shrink-0" /> {error}
    </p>
  );
}
