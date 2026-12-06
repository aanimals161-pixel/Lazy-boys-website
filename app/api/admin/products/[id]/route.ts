import { isAdminRequest, unauthorized } from "@/lib/admin-auth";
import { listCategories, updateProduct, deleteProduct } from "@/lib/catalog";
import { boolean, number, stringList, text, tone } from "@/lib/admin-validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Context) {
  if (!isAdminRequest(request)) return unauthorized();
  const { id } = await params;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return Response.json({ ok: false, error: "Send a valid JSON body." }, { status: 400 });
  }

  const patch: Parameters<typeof updateProduct>[1] = {};
  if ("name" in body) {
    patch.name = text(body.name, 80);
    if (!patch.name) return Response.json({ ok: false, error: "Product name is required." }, { status: 400 });
  }
  if ("categoryId" in body) {
    patch.categoryId = text(body.categoryId, 60);
    if (!(await listCategories()).some((category) => category.id === patch.categoryId)) {
      return Response.json({ ok: false, error: "Choose a valid category." }, { status: 400 });
    }
  }
  if ("price" in body) patch.price = Math.round(number(body.price, 0, 0, 1_000_000));
  if ("description" in body) patch.description = text(body.description, 400);
  if ("image" in body) patch.image = text(body.image, 1_500_000);
  if ("tags" in body) patch.tags = stringList(body.tags);
  if ("emoji" in body) patch.emoji = text(body.emoji, 12) || "🍔";
  if ("note" in body) patch.note = text(body.note, 160);
  if ("tone" in body) patch.tone = tone(body.tone);
  if ("customizable" in body) patch.customizable = boolean(body.customizable, false);
  if ("active" in body) patch.active = boolean(body.active, true);
  if ("sortOrder" in body) patch.sortOrder = Math.round(number(body.sortOrder, 0, 0, 9999));

  const product = await updateProduct(id, patch);
  if (!product) return Response.json({ ok: false, error: "Product not found." }, { status: 404 });
  return Response.json({ ok: true, product });
}

export async function DELETE(request: Request, { params }: Context) {
  if (!isAdminRequest(request)) return unauthorized();
  const { id } = await params;
  if (!(await deleteProduct(id))) {
    return Response.json({ ok: false, error: "Product not found." }, { status: 404 });
  }
  return Response.json({ ok: true });
}
