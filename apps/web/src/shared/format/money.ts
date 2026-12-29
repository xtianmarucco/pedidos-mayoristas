const CENTS_PER_PESO = 100;

const pesos = new Intl.NumberFormat("es-AR", {
  style: "currency",
  currency: "ARS",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * Formats integer cents as Argentine pesos the way the paper receipt prints them:
 * `43290000` -> `"$432.900,00"`. The es-AR locale puts a non-breaking space after the `$`; it is
 * dropped so amounts match the receipt.
 */
export function formatMoney(cents: number): string {
  return pesos
    .formatToParts(cents / CENTS_PER_PESO)
    .filter((part) => part.type !== "literal" || part.value.trim() !== "")
    .map((part) => part.value)
    .join("");
}
