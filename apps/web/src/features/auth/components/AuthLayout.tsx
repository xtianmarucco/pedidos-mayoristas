import type { ReactNode } from "react";

import { Card } from "../../../shared/ui/Card";

interface AuthLayoutProps {
  readonly title: string;
  readonly description?: string;
  readonly children: ReactNode;
}

/** Centered card used by the screens shown outside the app shell (login, password change). */
export function AuthLayout({ title, description, children }: AuthLayoutProps) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 text-slate-900">
      <main className="w-full max-w-sm space-y-4">
        <p className="text-center text-lg font-bold tracking-wide text-sky-800">
          GRIDO BARRANQUERAS
        </p>
        <Card className="space-y-4">
          <div>
            <h1 className="text-2xl font-semibold">{title}</h1>
            {description ? <p className="mt-1 text-sm text-slate-600">{description}</p> : null}
          </div>
          {children}
        </Card>
      </main>
    </div>
  );
}
