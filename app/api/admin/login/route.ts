import {
  checkAdminPassword,
  createAdminToken,
  setAdminCookie,
} from "@/lib/admin-auth";
import { clientIp, rateLimit, rateLimitResponse } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const limit = rateLimit({ key: `admin-login:${clientIp(request)}`, limit: 10, windowMs: 10 * 60_000 });
  if (!limit.ok) {
    return rateLimitResponse(limit.retryAfterSeconds, "Too many login attempts. Please wait and try again.");
  }
  let password = "";
  try {
    const body = (await request.json()) as { password?: unknown };
    if (typeof body.password === "string") password = body.password;
  } catch {
    return Response.json({ ok: false, error: "Enter the admin password." }, { status: 400 });
  }

  if (!checkAdminPassword(password)) {
    return Response.json({ ok: false, error: "That password is not correct." }, { status: 401 });
  }

  const response = Response.json({ ok: true });
  setAdminCookie(response, createAdminToken(), request);
  return response;
}
