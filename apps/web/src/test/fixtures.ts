import type {
  AuthUserResponse,
  CatalogProductResponse,
  CustomerResponse,
  OrderResponse,
  OrderSummaryResponse,
  PaymentMethodResponse,
} from "@pedidos/shared";

import type { StubRoute } from "./fetch-stub";

export const sellerUser: AuthUserResponse = {
  id: 2,
  email: "ana@grido.test",
  name: "Ana Pérez",
  role: "SELLER",
  mustChangePassword: false,
};

export const adminUser: AuthUserResponse = {
  id: 1,
  email: "carlos@grido.test",
  name: "Carlos Gómez",
  role: "ADMIN",
  mustChangePassword: false,
};

/** `GET /auth/me` answering `user`, or 401 (no session) when `user` is null. */
export function sessionRoute(user: AuthUserResponse | null = sellerUser): StubRoute {
  return user
    ? { path: "/auth/me", body: user }
    : {
        path: "/auth/me",
        status: 401,
        body: { error: { code: "UNAUTHENTICATED", message: "A valid session is required" } },
      };
}

export const kioscoOne: CustomerResponse = {
  id: 7,
  name: "KIOSCO ONE",
  address: "AV. SAN MARTIN 1234",
  phone: null,
  locality: { id: 1, name: "BARRANQUERAS", postalCode: null },
};

export const kioscoSol: CustomerResponse = {
  id: 8,
  name: "KIOSCO EL SOL",
  address: null,
  phone: "3624000000",
  locality: null,
};

export const paymentMethods: PaymentMethodResponse[] = [
  { id: 1, code: "CASH", name: "Efectivo", defaultPriceMode: "CASH" },
  { id: 2, code: "CURRENT_ACCOUNT", name: "Cuenta corriente", defaultPriceMode: "LIST" },
];

export const products: CatalogProductResponse[] = [
  {
    id: 11,
    code: "1001",
    name: "PALITO BOMBON",
    category: { id: 1, name: "PALITOS" },
    wholesalePriceCents: 1_100_000,
    retailPriceCents: 1_500_000,
  },
  {
    id: 12,
    code: null,
    name: "PALITO FRUTAL",
    category: { id: 1, name: "PALITOS" },
    wholesalePriceCents: 550_000,
    retailPriceCents: 800_000,
  },
  {
    id: 21,
    code: "2001",
    name: "POTE 1 KG",
    category: { id: 2, name: "POTES" },
    wholesalePriceCents: 2_200_000,
    retailPriceCents: 3_000_000,
  },
  {
    id: 22,
    code: null,
    name: "CUCURUCHO SUELTO",
    category: { id: 2, name: "POTES" },
    wholesalePriceCents: null,
    retailPriceCents: 150_000,
  },
];

export const orderSummary: OrderSummaryResponse = {
  id: 1,
  number: 3261,
  issuedAt: "2026-12-29T13:05:00.000Z",
  customerName: "KIOSCO ONE",
  paymentMethod: { id: 2, code: "CURRENT_ACCOUNT", name: "Cuenta corriente" },
  priceMode: "CASH",
  totalCents: 4_000_000,
  fulfillmentStatus: "PENDING",
  paymentStatus: "UNPAID",
  sellerName: "Ana Pérez",
};

export const order: OrderResponse = {
  ...orderSummary,
  customerId: 7,
  customerAddress: "AV. SAN MARTIN 1234",
  localityName: "BARRANQUERAS",
  postalCode: null,
  priceListId: 1,
  observation: "Entregar a la mañana",
  createdByUserId: 2,
  items: [
    {
      id: 100,
      productId: 11,
      productCode: "1001",
      productName: "PALITO BOMBON",
      quantity: 2,
      listUnitPriceCents: 1_100_000,
      unitPriceCents: 1_000_000,
      lineTotalCents: 2_000_000,
    },
    {
      id: 101,
      productId: 21,
      productCode: "2001",
      productName: "POTE 1 KG",
      quantity: 1,
      listUnitPriceCents: 2_200_000,
      unitPriceCents: 2_000_000,
      lineTotalCents: 2_000_000,
    },
  ],
};
