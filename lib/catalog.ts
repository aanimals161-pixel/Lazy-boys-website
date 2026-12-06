import { site, type AddOn, type MenuItem, type Tone } from "@/lib/menu";
import { defaultTaxSettings, type TaxSettings } from "@/lib/tax";
import {
  deleteRows,
  eq,
  insertRows,
  selectRows,
  updateRows,
  upsertRows,
} from "@/lib/supabase";

export type PublicCategory = {
  id: string;
  label: string;
  icon: string;
  description: string;
};

export type PublicMenuItem = Omit<MenuItem, "category"> & { category: string };

export type PublicCatalog = {
  site: typeof site;
  categories: PublicCategory[];
  items: PublicMenuItem[];
  addOns: AddOn[];
  tax: TaxSettings;
};

export type AdminCategory = PublicCategory & {
  sortOrder: number;
  active: boolean;
};

export type AdminProduct = {
  id: string;
  categoryId: string;
  name: string;
  price: number;
  description: string;
  image: string;
  tags: string[];
  emoji: string;
  note: string;
  tone: Tone;
  customizable: boolean;
  active: boolean;
  sortOrder: number;
};

type CategoryRow = {
  id: string;
  label: string;
  icon: string;
  description: string;
  sort_order: number;
  active: boolean;
};

type ProductRow = {
  id: string;
  category_id: string;
  name: string;
  price: number;
  description: string;
  image: string;
  tags: string;
  emoji: string;
  note: string;
  tone: string;
  customizable: boolean;
  active: boolean;
  sort_order: number;
};

type TaxRow = {
  id: number;
  name: string;
  rate_percent: number;
  enabled: boolean;
  applies_to_delivery: boolean;
};

const tones: Tone[] = ["mustard", "sky", "peach", "mint", "lilac", "cream"];

function isTrue(value: unknown): boolean {
  return value === true || value === 1;
}

function toCategory(row: CategoryRow): AdminCategory {
  return {
    id: row.id,
    label: row.label,
    icon: row.icon,
    description: row.description,
    sortOrder: row.sort_order,
    active: isTrue(row.active),
  };
}

function toProduct(row: ProductRow): AdminProduct {
  let tags: string[] = [];
  try {
    const parsed = JSON.parse(row.tags) as unknown;
    if (Array.isArray(parsed)) tags = parsed.filter((tag): tag is string => typeof tag === "string");
  } catch {
    tags = [];
  }
  return {
    id: row.id,
    categoryId: row.category_id,
    name: row.name,
    price: row.price,
    description: row.description,
    image: row.image,
    tags,
    emoji: row.emoji,
    note: row.note,
    tone: tones.includes(row.tone as Tone) ? (row.tone as Tone) : "mustard",
    customizable: isTrue(row.customizable),
    active: isTrue(row.active),
    sortOrder: row.sort_order,
  };
}

function toTax(row: TaxRow): TaxSettings {
  return {
    id: row.id,
    name: row.name,
    ratePercent: Number(row.rate_percent),
    enabled: isTrue(row.enabled),
    appliesToDelivery: isTrue(row.applies_to_delivery),
  };
}

export async function listCategories(): Promise<AdminCategory[]> {
  const rows = await selectRows<CategoryRow>("catalog_categories", [
    "order=sort_order.asc,id.asc",
  ]);
  return rows.map(toCategory);
}

export async function listProducts(): Promise<AdminProduct[]> {
  const rows = await selectRows<ProductRow>("catalog_products", [
    "order=sort_order.asc,id.asc",
  ]);
  return rows.map(toProduct);
}

export async function getTaxSettings(): Promise<TaxSettings> {
  const rows = await selectRows<TaxRow>("tax_settings", [eq("id", 1)]);
  return rows[0] ? toTax(rows[0]) : defaultTaxSettings;
}

export async function getPublicCatalog(): Promise<PublicCatalog> {
  const [categories, products, tax] = await Promise.all([
    listCategories(),
    listProducts(),
    getTaxSettings(),
  ]);

  const publicCategories: PublicCategory[] = [
    { id: "all", label: "All", icon: "✦", description: "Everything on the menu." },
    ...categories
      .filter((category) => category.active)
      .map(({ id, label, icon, description }) => ({ id, label, icon, description })),
  ];

  const activeProducts = products.filter((product) => product.active);
  const items: PublicMenuItem[] = activeProducts
    .filter((product) => product.categoryId !== "addons")
    .map((product) => ({
      id: product.id,
      category: product.categoryId,
      name: product.name,
      price: product.price,
      desc: product.description,
      emoji: product.emoji,
      image: product.image,
      tags: product.tags,
      tone: product.tone,
      customizable: product.customizable,
    }));

  const addOns: AddOn[] = activeProducts
    .filter((product) => product.categoryId === "addons")
    .map((product) => ({
      id: product.id,
      name: product.name,
      price: product.price,
      emoji: product.emoji,
      note: product.note || product.description,
    }));

  return { site, categories: publicCategories, items, addOns, tax };
}

export async function getPricingCatalog(): Promise<{
  items: Map<string, { name: string; price: number }>;
  addOns: Map<string, { name: string; price: number }>;
}> {
  const products = (await listProducts()).filter((product) => product.active);
  return {
    items: new Map(
      products
        .filter((product) => product.categoryId !== "addons")
        .map((product) => [product.id, { name: product.name, price: product.price }]),
    ),
    addOns: new Map(
      products
        .filter((product) => product.categoryId === "addons")
        .map((product) => [product.id, { name: product.name, price: product.price }]),
    ),
  };
}

function uniqueId(prefix: string, taken: Set<string>): string {
  const base =
    prefix
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "item";
  let id = base;
  let suffix = 2;
  while (taken.has(id)) {
    id = `${base}-${suffix++}`;
  }
  return id;
}

export type CategoryInput = {
  id?: string;
  label: string;
  icon: string;
  description: string;
  sortOrder: number;
  active: boolean;
};

export async function createCategory(input: CategoryInput): Promise<AdminCategory> {
  const taken = new Set((await listCategories()).map((category) => category.id));
  const id = uniqueId(input.id || input.label, taken);
  const rows = await insertRows<CategoryRow>("catalog_categories", [
    {
      id,
      label: input.label,
      icon: input.icon,
      description: input.description,
      sort_order: input.sortOrder,
      active: input.active,
    },
  ]);
  return toCategory(rows[0]);
}

export async function updateCategory(
  id: string,
  patch: Partial<CategoryInput>,
): Promise<AdminCategory | undefined> {
  const current = (await listCategories()).find((category) => category.id === id);
  if (!current) return undefined;

  const rows = await updateRows<CategoryRow>(
    "catalog_categories",
    [eq("id", id)],
    {
      label: patch.label ?? current.label,
      icon: patch.icon ?? current.icon,
      description: patch.description ?? current.description,
      sort_order: patch.sortOrder ?? current.sortOrder,
      active: patch.active === undefined ? current.active : patch.active,
    },
  );
  return rows[0] ? toCategory(rows[0]) : undefined;
}

export async function deleteCategory(
  id: string,
): Promise<{ ok: boolean; error?: string }> {
  if (id === "all" || id === "addons") {
    return { ok: false, error: "This built-in category cannot be removed." };
  }
  const products = await selectRows<ProductRow>("catalog_products", [
    eq("category_id", id),
  ]);
  if (products.length > 0) {
    return {
      ok: false,
      error: `Can't delete this category because ${products.length} product${products.length === 1 ? "" : "s"} are still in it. Move or delete those products first.`,
    };
  }
  const deleted = await deleteRows<CategoryRow>("catalog_categories", [eq("id", id)]);
  if (deleted.length === 0) {
    return { ok: false, error: "Category not found. Refresh and try again." };
  }
  return { ok: true };
}

export type ProductInput = {
  id?: string;
  categoryId: string;
  name: string;
  price: number;
  description: string;
  image: string;
  tags: string[];
  emoji: string;
  note: string;
  tone: Tone;
  customizable: boolean;
  active: boolean;
  sortOrder: number;
};

export async function createProduct(input: ProductInput): Promise<AdminProduct> {
  const taken = new Set((await listProducts()).map((product) => product.id));
  const id = uniqueId(input.id || input.name, taken);
  const rows = await insertRows<ProductRow>("catalog_products", [
    {
      id,
      category_id: input.categoryId,
      name: input.name,
      price: input.price,
      description: input.description,
      image: input.image,
      tags: JSON.stringify(input.tags),
      emoji: input.emoji,
      note: input.note,
      tone: input.tone,
      customizable: input.customizable,
      active: input.active,
      sort_order: input.sortOrder,
    },
  ]);
  return toProduct(rows[0]);
}

export async function updateProduct(
  id: string,
  patch: Partial<ProductInput>,
): Promise<AdminProduct | undefined> {
  const current = (await listProducts()).find((product) => product.id === id);
  if (!current) return undefined;
  const next = { ...current, ...patch };

  const rows = await updateRows<ProductRow>("catalog_products", [eq("id", id)], {
    category_id: next.categoryId,
    name: next.name,
    price: next.price,
    description: next.description,
    image: next.image,
    tags: JSON.stringify(next.tags),
    emoji: next.emoji,
    note: next.note,
    tone: next.tone,
    customizable: next.customizable,
    active: next.active,
    sort_order: next.sortOrder,
  });
  return rows[0] ? toProduct(rows[0]) : undefined;
}

export async function deleteProduct(id: string): Promise<boolean> {
  const rows = await updateRows<ProductRow>("catalog_products", [eq("id", id)], {
    active: false,
  });
  return rows.length > 0;
}

export async function updateTaxSettings(
  patch: Partial<Omit<TaxSettings, "id">>,
): Promise<TaxSettings> {
  const current = await getTaxSettings();
  const rows = await upsertRows<TaxRow>(
    "tax_settings",
    [
      {
        id: 1,
        name: patch.name ?? current.name,
        rate_percent: patch.ratePercent ?? current.ratePercent,
        enabled: patch.enabled === undefined ? current.enabled : patch.enabled,
        applies_to_delivery:
          patch.appliesToDelivery === undefined
            ? current.appliesToDelivery
            : patch.appliesToDelivery,
      },
    ],
    "id",
  );
  return rows[0] ? toTax(rows[0]) : getTaxSettings();
}
