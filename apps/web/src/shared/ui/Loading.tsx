interface LoadingProps {
  readonly label?: string;
}

export function Loading({ label = "Cargando…" }: LoadingProps) {
  return (
    <p role="status" className="py-6 text-center text-sm text-slate-500">
      {label}
    </p>
  );
}
