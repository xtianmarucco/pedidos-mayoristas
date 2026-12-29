import { LinkButton } from "../shared/ui/Button";

export function NotFoundPage() {
  return (
    <div className="space-y-3 py-10 text-center">
      <h1 className="text-2xl font-semibold">Página no encontrada</h1>
      <LinkButton to="/orders/new">Ir a Nuevo pedido</LinkButton>
    </div>
  );
}
