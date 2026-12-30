import { z } from "zod";

import { idSchema, priceModeSchema } from "../common/schemas.js";

/** Largest quantity accepted on one order line. */
export const MAX_ITEM_QUANTITY = 10_000;
/** Largest number of lines accepted in one order. */
export const MAX_ORDER_ITEMS = 200;
export const DEFAULT_ORDERS_PAGE_SIZE = 50;
export const MAX_ORDERS_PAGE_SIZE = 200;

export const fulfillmentStatusSchema = z.enum(["PENDING", "DELIVERED", "CANCELLED"]);
export const paymentStatusSchema = z.enum(["UNPAID", "PAID", "ON_ACCOUNT"]);

export const createOrderItemSchema = z.object({
  productId: idSchema,
  quantity: z.int().positive().max(MAX_ITEM_QUANTITY),
});

/**
 * `POST /orders`. `priceMode` is the manual exception: when omitted the payment method's default
 * price mode applies. Lines keep the request order; a product may appear only once.
 */
export const createOrderRequestSchema = z.object({
  customerId: idSchema,
  paymentMethodId: idSchema,
  priceMode: priceModeSchema.optional(),
  observation: z.string().trim().max(500).optional(),
  items: z
    .array(createOrderItemSchema)
    .min(1)
    .max(MAX_ORDER_ITEMS)
    .superRefine((items, ctx) => {
      const seen = new Set<number>();
      items.forEach(({ productId }, index) => {
        if (seen.has(productId)) {
          ctx.addIssue({
            code: "custom",
            path: [index, "productId"],
            message: `Duplicate product ${productId}`,
          });
        }
        seen.add(productId);
      });
    }),
});

/**
 * Request header of `POST /orders`: a client-generated UUID, one per order attempt and reused for
 * every retry of that attempt, so a retry never creates a second order.
 */
export const IDEMPOTENCY_KEY_HEADER = "Idempotency-Key";
/** Response header of `POST /orders`, `"true"` when the key had already created the order. */
export const IDEMPOTENT_REPLAYED_HEADER = "Idempotent-Replayed";
export const idempotencyKeySchema = z.uuid();

const queryInteger = z.string().regex(/^\d+$/, "Expected a non-negative integer").transform(Number);

/** `GET /orders?limit=&offset=`: newest first, `limit` 1..200 (default 50). */
export const listOrdersQuerySchema = z.object({
  limit: queryInteger
    .pipe(z.int().min(1).max(MAX_ORDERS_PAGE_SIZE))
    .default(DEFAULT_ORDERS_PAGE_SIZE),
  offset: queryInteger.pipe(z.int().min(0)).default(0),
});

const orderPaymentMethodSchema = z.object({ id: z.number(), code: z.string(), name: z.string() });

export const orderSummarySchema = z.object({
  id: z.number(),
  number: z.number(),
  issuedAt: z.iso.datetime(),
  customerName: z.string(),
  paymentMethod: orderPaymentMethodSchema,
  priceMode: priceModeSchema,
  totalCents: z.number(),
  fulfillmentStatus: fulfillmentStatusSchema,
  paymentStatus: paymentStatusSchema,
  /**
   * Seller name snapshot; null for orders created without a session. The API always sends it;
   * optional only until the web fixtures include it (seller-auth A6).
   */
  sellerName: z.string().nullable().optional(),
});

export const orderItemSchema = z.object({
  id: z.number(),
  productId: z.number(),
  /** Product snapshot at issue time. */
  productCode: z.string().nullable(),
  productName: z.string(),
  quantity: z.number(),
  /** Wholesale list unit price at issue time. */
  listUnitPriceCents: z.number(),
  /** Unit price actually charged (equals the list price in LIST mode). */
  unitPriceCents: z.number(),
  lineTotalCents: z.number(),
});

/** A full order (`POST /orders`, `GET /orders/:id`); customer fields are issue-time snapshots. */
export const orderSchema = orderSummarySchema.extend({
  customerId: z.number(),
  customerAddress: z.string().nullable(),
  localityName: z.string().nullable(),
  postalCode: z.string().nullable(),
  priceListId: z.number(),
  observation: z.string().nullable(),
  /** User who created the order; null without a session. Optional like `sellerName`. */
  createdByUserId: z.number().nullable().optional(),
  items: z.array(orderItemSchema),
});

export const orderListResponseSchema = z.object({
  orders: z.array(orderSummarySchema),
  limit: z.number(),
  offset: z.number(),
});

export type CreateOrderRequest = z.infer<typeof createOrderRequestSchema>;
export type ListOrdersQuery = z.infer<typeof listOrdersQuerySchema>;
export type FulfillmentStatus = z.infer<typeof fulfillmentStatusSchema>;
export type PaymentStatus = z.infer<typeof paymentStatusSchema>;
export type OrderSummaryResponse = z.infer<typeof orderSummarySchema>;
export type OrderItemResponse = z.infer<typeof orderItemSchema>;
export type OrderResponse = z.infer<typeof orderSchema>;
export type OrderListResponse = z.infer<typeof orderListResponseSchema>;
