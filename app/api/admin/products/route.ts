import { isAdminRequest, unauthorized } from "@/lib/admin-auth";
import { createProduct, listCategories, listProducts } from "@/lib/catalog";
import { boolean, number, stringList, text, tone } from "@/lib/admin-validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!isAdminRequest(request)) return unauthorized();
  return Response.json({ ok: true, products: await listProducts() });
}

export async function POST(request: Request) {
  if (!isAdminRequest(request)) return unauthorized();

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return Response.json({ ok: false, error: "Send a valid JSON body." }, { status: 400 });
  }

  const name = text(body.name, 80);
  const categoryId = text(body.categoryId, 60);
  if (!name) return Response.json({ ok: false, error: "Product name is required." }, { status: 400 });
  const [categories, products] = await Promise.all([listCategories(), listProducts()]);
  if (!categories.some((category) => category.id === categoryId)) {
    return Response.json({ ok: false, error: "Choose a valid category." }, { status: 400 });
  }

  const product = await createProduct({
    id: text(body.id, 60) || undefined,
    categoryId,
    name,
    price: Math.round(number(body.price, 0, 0, 1_000_000)),
    description: text(body.description, 400),
    image: text(body.image, 1_500_000),
    tags: stringList(body.tags),
    emoji: text(body.emoji, 12) || "🍔",
    note: text(body.note, 160),
    tone: tone(body.tone),
    customizable: boolean(body.customizable, false),
    active: boolean(body.active, true),
    sortOrder: Math.round(number(body.sortOrder, products.length, 0, 9999)),
  });

  return Response.json({ ok: true, product }, { status: 201 });
}
