import { z } from "zod";

/** Shared request shapes for the billing routes. */
export const planInput = z.enum(["growth", "pro"]);
export const cycleInput = z.enum(["month", "year"]);
export const addonsInput = z
  .object({ seat: z.number().int().min(0).max(50), screen: z.number().int().min(0).max(50), tablet: z.number().int().min(0).max(50), outlet: z.number().int().min(0).max(50) })
  .partial()
  .optional();
export const shopIdInput = z.string().regex(/^[\w-]{2,64}$/).optional();
/** A plan coupon as the owner typed it (server/billing/coupons checks it). */
export const couponInput = z.string().trim().max(20).optional();
