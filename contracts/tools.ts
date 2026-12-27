import { z } from "zod";
import { cities, allergens, dish, restaurant } from "../db/store.ts";
export function check(ok: unknown, msg: string): asserts ok {
  if (!ok) throw new Error(msg);
}
const diets = z.enum(["veg", "jain", "eggetarian", "nonveg"]);
const money = z.number().int().nonnegative().max(10000000);
const allergy = z
  .string()
  .transform((x) =>
    x.trim().toLowerCase().replace(/s$/, "").replace(/[- ]/g, "_"),
  )
  .refine((x) => allergens.includes(x), "Unsupported allergen");
export const profile = z
  .object({
    city: z.enum(cities),
    diet: diets,
    allergens: z.array(allergy).max(20).default([]),
    budget: money.default(500),
    address: z.string().trim().min(1).max(240).optional(),
    lat: z.number().min(-90).max(90).optional(),
    lng: z.number().min(-180).max(180).optional(),
  })
  .strict()
  .refine(
    (x) => (x.lat === undefined) === (x.lng === undefined),
    "Supply both coordinates",
  );
export type Profile = z.infer<typeof profile>;
const limits = {
  diet: diets.optional(),
  allergens: z.array(allergy).optional(),
  max_total: money.optional(),
};
const filters = {
  ...limits,
  query: z.string().max(120).optional(),
  cuisine: z.string().max(60).optional(),
  veg: z.boolean().optional(),
  max_price: money.optional(),
  min_rating: z.number().min(0).max(5).optional(),
  max_eta_minutes: z.number().positive().optional(),
  min_spice: z.number().int().min(0).max(5).optional(),
  max_spice: z.number().int().min(0).max(5).optional(),
};
const dishId = z.string().regex(/^D\d{4}$/);
const order = { order_id: z.string().uuid() };
export const schemas = {
  search_restaurants: z
    .object({ ...filters, limit: z.number().int().min(1).max(20).optional() })
    .strict(),
  get_menu: z
    .object({ restaurant_id: z.string().regex(/^R\d{3}$/), ...filters })
    .strict(),
  add_to_cart: z
    .object({
      ...limits,
      dish_id: dishId.optional(),
      unverified_exclusion: z.literal(true).optional(),
      quantity: z.number().int().min(0).max(99).optional(),
      operation: z
        .enum(["add", "set", "remove", "swap", "restrict"])
        .optional(),
      replace_dish_id: dishId.optional(),
      cart_version: z.number().int().optional(),
    })
    .strict(),
  view_cart: z.object({}).strict(),
  preview_order: z
    .object({
      cart_version: z.number().int().optional(),
      first_approval_for: z.string().uuid().optional(),
    })
    .strict(),
  place_order: z
    .object({
      confirmation_id: z.string().uuid(),
      confirm_above_2000: z.boolean().optional(),
      override_budget: z.boolean().optional(),
    })
    .strict(),
  track_order: z.object(order).strict(),
  cancel_order: z.object(order).strict(),
};
export type Tool = keyof typeof schemas;
export const descriptions: Record<Tool, string> = {
  search_restaurants:
    "Find open local restaurants and eligible dishes. Include explicit diet, allergens, price and ETA limits.",
  get_menu: "Read a local restaurant menu by original ID, filtered by profile.",
  add_to_cart:
    "Supply dish_id to add a dish, set quantity, remove a line or swap replace_dish_id for dish_id. Use restrict with cart_version and the first dish_id if present to tighten diet, allergens or max_total across the cart. Resolve conflicts before preview.",
  view_cart: "Read your cart, total, ETA and budget warnings.",
  preview_order:
    "Show the quote and ask for approval. Over INR 2000, after the first yes call preview_order again with first_approval_for set to the quote ID. Ask again and use the new ID for placement.",
  place_order:
    "Only after user approval. Require a second explicit approval over INR 2000 and explicit budget override when flagged.",
  track_order: "Read current fulfillment status for an owned order.",
  cancel_order:
    "Cancel an owned order after consent, before preparation starts.",
};

// Describe the same versioned objects for tools/list and SDK response validation.
const offeredDish = dish.extend({
  eta_minutes: z.number().int().nonnegative(),
});
const shopMenu = restaurant.extend({
  travel_minutes: z.number().int().nonnegative(),
  dishes: z.array(offeredDish),
});
const cart = z.object({
  items: z.array(
    offeredDish.extend({
      quantity: z.number().int().positive(),
      subtotal: money,
    }),
  ),
  restaurant: z.string().nullable(),
  total: money,
  eta_minutes: z.number().int().nonnegative(),
  destination: z.string(),
  cart_version: z.number().int().nonnegative(),
  over_budget: z.boolean(),
  above_2000: z.boolean(),
  max_total: money.optional(),
  conflicts: z.array(z.string()).optional(),
});
const preview = cart.extend({
  confirmation_id: z
    .string()
    .uuid()
    .describe(
      "Pass this value unchanged to place_order only after the user approves this exact preview.",
    ),
  expires_at: z.string().datetime(),
  approvals_required: z.union([z.literal(1), z.literal(2)]),
});
const receipt = cart.extend({
  order_id: z.string().uuid(),
  status: z.enum([
    "PLACED",
    "ACCEPTED",
    "PREPARING",
    "OUT_FOR_DELIVERY",
    "DELIVERED",
    "CANCELLED",
  ]),
  placed_at: z.string().datetime(),
  remaining_minutes: z.number().int().nonnegative(),
  can_cancel: z.boolean(),
});
export const outputs = {
  search_restaurants: z.object({ restaurants: z.array(shopMenu) }),
  get_menu: shopMenu,
  add_to_cart: cart,
  view_cart: cart,
  preview_order: preview,
  place_order: receipt,
  track_order: receipt,
  cancel_order: receipt,
} satisfies Record<Tool, z.ZodObject>;
