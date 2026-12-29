/**
 * Pure parsing and mapping for the seed data files: CSV text -> typed rows. No database access,
 * so everything here is unit tested without PostgreSQL.
 */

import { LOCALITIES, type LocalityCode } from "./reference-data.js";

export type CsvRecord = Readonly<Record<string, string>>;

/**
 * Parses RFC 4180 style CSV (comma separator, `"` quoting with `""` escapes, LF or CRLF line
 * endings) into records keyed by the header row. Blank lines are ignored.
 */
export function parseCsv(text: string): CsvRecord[] {
  const rows = splitCsvRows(text);
  const header = rows.shift();
  if (!header) return [];

  return rows.map(({ cells, line }) => {
    if (cells.length !== header.cells.length) {
      throw new Error(
        `CSV line ${line}: expected ${header.cells.length} columns, got ${cells.length}`,
      );
    }
    return Object.fromEntries(header.cells.map((name, index) => [name, cells[index] ?? ""]));
  });
}

interface CsvRow {
  readonly cells: string[];
  /** 1-based line where the row starts, for error messages. */
  readonly line: number;
}

function splitCsvRows(text: string): CsvRow[] {
  const rows: CsvRow[] = [];
  let cells: string[] = [];
  let cell = "";
  let inQuotes = false;
  let line = 1;
  let rowLine = 1;

  const endRow = () => {
    cells.push(cell);
    // A line with a single empty cell is a blank line, not a record.
    if (cells.length > 1 || cells[0] !== "") rows.push({ cells, line: rowLine });
    cells = [];
    cell = "";
  };

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (inQuotes) {
      if (char === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        if (char === "\n") line++;
        cell += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      cells.push(cell);
      cell = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") i++;
      endRow();
      line++;
      rowLine = line;
    } else {
      cell += char;
    }
  }
  if (inQuotes) throw new Error(`CSV line ${rowLine}: unterminated quoted field`);
  if (cell !== "" || cells.length > 0) endRow();
  return rows;
}

// Argentine number format: "." groups thousands, "," starts up to two decimals. Plain digits are
// accepted too ("14190").
const PESOS_PATTERN = /^(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?$/;

/**
 * Converts a peso amount as printed on the price list ("14.190", "8.250,00", "$ 451,00", "14190")
 * to integer cents. An empty cell or the list's "$ -" placeholder means "no price" and returns
 * null. Anything else throws.
 */
export function parsePesosToCents(raw: string): number | null {
  const value = raw.replace("$", "").trim();
  if (value === "" || value === "-") return null;

  const match = PESOS_PATTERN.exec(value);
  if (!match) throw new Error(`Invalid price: ${JSON.stringify(raw)}`);

  const pesos = Number((match[1] ?? "").replaceAll(".", ""));
  const cents = Number((match[2] ?? "").padEnd(2, "0"));
  const total = pesos * 100 + cents;
  if (!Number.isSafeInteger(total)) throw new Error(`Invalid price: ${JSON.stringify(raw)}`);
  return total;
}

const KNOWN_LOCALITY_CODES = new Set<string>(LOCALITIES.map((locality) => locality.shortCode));

/** Maps a spreadsheet city code (BQRAS, RCIA, VILELAS, MBELEN) to a known locality code, else null. */
export function resolveLocalityCode(code: string): LocalityCode | null {
  const normalized = code.trim().toUpperCase();
  return KNOWN_LOCALITY_CODES.has(normalized) ? (normalized as LocalityCode) : null;
}

export interface CustomerRow {
  readonly name: string;
  readonly address: string | null;
  readonly phone: string | null;
  readonly localityCode: LocalityCode | null;
}

export interface UnknownLocalityCode {
  readonly name: string;
  readonly code: string;
}

/** Maps `customers.csv` records (name,address,phone,localityCode) to customer rows. */
export function mapCustomerRecords(records: ReadonlyArray<CsvRecord>): {
  customers: CustomerRow[];
  unknownLocalityCodes: UnknownLocalityCode[];
} {
  const unknownLocalityCodes: UnknownLocalityCode[] = [];
  const customers = records.map((record, index): CustomerRow => {
    const name = field(record, "name");
    if (name === "") throw new Error(`Customer row ${index + 1}: name is required`);
    const rawCode = field(record, "localityCode");
    const localityCode = resolveLocalityCode(rawCode);
    if (rawCode !== "" && localityCode === null) unknownLocalityCodes.push({ name, code: rawCode });
    return {
      name,
      address: optional(field(record, "address")),
      phone: optional(field(record, "phone")),
      localityCode,
    };
  });
  return { customers, unknownLocalityCodes };
}

export interface PriceListRow {
  readonly category: string;
  readonly sortOrder: number;
  readonly code: string | null;
  readonly name: string;
  readonly wholesalePriceCents: number | null;
  readonly retailPriceCents: number | null;
}

/**
 * Maps price list records (category,sortOrder,code,name,wholesalePrice,retailPrice; prices in
 * pesos) to rows with prices in cents.
 */
export function mapPriceListRecords(records: ReadonlyArray<CsvRecord>): PriceListRow[] {
  return records.map((record, index): PriceListRow => {
    const name = field(record, "name");
    const category = field(record, "category");
    if (name === "" || category === "") {
      throw new Error(`Price list row ${index + 1}: name and category are required`);
    }
    const sortOrder = Number(field(record, "sortOrder"));
    if (!Number.isSafeInteger(sortOrder)) {
      throw new Error(`Price list row ${index + 1}: sortOrder must be an integer`);
    }
    return {
      category,
      sortOrder,
      code: optional(field(record, "code")),
      name,
      wholesalePriceCents: parsePesosToCents(field(record, "wholesalePrice")),
      retailPriceCents: parsePesosToCents(field(record, "retailPrice")),
    };
  });
}

function field(record: CsvRecord, name: string): string {
  return (record[name] ?? "").trim();
}

function optional(value: string): string | null {
  return value === "" ? null : value;
}
