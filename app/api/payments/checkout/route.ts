import { getOrderByCode } from "@/lib/db";
import { isOnlinePaymentMethod } from "@/lib/payment-methods";
import { PaymentConfigurationError, startOnlinePayment } from "@/lib/payments";
import { clientIp, rateLimit, rateLimitResponse } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function fail(message: string, status = 400) {
  return Response.json({ ok: false, error: message }, { status });
}

function digits(value: string): string {
  return value.replace(/\D/g, "");
}

export async function POST(request: Request) {
  const limit = rateLimit({ key: `payments:checkout:${clientIp(request)}`, limit: 20, windowMs: 10 * 60_000 });
  if (!limit.ok) {
    return rateLimitResponse(limit.retryAfterSeconds, "Too many payment attempts. Please wait a moment and try again.");
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return fail("Send a valid JSON body.");
  }

  const code = typeof body.code === "string" ? body.code.trim().toUpperCase().slice(0, 20) : "";
  const phone = typeof body.phone === "string" ? body.phone.trim().slice(0, 20) : "";
  const method = body.method;

  if (!code) return fail("Order code is required.");
  if (digits(phone).length < 7) return fail("Enter the phone number used for this order.");
  if (!isOnlinePaymentMethod(method)) return fail("Choose a valid online payment method.");

  const order = await getOrderByCode(code);
  if (!order || digits(order.phone) !== digits(phone)) {
    return fail("Order not found.", 404);
  }
  if (order.payment_status === "paid") {
    return Response.json({ ok: true, alreadyPaid: true, redirectUrl: `/?payment=success&code=${encodeURIComponent(code)}` });
  }
  if (order.total < 1) return fail("This order has nothing to pay.");

  try {
    const origin = new URL(request.url).origin;
    const { redirectUrl } = await startOnlinePayment(order, method, origin);
    return Response.json({ ok: true, redirectUrl });
  } catch (error) {
    if (error instanceof PaymentConfigurationError) {
      return fail(error.message, 503);
    }
    console.error("Failed to start payment", error);
    return fail("We couldn't start the payment. Please try again.", 500);
  }
}
