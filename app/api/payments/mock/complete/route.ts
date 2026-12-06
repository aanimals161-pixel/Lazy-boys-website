import { completePaymentIntent, getPaymentIntent } from "@/lib/db";
import { mockPaymentsEnabled } from "@/lib/payments";
import { clientIp, rateLimit, rateLimitResponse } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function fail(message: string, status = 400) {
  return Response.json({ ok: false, error: message }, { status });
}

export async function POST(request: Request) {
  const limit = rateLimit({ key: `payments:mock:${clientIp(request)}`, limit: 30, windowMs: 10 * 60_000 });
  if (!limit.ok) {
    return rateLimitResponse(limit.retryAfterSeconds, "Too many payment requests. Please wait and try again.");
  }

  if (!mockPaymentsEnabled()) {
    return fail("Sandbox payments are disabled.", 404);
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return fail("Send a valid JSON body.");
  }

  const token = typeof body.token === "string" ? body.token.trim() : "";
  const outcome = body.outcome === "success" ? "paid" : body.outcome === "failure" ? "failed" : null;

  if (!/^[a-f0-9]{48}$/.test(token)) return fail("Invalid payment token.");
  if (!outcome) return fail("Choose a valid payment outcome.");

  const intent = await getPaymentIntent(token);
  if (!intent) return fail("This payment session has expired.", 404);
  if (intent.status !== "pending" && !(intent.status === "paid" && outcome === "paid")) {
    return fail("This payment session is already closed.", 409);
  }

  try {
    const result = await completePaymentIntent(token, outcome);
    if (!result?.order) return fail("Order not found for this payment.", 404);

    const paymentState = outcome === "paid" ? "success" : "failed";
    return Response.json({
      ok: true,
      paymentStatus: outcome,
      redirectUrl: `/?payment=${paymentState}&code=${encodeURIComponent(result.order.code)}`,
    });
  } catch (error) {
    console.error("Failed to complete sandbox payment", error);
    return fail("We couldn't complete this payment. Please try again.", 500);
  }
}
