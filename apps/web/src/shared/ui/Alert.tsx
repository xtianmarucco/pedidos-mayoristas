import type { ReactNode } from "react";

interface AlertProps {
  readonly children: ReactNode;
  readonly action?: ReactNode;
}

/** Error message announced to assistive technology (`role="alert"`). */
export function Alert({ children, action }: AlertProps) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
    >
      <span>{children}</span>
      {action}
    </div>
  );
}
