import { readFile } from "node:fs/promises";

import type { PrismaClient } from "../../src/generated/prisma/client.js";
import {
  type CustomerRow,
  mapCustomerRecords,
  mapPriceListRecords,
  parseCsv,
  type PriceListRow,
  type UnknownLocalityCode,
} from "./parse.js";
import {
  BUSINESS_PROFILE,
  LOCALITIES,
  PAYMENT_METHODS,
  PRICE_LIST,
  PRODUCT_CATEGORIES,
} from "./reference-data.js";

type Tx = Parameters<Parameters<PrismaClient["$transaction"]>[0]>[0];

export interface SeedData {
  readonly customers: ReadonlyArray<CustomerRow>;
  readonly unknownLocalityCodes: ReadonlyArray<UnknownLocalityCode>;
  readonly priceList: ReadonlyArray<PriceListRow>;
}

export interface SeedSummary {
  readonly customersCreated: number;
  readonly customersExisting: number;
  readonly products: number;
  readonly priceListItems: number;
}

/** Reads and validates the CSV files in `./data`. */
export async function loadSeedData(): Promise<SeedData> {
  const read = (file: string) => readFile(new URL(`./data/${file}`, import.meta.url), "utf8");
  const [customersCsv, priceListCsv] = await Promise.all([
    read("customers.csv"),
    read(PRICE_LIST.file),
  ]);
  const { customers, unknownLocalityCodes } = mapCustomerRecords(parseCsv(customersCsv));
  const priceList = mapPriceListRecords(parseCsv(priceListCsv));

  const unknownCategories = priceList.filter(
    (row) => !(PRODUCT_CATEGORIES as ReadonlyArray<string>).includes(row.category),
  );
  if (unknownCategories.length > 0) {
    throw new Error(`Unknown categories: ${unknownCategories.map((row) => row.category).join()}`);
  }
  return { customers, unknownLocalityCodes, priceList };
}

/**
 * Upserts all seed data in one transaction. Idempotent: rows are matched by natural keys
 * (locality name, category name, product code or else name, price list name, payment method code,
 * customer name + address, business profile id 1), so running it again creates nothing new.
 *
 * Re-runs refresh reference and price data but never touch what the app owns afterwards: the
 * business profile keeps its `nextOrderNumber`, and existing customers are left as they are
 * (only a missing locality is backfilled).
 */
export async function seedDatabase(prisma: PrismaClient, data: SeedData): Promise<SeedSummary> {
  return prisma.$transaction(
    async (tx) => {
      await seedBusinessProfile(tx);
      const localityIds = await seedLocalities(tx);
      await seedPaymentMethods(tx);
      const products = await seedPriceList(tx, data.priceList);
      const customers = await seedCustomers(tx, data.customers, localityIds);
      return { ...customers, products, priceListItems: products };
    },
    // ~200 sequential statements; the default 5 s interactive transaction timeout is too tight.
    { timeout: 60_000 },
  );
}

async function seedBusinessProfile(tx: Tx): Promise<void> {
  const { id, initialNextOrderNumber, ...staticFields } = BUSINESS_PROFILE;
  await tx.businessProfile.upsert({
    where: { id },
    create: { id, ...staticFields, nextOrderNumber: initialNextOrderNumber },
    update: staticFields,
  });
}

async function seedLocalities(tx: Tx): Promise<Map<string, number>> {
  const ids = new Map<string, number>();
  for (const { name, shortCode, postalCode } of LOCALITIES) {
    const locality = await tx.locality.upsert({
      where: { name },
      create: { name, shortCode, postalCode },
      // Never overwrite a postal code with an unknown (null) one.
      update: { shortCode, ...(postalCode === null ? {} : { postalCode }) },
    });
    ids.set(shortCode, locality.id);
  }
  return ids;
}

async function seedPaymentMethods(tx: Tx): Promise<void> {
  for (const { code, ...fields } of PAYMENT_METHODS) {
    await tx.paymentMethod.upsert({ where: { code }, create: { code, ...fields }, update: fields });
  }
}

/** Seeds categories, products and the price list; the seeded list becomes the only active one. */
async function seedPriceList(tx: Tx, rows: ReadonlyArray<PriceListRow>): Promise<number> {
  const categoryIds = new Map<string, number>();
  for (const [index, name] of PRODUCT_CATEGORIES.entries()) {
    const sortOrder = index + 1;
    const category = await tx.productCategory.upsert({
      where: { name },
      create: { name, sortOrder },
      update: { sortOrder },
    });
    categoryIds.set(name, category.id);
  }

  const { name, validFrom } = PRICE_LIST;
  const existingList = await tx.priceList.findFirst({ where: { name }, orderBy: { id: "asc" } });
  const priceList = existingList
    ? await tx.priceList.update({
        where: { id: existingList.id },
        data: { validFrom, isActive: true },
      })
    : await tx.priceList.create({ data: { name, validFrom, isActive: true } });
  await tx.priceList.updateMany({
    where: { isActive: true, id: { not: priceList.id } },
    data: { isActive: false },
  });

  for (const row of rows) {
    const categoryId = categoryIds.get(row.category);
    if (categoryId === undefined) throw new Error(`Unknown category: ${row.category}`);
    const fields = { name: row.name, categoryId, sortOrder: row.sortOrder };

    const productId = row.code
      ? (
          await tx.product.upsert({
            where: { code: row.code },
            create: { code: row.code, ...fields },
            update: fields,
          })
        ).id
      : await upsertProductByName(tx, fields);

    const prices = {
      wholesalePriceCents: row.wholesalePriceCents,
      retailPriceCents: row.retailPriceCents,
    };
    await tx.priceListItem.upsert({
      where: { priceListId_productId: { priceListId: priceList.id, productId } },
      create: { priceListId: priceList.id, productId, ...prices },
      update: prices,
    });
  }
  return rows.length;
}

async function upsertProductByName(
  tx: Tx,
  fields: { name: string; categoryId: number; sortOrder: number },
): Promise<number> {
  const existing = await tx.product.findFirst({
    where: { name: fields.name, code: null },
    orderBy: { id: "asc" },
  });
  if (existing) {
    await tx.product.update({ where: { id: existing.id }, data: fields });
    return existing.id;
  }
  return (await tx.product.create({ data: fields })).id;
}

async function seedCustomers(
  tx: Tx,
  rows: ReadonlyArray<CustomerRow>,
  localityIds: ReadonlyMap<string, number>,
): Promise<{ customersCreated: number; customersExisting: number }> {
  let customersCreated = 0;
  for (const { name, address, phone, localityCode } of rows) {
    const localityId = localityCode === null ? null : (localityIds.get(localityCode) ?? null);
    const existing = await tx.customer.findFirst({
      where: { name, address },
      select: { id: true, localityId: true },
    });
    if (existing) {
      // Backfill a locality added after the customer was seeded; never overwrite one already set.
      if (existing.localityId === null && localityId !== null) {
        await tx.customer.update({ where: { id: existing.id }, data: { localityId } });
      }
      continue;
    }
    await tx.customer.create({ data: { name, address, phone, localityId } });
    customersCreated++;
  }
  return { customersCreated, customersExisting: rows.length - customersCreated };
}
