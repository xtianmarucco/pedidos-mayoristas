import { useId, useState } from "react";

import { Button } from "../../../shared/ui/Button";

interface TemporaryPasswordNoticeProps {
  readonly userName: string;
  readonly password: string;
  /** Hides the password for good: the API never answers it again. */
  readonly onDone: () => void;
}

type CopyState = "idle" | "copied" | "failed";

/** Shows a temporary password once, with a copy action, until the admin closes it. */
export function TemporaryPasswordNotice({
  userName,
  password,
  onDone,
}: TemporaryPasswordNoticeProps) {
  const [copy, setCopy] = useState<CopyState>("idle");
  const titleId = useId();

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(password);
      setCopy("copied");
    } catch {
      setCopy("failed");
    }
  }

  return (
    <section
      aria-labelledby={titleId}
      className="space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm"
    >
      <h2 id={titleId} className="text-base font-semibold">
        Contraseña temporal
      </h2>
      <p>
        Pasale esta contraseña a <strong>{userName}</strong>. Se muestra una sola vez; al ingresar
        va a tener que cambiarla.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <code className="rounded-lg border border-amber-300 bg-white px-3 py-2 font-mono text-base select-all">
          {password}
        </code>
        <Button variant="secondary" onClick={() => void handleCopy()}>
          Copiar
        </Button>
        {copy === "copied" ? <span className="text-emerald-700">Copiada</span> : null}
        {copy === "failed" ? (
          <span className="text-red-700">No se pudo copiar. Seleccionala y copiala a mano.</span>
        ) : null}
      </div>
      <div className="flex justify-end">
        <Button onClick={onDone}>Listo</Button>
      </div>
    </section>
  );
}
