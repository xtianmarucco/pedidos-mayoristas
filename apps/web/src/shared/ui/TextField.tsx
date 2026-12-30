import { useId, type InputHTMLAttributes } from "react";

interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "id" | "className"> {
  readonly label: string;
}

/** Labelled text input (the label is linked to the input for assistive technology). */
export function TextField({ label, ...props }: TextFieldProps) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">
        {label}
      </label>
      <input id={id} className="w-full rounded-lg border border-slate-300 px-3 py-2" {...props} />
    </div>
  );
}
