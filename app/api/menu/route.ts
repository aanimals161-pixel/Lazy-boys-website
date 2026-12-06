import { getPublicCatalog } from "@/lib/catalog";

export const runtime = "nodejs";
// Cache the menu at the CDN/edge for 60s and serve stale for 5 min while revalidating.
// This prevents a traffic spike from hammering Supabase with 3 reads per visitor.
export const revalidate = 60;

export async function GET() {
  try {
    const catalog = await getPublicCatalog();
    return Response.json(catalog, {
      headers: {
        "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
      },
    });
  } catch (error) {
    console.error("Menu fetch failed", error);
    return Response.json(
      { ok: false, error: "Menu is temporarily unavailable. Please refresh." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
