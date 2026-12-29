import { formatMoney } from "../../../shared/format/money";

export interface OrderLineView {
  readonly key: number;
  readonly code: string | null;
  readonly name: string;
  readonly quantity: number;
  readonly unitPriceCents: number;
  readonly lineTotalCents: number;
}

interface OrderLinesTableProps {
  readonly lines: ReadonlyArray<OrderLineView>;
  readonly totalCents: number;
  readonly caption?: string;
}

/** Receipt-like table of order lines (código, detalle, cantidad, p. unitario, p. total). */
export function OrderLinesTable({ lines, totalCents, caption }: OrderLinesTableProps) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[32rem] text-sm">
        {caption ? <caption className="sr-only">{caption}</caption> : null}
        <thead>
          <tr className="border-b border-slate-200 text-left text-xs uppercase text-slate-500">
            <th scope="col" className="py-2 pr-2">
              Código
            </th>
            <th scope="col" className="py-2 pr-2">
              Detalle
            </th>
            <th scope="col" className="py-2 pr-2 text-right">
              Cantidad
            </th>
            <th scope="col" className="py-2 pr-2 text-right">
              P. unitario
            </th>
            <th scope="col" className="py-2 text-right">
              P. total
            </th>
          </tr>
        </thead>
        <tbody>
          {lines.map((line) => (
            <tr key={line.key} className="border-b border-slate-100">
              <td className="py-2 pr-2 text-slate-500">{line.code ?? "—"}</td>
              <td className="py-2 pr-2">{line.name}</td>
              <td className="py-2 pr-2 text-right tabular-nums">{line.quantity}</td>
              <td className="py-2 pr-2 text-right tabular-nums">
                {formatMoney(line.unitPriceCents)}
              </td>
              <td className="py-2 text-right tabular-nums">{formatMoney(line.lineTotalCents)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row" colSpan={4} className="pt-3 pr-2 text-right font-semibold">
              TOTAL
            </th>
            <td
              data-testid="order-total"
              className="pt-3 text-right text-base font-bold tabular-nums"
            >
              {formatMoney(totalCents)}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
