import { createOrder, getOrderByCode, toPublicOrder, type OrderMode } from "@/lib/db";
import { getPricingCatalog, getTaxSettings } from "@/lib/catalog";
import { deliveryFeeFor } from "@/lib/menu";
import { isPaymentMethod, type PaymentMethod } from "@/lib/payment-methods";
import { onlinePaymentsEnabled } from "@/lib/payments";
import { calculateTax } from "@/lib/tax";
import { clientIp, rateLimit, rateLimitResponse } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function fail(message: string, status = 400) {
  return Response.json({ ok: false, error: message }, { status });
}

function cleanText(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function digits(value: string): string {
  return value.replace(/\D/g, "");
}

export async function POST(request: Request) {
  const limit = rateLimit({ key: `orders:create:${clientIp(request)}`, limit: 20, windowMs: 10 * 60_000 });
  if (!limit.ok) {
    return rateLimitResponse(limit.retryAfterSeconds, "Too many order attempts. Please wait a moment and try again.");
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return fail("Send a valid JSON body.");
  }

  const customerName = cleanText(body.customerName, 60);
  const phone = cleanText(body.phone, 20);
  const mode = body.mode as OrderMode;
  const notes = cleanText(body.notes, 200);
  const rawAddress = cleanText(body.address, 200);
  const paymentMethod: PaymentMethod = isPaymentMethod(body.paymentMethod) ? body.paymentMethod : "cod";

  if (customerName.length < 2) return fail("Please enter your name.");
  if (digits(phone).length < 7 || digits(phone).length > 15) return fail("Please enter a valid phone number.");
  if (mode !== "delivery" && mode !== "pickup") return fail("Choose delivery or pickup.");
  if (mode === "delivery" && rawAddress.length < 5) return fail("Please add a delivery address.");
  if (paymentMethod !== "cod" && !onlinePaymentsEnabled()) {
    return fail("Online payments are not configured yet. Please choose cash on delivery.", 503);
  }

  if (!Array.isArray(body.items) || body.items.length === 0 || body.items.length > 30) {
    return fail("Your cart needs at least one item.");
  }

  const catalog = await getPricingCatalog();
  const pricedItems: {
    name: string;
    qty: number;
    addOnNames: string[];
    lineTotal: number;
  }[] = [];
  let subtotal = 0;

  for (const raw of body.items as Record<string, unknown>[]) {
    if (!raw || typeof raw !== "object") return fail("Invalid cart item.");

    const itemId = cleanText(raw.itemId, 60);
    const item = catalog.items.get(itemId);
    if (!item) return fail(`Unknown menu item: ${itemId || "missing"}.`);

    const qty = Number(raw.qty);
    if (!Number.isInteger(qty) || qty < 1 || qty > 20) return fail(`Invalid quantity for ${item.name}.`);

    const rawAddOns = Array.isArray(raw.addOnIds) ? raw.addOnIds : [];
    const addOnIds = [...new Set(rawAddOns.filter((id): id is string => typeof id === "string"))];
    if (addOnIds.length > 4) return fail("Too many add-ons on one item.");

    const addOnNames: string[] = [];
    let extras = 0;
    for (const addOnId of addOnIds) {
      const addOn = catalog.addOns.get(addOnId);
      if (!addOn) return fail(`Unknown add-on: ${addOnId}.`);
      addOnNames.push(addOn.name);
      extras += addOn.price;
    }

    const lineTotal = (item.price + extras) * qty;
    subtotal += lineTotal;
    pricedItems.push({ name: item.name, qty, addOnNames, lineTotal });
  }

  const tax = await getTaxSettings();
  const deliveryFee = mode === "delivery" ? deliveryFeeFor(subtotal) : 0;
  const taxRate = tax.enabled ? tax.ratePercent : 0;
  const taxAmount = calculateTax(subtotal, deliveryFee, tax);
  const total = subtotal + deliveryFee + taxAmount;

  try {
    const order = await createOrder({
      customerName,
      phone,
      mode,
      address: mode === "delivery" ? rawAddress : null,
      notes: notes || null,
      items: pricedItems,
      subtotal,
      deliveryFee,
      taxAmount,
      taxRate,
      total,
      paymentMethod,
    });
    return Response.json({ ok: true, order: toPublicOrder(order) }, { status: 201 });
  } catch (error) {
    console.error("Failed to save order", error);
    return fail("We couldn't save your order. Please try again.", 500);
  }
}

export async function GET(request: Request) {
  const limit = rateLimit({ key: `orders:lookup:${clientIp(request)}`, limit: 60, windowMs: 10 * 60_000 });
  if (!limit.ok) {
    return rateLimitResponse(limit.retryAfterSeconds, "Too many lookups. Please wait a moment and try again.");
  }

  const url = new URL(request.url);
  const code = cleanText(url.searchParams.get("code"), 20).toUpperCase();
  const phone = cleanText(url.searchParams.get("phone"), 20);

  if (!code) return fail("Enter your order code.");
  if (digits(phone).length < 7) return fail("Enter the phone number used for the order.");

  const order = await getOrderByCode(code);
  if (!order || digits(order.phone) !== digits(phone)) {
    return fail("No order found with that code and number.", 404);
  }

  return Response.json({ ok: true, order: toPublicOrder(order) });
}
