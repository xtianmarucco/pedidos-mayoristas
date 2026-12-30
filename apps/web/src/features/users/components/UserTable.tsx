import type { UserResponse } from "@pedidos/shared";

import { Badge } from "../../../shared/ui/Badge";
import { Button } from "../../../shared/ui/Button";
import { ROLE_LABELS } from "../../auth/labels";

interface UserTableProps {
  readonly users: ReadonlyArray<UserResponse>;
  readonly onEdit: (user: UserResponse) => void;
  readonly onSetActive: (user: UserResponse, active: boolean) => void;
  readonly onResetPassword: (user: UserResponse) => void;
  /** Every action is disabled while one is in progress. */
  readonly busy: boolean;
}

export function UserTable({ users, onEdit, onSetActive, onResetPassword, busy }: UserTableProps) {
  if (users.length === 0) {
    return <p className="py-6 text-center text-sm text-slate-500">Todavía no hay usuarios.</p>;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[44rem] text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-left text-xs uppercase text-slate-500">
            <th scope="col" className="py-2 pr-2">
              Nombre
            </th>
            <th scope="col" className="py-2 pr-2">
              Email
            </th>
            <th scope="col" className="py-2 pr-2">
              Rol
            </th>
            <th scope="col" className="py-2 pr-2">
              Estado
            </th>
            <th scope="col" className="py-2 text-right">
              <span className="sr-only">Acciones</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {users.map((user) => (
            <tr key={user.id} className="border-b border-slate-100 align-middle">
              <td className="py-2 pr-2 font-medium">{user.name}</td>
              <td className="py-2 pr-2">{user.email}</td>
              <td className="py-2 pr-2">{ROLE_LABELS[user.role]}</td>
              <td className="py-2 pr-2">
                <span className="flex flex-wrap gap-1">
                  <Badge tone={user.active ? "success" : "neutral"}>
                    {user.active ? "Activo" : "Inactivo"}
                  </Badge>
                  {user.mustChangePassword ? <Badge tone="info">Contraseña temporal</Badge> : null}
                </span>
              </td>
              <td className="py-1 text-right whitespace-nowrap">
                <Button
                  variant="ghost"
                  className="px-2 py-1"
                  disabled={busy}
                  onClick={() => onEdit(user)}
                >
                  Editar
                </Button>
                <Button
                  variant="ghost"
                  className="px-2 py-1"
                  disabled={busy}
                  onClick={() => onResetPassword(user)}
                >
                  Restablecer contraseña
                </Button>
                <Button
                  variant="ghost"
                  className="px-2 py-1"
                  disabled={busy}
                  onClick={() => onSetActive(user, !user.active)}
                >
                  {user.active ? "Desactivar" : "Reactivar"}
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
