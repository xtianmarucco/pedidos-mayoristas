import { useId, type InputHTMLAttributes, type ReactNode } from "react";

interface FieldProps {
  readonly label: string;
  /** Error shown under the control and announced as its description. */
  readonly error?: string | undefined;
  readonly children: (control: FieldControlProps) => ReactNode;
}

/** Accessibility props a `Field` hands to its control. */
export interface FieldControlProps {
  readonly id: string;
  readonly "aria-invalid"?: true;
  readonly "aria-describedby"?: string;
}

export const FIELD_CONTROL_CLASS_NAME = "w-full rounded-lg border border-slate-300 px-3 py-2";

/** A label and an optional error linked to the control rendered by `children`. */
export function Field({ label, error, children }: FieldProps) {
  const id = useId();
  const errorId = `${id}-error`;
  const control: FieldControlProps = error
    ? { id, "aria-invalid": true, "aria-describedby": errorId }
    : { id };
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">
        {label}
      </label>
      {children(control)}
      {error ? (
        <p id={errorId} className="mt-1 text-sm text-red-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}

interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "id" | "className"> {
  readonly label: string;
  readonly error?: string | undefined;
}

/** Labelled text input (the label and the error are linked to the input). */
export function TextField({ label, error, ...props }: TextFieldProps) {
  return (
    <Field label={label} error={error}>
      {(control) => <input className={FIELD_CONTROL_CLASS_NAME} {...props} {...control} />}
    </Field>
  );
}
