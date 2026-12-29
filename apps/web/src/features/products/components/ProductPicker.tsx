import { MAX_ITEM_QUANTITY, type CatalogProductResponse } from "@pedidos/shared";

import { formatMoney } from "../../../shared/format/money";
import { normalizeForSearch } from "../../../shared/format/text";
import { QuantityStepper } from "../../../shared/ui/QuantityStepper";

interface ProductPickerProps {
  readonly products: ReadonlyArray<CatalogProductResponse>;
  readonly quantities: Readonly<Record<number, number>>;
  readonly filter: string;
  readonly onFilterChange: (filter: string) => void;
  readonly onQuantityChange: (productId: number, quantity: number) => void;
}

interface CategoryGroup {
  readonly id: number;
  readonly name: string;
  readonly products: CatalogProductResponse[];
}

/** Products grouped by category (catalog order) with a quantity stepper per product. */
export function ProductPicker({
  products,
  quantities,
  filter,
  onFilterChange,
  onQuantityChange,
}: ProductPickerProps) {
  const groups = groupByCategory(products, normalizeForSearch(filter));
  return (
    <div className="space-y-4">
      <div>
        <label htmlFor="product-filter" className="mb-1 block text-sm font-medium">
          Filtrar productos
        </label>
        <input
          id="product-filter"
          type="search"
          autoComplete="off"
          placeholder="Nombre del producto"
          className="w-full rounded-lg border border-slate-300 px-3 py-2"
          value={filter}
          onChange={(event) => onFilterChange(event.currentTarget.value)}
        />
      </div>
      {groups.length === 0 ? (
        <p className="py-4 text-center text-sm text-slate-500">
          Ningún producto coincide con la búsqueda.
        </p>
      ) : null}
      {groups.map((group) => (
        <fieldset key={group.id} className="rounded-xl border border-slate-200 bg-white">
          <legend className="ml-3 px-1 text-sm font-semibold text-slate-600">{group.name}</legend>
          <ul className="divide-y divide-slate-100">
            {group.products.map((product) => (
              <ProductRow
                key={product.id}
                product={product}
                quantity={quantities[product.id] ?? 0}
                onQuantityChange={onQuantityChange}
              />
            ))}
          </ul>
        </fieldset>
      ))}
    </div>
  );
}

interface ProductRowProps {
  readonly product: CatalogProductResponse;
  readonly quantity: number;
  readonly onQuantityChange: (productId: number, quantity: number) => void;
}

function ProductRow({ product, quantity, onQuantityChange }: ProductRowProps) {
  const unpriced = product.wholesalePriceCents === null;
  return (
    <li
      className={`flex flex-wrap items-center justify-between gap-2 px-3 py-2 ${
        quantity > 0 ? "bg-sky-50" : ""
      } ${unpriced ? "opacity-60" : ""}`}
    >
      <div className="min-w-0 flex-1">
        <p className="font-medium">
          {product.code ? (
            <span className="mr-2 text-xs text-slate-500 tabular-nums">{product.code}</span>
          ) : null}
          {product.name}
        </p>
        <p className="text-sm text-slate-600 tabular-nums">
          {product.wholesalePriceCents === null
            ? "Sin precio mayorista"
            : formatMoney(product.wholesalePriceCents)}
        </p>
      </div>
      <QuantityStepper
        itemName={product.name}
        value={quantity}
        max={MAX_ITEM_QUANTITY}
        disabled={unpriced}
        onChange={(value) => onQuantityChange(product.id, value)}
      />
    </li>
  );
}

function groupByCategory(
  products: ReadonlyArray<CatalogProductResponse>,
  normalizedFilter: string,
): CategoryGroup[] {
  const groups = new Map<number, CategoryGroup>();
  for (const product of products) {
    if (normalizedFilter && !normalizeForSearch(product.name).includes(normalizedFilter)) continue;
    let group = groups.get(product.category.id);
    if (!group) {
      group = { id: product.category.id, name: product.category.name, products: [] };
      groups.set(group.id, group);
    }
    group.products.push(product);
  }
  return [...groups.values()];
}
