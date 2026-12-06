"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { AdminCategory, AdminProduct } from "@/lib/catalog";
import type { PublicOrder } from "@/lib/db";
import type { AdminInsights } from "@/lib/insights";
import type { Tone } from "@/lib/menu";
import { money } from "@/lib/menu";
import { paymentMethodLabel, paymentStatusLabel } from "@/lib/payment-methods";
import type { TaxSettings } from "@/lib/tax";

type Tab = "overview" | "products" | "categories" | "tax" | "orders";
type Message = { kind: "ok" | "error"; text: string };

type OrderRow = {
  code: string;
  customerName: string;
  phone: string;
  mode: string;
  address: string | null;
  items: number;
  total: number;
  status: string;
  paymentMethod: PublicOrder["paymentMethod"];
  paymentStatus: PublicOrder["paymentStatus"];
  createdAt: string;
};

type ProductDraft = {
  id: string;
  name: string;
  categoryId: string;
  price: string;
  emoji: string;
  image: string;
  tags: string;
  tone: Tone;
  note: string;
  description: string;
  sortOrder: string;
  active: boolean;
  customizable: boolean;
};

type CategoryDraft = {
  id: string;
  label: string;
  icon: string;
  description: string;
  sortOrder: string;
  active: boolean;
};

const statuses = ["Order received", "In the kitchen", "Out for delivery", "Ready for pickup", "Completed"];
const tones: Tone[] = ["mustard", "sky", "peach", "mint", "lilac", "cream"];

function emptyProduct(categories: AdminCategory[], categoryId = ""): ProductDraft {
  return {
    id: "",
    name: "",
    categoryId: categoryId || categories.find((category) => category.id !== "addons")?.id || "",
    price: "",
    emoji: "🍔",
    image: "",
    tags: "",
    tone: "mustard",
    note: "",
    description: "",
    sortOrder: "",
    active: true,
    customizable: true,
  };
}

function emptyCategory(): CategoryDraft {
  return { id: "", label: "", icon: "✦", description: "", sortOrder: "", active: true };
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong.";
}

async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init.headers ?? {}) },
  });
  const data = (await response.json()) as T & { ok?: boolean; error?: string };
  if (!response.ok || data.ok === false) throw new Error(data.error ?? "Something went wrong.");
  return data;
}

export function AdminDashboard() {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("overview");
  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [tax, setTax] = useState<TaxSettings | null>(null);
  const [insights, setInsights] = useState<AdminInsights | null>(null);
  const [orders, setOrders] = useState<PublicOrder[]>([]);
  const [productDraft, setProductDraft] = useState<ProductDraft>(emptyProduct([]));
  const [categoryDraft, setCategoryDraft] = useState<CategoryDraft>(emptyCategory());
  const [taxDraft, setTaxDraft] = useState({ name: "", ratePercent: "0", enabled: false, appliesToDelivery: false });
  const [message, setMessage] = useState<Message | null>(null);
  const [loading, setLoading] = useState(true);

  function notify(kind: Message["kind"], text: string) {
    setMessage({ kind, text });
  }

  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => setMessage(null), 3600);
    return () => window.clearTimeout(timer);
  }, [message]);

  async function load() {
    setLoading(true);
    try {
      const [catalogData, insightData, orderData] = await Promise.all([
        api<{ ok: true; categories: AdminCategory[]; products: AdminProduct[]; tax: TaxSettings }>(
          "/api/admin/catalog",
        ),
        api<{ ok: true; insights: AdminInsights }>("/api/admin/insights"),
        api<{ ok: true; orders: PublicOrder[] }>("/api/admin/orders"),
      ]);
      setCategories(catalogData.categories);
      setProducts(catalogData.products);
      setTax(catalogData.tax);
      setInsights(insightData.insights);
      setOrders(orderData.orders);
      setTaxDraft({
        name: catalogData.tax.name,
        ratePercent: String(catalogData.tax.ratePercent),
        enabled: catalogData.tax.enabled,
        appliesToDelivery: catalogData.tax.appliesToDelivery,
      });
      setProductDraft((draft) => ({
        ...draft,
        categoryId:
          draft.categoryId ||
          catalogData.categories.find((category) => category.id !== "addons")?.id ||
          "",
      }));
    } catch (error) {
      notify("error", errorMessage(error));
      if (errorMessage(error).includes("login")) router.refresh();
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function saveProduct(event: React.FormEvent) {
    event.preventDefault();
    try {
      const payload = {
        name: productDraft.name,
        categoryId: productDraft.categoryId,
        price: Number(productDraft.price) || 0,
        emoji: productDraft.emoji || "🍔",
        image: productDraft.image,
        tags: productDraft.tags,
        tone: productDraft.tone,
        note: productDraft.note,
        description: productDraft.description,
        sortOrder: Number(productDraft.sortOrder) || products.length,
        active: productDraft.active,
        customizable: productDraft.customizable,
      };
      const path = productDraft.id
        ? `/api/admin/products/${encodeURIComponent(productDraft.id)}`
        : "/api/admin/products";
      await api(path, {
        method: productDraft.id ? "PATCH" : "POST",
        body: JSON.stringify(payload),
      });
      notify("ok", productDraft.id ? "Product updated." : "Product added.");
      setProductDraft(emptyProduct(categories));
      await load();
    } catch (error) {
      notify("error", errorMessage(error));
    }
  }

  async function saveCategory(event: React.FormEvent) {
    event.preventDefault();
    try {
      const payload = {
        label: categoryDraft.label,
        id: categoryDraft.id || undefined,
        icon: categoryDraft.icon || "✦",
        description: categoryDraft.description,
        sortOrder: Number(categoryDraft.sortOrder) || categories.length,
        active: categoryDraft.active,
      };
      const path = categoryDraft.id
        ? `/api/admin/categories/${encodeURIComponent(categoryDraft.id)}`
        : "/api/admin/categories";
      await api(path, {
        method: categoryDraft.id ? "PATCH" : "POST",
        body: JSON.stringify(payload),
      });
      notify("ok", categoryDraft.id ? "Category updated." : "Category added.");
      setCategoryDraft(emptyCategory());
      await load();
    } catch (error) {
      notify("error", errorMessage(error));
    }
  }

  async function saveTax(event: React.FormEvent) {
    event.preventDefault();
    try {
      await api("/api/admin/tax", {
        method: "PATCH",
        body: JSON.stringify({
          name: taxDraft.name,
          ratePercent: Number(taxDraft.ratePercent) || 0,
          enabled: taxDraft.enabled,
          appliesToDelivery: taxDraft.appliesToDelivery,
        }),
      });
      notify("ok", "Tax settings saved.");
      await load();
    } catch (error) {
      notify("error", errorMessage(error));
    }
  }

  async function patchProduct(product: AdminProduct, patch: Partial<AdminProduct>) {
    try {
      await api(`/api/admin/products/${encodeURIComponent(product.id)}`, {
        method: "PATCH",
        body: JSON.stringify(patch),
      });
      notify("ok", "Product updated.");
      await load();
    } catch (error) {
      notify("error", errorMessage(error));
    }
  }

  async function removeProduct(product: AdminProduct) {
    if (!window.confirm(`Remove "${product.name}" from the menu?`)) return;
    try {
      await api(`/api/admin/products/${encodeURIComponent(product.id)}`, { method: "DELETE" });
      notify("ok", "Product removed.");
      await load();
    } catch (error) {
      notify("error", errorMessage(error));
    }
  }

  async function removeCategory(category: AdminCategory) {
    if (!window.confirm(`Delete category "${category.label}"?`)) return;
    try {
      await api(`/api/admin/categories/${encodeURIComponent(category.id)}`, { method: "DELETE" });
      notify("ok", "Category deleted.");
      await load();
    } catch (error) {
      notify("error", errorMessage(error));
    }
  }

  async function updateOrderStatus(code: string, status: string) {
    try {
      await api(`/api/admin/orders/${encodeURIComponent(code)}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      notify("ok", `${code} updated to ${status}.`);
      await load();
    } catch (error) {
      notify("error", errorMessage(error));
    }
  }

  async function logout() {
    await api("/api/admin/logout", { method: "POST" });
    router.refresh();
  }

  const maxDay = Math.max(...(insights?.dailySales.map((day) => day.revenue) ?? [1]), 1);
  const maxItem = Math.max(...(insights?.topItems.map((item) => item.revenue) ?? [1]), 1);
  const orderRows: OrderRow[] = orders.map((order) => ({
    code: order.code,
    customerName: order.customerName,
    phone: order.phone,
    mode: order.mode,
    address: order.address,
    items: order.items.reduce((sum, line) => sum + line.qty, 0),
    total: order.total,
    status: order.status,
    paymentMethod: order.paymentMethod,
    paymentStatus: order.paymentStatus,
    createdAt: order.createdAt,
  }));

  return (
    <div className="admin-shell">
      <aside className="admin-sidebar">
        <div className="admin-brand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="" />
          <div>
            <strong>LAZY BOYS</strong>
            <span>admin HQ</span>
          </div>
        </div>

        <nav className="admin-nav" aria-label="Admin sections">
          {([
            ["overview", "📊", "Overview"],
            ["products", "🍔", "Products"],
            ["categories", "🗂️", "Categories"],
            ["tax", "🧾", "Tax settings"],
            ["orders", "🧾", "Orders"],
          ] as [Tab, string, string][]).map(([id, icon, label]) => (
            <button
              key={id}
              className={tab === id ? "admin-btn is-active" : "admin-btn"}
              onClick={() => setTab(id)}
              type="button"
            >
              <span>{icon}</span> {label}
            </button>
          ))}
        </nav>

        <div className="admin-side-foot">
          <a className="admin-btn" href="/" target="_blank" rel="noreferrer">View website</a>
          <button className="admin-btn" type="button" onClick={() => void logout()}>Log out</button>
        </div>
      </aside>

      <main className="admin-main">
        <header className="admin-topbar">
          <div>
            <span className="admin-kicker">LAZY BOYS CONTROL ROOM</span>
            <h1>{tab === "overview" ? "Business overview" : tab[0].toUpperCase() + tab.slice(1)}</h1>
          </div>
          <button className="admin-btn admin-btn-ghost" type="button" onClick={() => void load()}>
            {loading ? "Refreshing…" : "Refresh data"}
          </button>
        </header>

        {message && <div className={`admin-message ${message.kind}`}>{message.text}</div>}

        {loading && !insights ? (
          <div className="admin-loading">Loading the good stuff…</div>
        ) : (
          <>
            {tab === "overview" && insights && (
              <div className="admin-stack">
                <div className="admin-kpis">
                  {[
                    ["Total revenue", money(insights.revenue), "all time"],
                    ["Today", money(insights.todayRevenue), `${insights.todayOrders} orders`],
                    ["Last 7 days", money(insights.weekRevenue), "rolling week"],
                    ["Orders", String(insights.orderCount), "all time"],
                    ["Avg order", money(insights.averageOrderValue), "per order"],
                    ["Tax collected", money(insights.taxCollected), "all time"],
                  ].map(([label, value, hint]) => (
                    <div className="admin-kpi" key={label}>
                      <span>{label}</span>
                      <strong>{value}</strong>
                      <small>{hint}</small>
                    </div>
                  ))}
                </div>

                <div className="admin-two-col">
                  <section className="admin-card">
                    <div className="admin-card-head">
                      <h2>Revenue, last 7 days</h2>
                      <span>{money(insights.weekRevenue)}</span>
                    </div>
                    <div className="admin-chart">
                      {insights.dailySales.map((day) => (
                        <div className="admin-chart-col" key={day.date}>
                          <div className="admin-bar-track">
                            <div
                              className="admin-bar"
                              style={{ height: `${Math.max(4, (day.revenue / maxDay) * 100)}%` }}
                              title={`${day.label}: ${money(day.revenue)}`}
                            />
                          </div>
                          <span>{day.label}</span>
                          <small>{day.orders}</small>
                        </div>
                      ))}
                    </div>
                  </section>

                  <section className="admin-card">
                    <div className="admin-card-head">
                      <h2>Best sellers</h2>
                      <span>by revenue</span>
                    </div>
                    {insights.topItems.length === 0 ? (
                      <p className="admin-empty">No sales yet. The couch crowd is still waking up.</p>
                    ) : (
                      <div className="admin-progress-list">
                        {insights.topItems.map((item) => (
                          <div className="admin-progress-row" key={item.name}>
                            <div>
                              <strong>{item.name}</strong>
                              <span>{item.qty} sold</span>
                            </div>
                            <b>{money(item.revenue)}</b>
                            <div className="admin-progress-track">
                              <i style={{ width: `${(item.revenue / maxItem) * 100}%` }} />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                </div>

                <div className="admin-two-col">
                  <section className="admin-card">
                    <div className="admin-card-head">
                      <h2>Order mix</h2>
                      <span>delivery vs pickup</span>
                    </div>
                    <div className="admin-mix">
                      <div>
                        <span>Delivery</span>
                        <strong>{insights.deliveryOrders}</strong>
                      </div>
                      <div>
                        <span>Pickup</span>
                        <strong>{insights.pickupOrders}</strong>
                      </div>
                    </div>
                    <div className="admin-status-list">
                      {insights.statusCounts.map((status) => (
                        <span key={status.name}>{status.name} · {status.count}</span>
                      ))}
                    </div>
                  </section>

                  <section className="admin-card">
                    <div className="admin-card-head">
                      <h2>Latest orders</h2>
                      <a className="admin-btn admin-btn-link" href="#orders" onClick={() => setTab("orders")}>View all</a>
                    </div>
                    <AdminOrderTable
                      orders={insights.recentOrders}
                      onStatus={updateOrderStatus}
                      compact
                    />
                  </section>
                </div>
              </div>
            )}

            {tab === "products" && (
              <div className="admin-stack">
                <section className="admin-card">
                  <div className="admin-card-head">
                    <h2>{productDraft.id ? "Edit product" : "Add a product"}</h2>
                    {productDraft.id && (
                      <button className="admin-btn admin-btn-link" type="button" onClick={() => setProductDraft(emptyProduct(categories))}>
                        Cancel edit
                      </button>
                    )}
                  </div>
                  <form className="admin-form" onSubmit={(event) => void saveProduct(event)}>
                    <label>
                      <span>Product name</span>
                      <input required value={productDraft.name} onChange={(e) => setProductDraft({ ...productDraft, name: e.target.value })} placeholder="Smash Deluxe" />
                    </label>
                    <label>
                      <span>ID / slug (auto)</span>
                      <input disabled value={productDraft.id} placeholder="generated after save" />
                    </label>
                    <label>
                      <span>Category</span>
                      <select value={productDraft.categoryId} onChange={(e) => setProductDraft({ ...productDraft, categoryId: e.target.value })}>
                        {categories.filter((c) => c.active).map((category) => (
                          <option key={category.id} value={category.id}>{category.icon} {category.label}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      <span>Price (PKR)</span>
                      <input required type="number" min="0" value={productDraft.price} onChange={(e) => setProductDraft({ ...productDraft, price: e.target.value })} placeholder="149" />
                    </label>
                    <label>
                      <span>Emoji</span>
                      <input value={productDraft.emoji} onChange={(e) => setProductDraft({ ...productDraft, emoji: e.target.value })} />
                    </label>
                    <label className="admin-full">
                      <span>Image</span>
                      <div className="admin-image-field">
                        <input
                          value={productDraft.image}
                          onChange={(e) => setProductDraft({ ...productDraft, image: e.target.value })}
                          placeholder="Paste image URL or /images/..."
                        />
                        <div className="admin-image-actions">
                          <label className="admin-btn admin-btn-small admin-file-btn">
                            Upload from desktop
                            <input
                              type="file"
                              accept="image/*"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (!file) return;
                                const reader = new FileReader();
                                reader.onload = () => {
                                  const result = typeof reader.result === "string" ? reader.result : "";
                                  if (result) setProductDraft((prev) => ({ ...prev, image: result }));
                                };
                                reader.readAsDataURL(file);
                                e.currentTarget.value = "";
                              }}
                            />
                          </label>
                          {productDraft.image ? (
                            <button
                              className="admin-btn admin-btn-small admin-btn-ghost"
                              type="button"
                              onClick={() => setProductDraft({ ...productDraft, image: "" })}
                            >
                              Remove image
                            </button>
                          ) : null}
                        </div>
                        {productDraft.image ? (
                          <div className="admin-image-preview">
                            <img src={productDraft.image} alt="Product preview" />
                            <small>{productDraft.image.startsWith("data:") ? "Uploaded from desktop" : productDraft.image}</small>
                          </div>
                        ) : (
                          <small className="admin-image-hint">Use an image URL/path, or upload an image from your desktop.</small>
                        )}
                      </div>
                    </label>
                    <label>
                      <span>Tags (comma separated)</span>
                      <input value={productDraft.tags} onChange={(e) => setProductDraft({ ...productDraft, tags: e.target.value })} placeholder="Bestseller, Spicy" />
                    </label>
                    <label>
                      <span>Card tone</span>
                      <select value={productDraft.tone} onChange={(e) => setProductDraft({ ...productDraft, tone: e.target.value as Tone })}>
                        {tones.map((tone) => <option key={tone} value={tone}>{tone}</option>)}
                      </select>
                    </label>
                    <label>
                      <span>Add-on note</span>
                      <input value={productDraft.note} onChange={(e) => setProductDraft({ ...productDraft, note: e.target.value })} placeholder="Melty, gooey, iconic." />
                    </label>
                    <label>
                      <span>Sort order</span>
                      <input type="number" value={productDraft.sortOrder} onChange={(e) => setProductDraft({ ...productDraft, sortOrder: e.target.value })} placeholder={String(products.length)} />
                    </label>
                    <label className="admin-full">
                      <span>Description</span>
                      <textarea rows={3} value={productDraft.description} onChange={(e) => setProductDraft({ ...productDraft, description: e.target.value })} placeholder="What makes this one special?" />
                    </label>
                    <div className="admin-checks admin-full">
                      <label><input type="checkbox" checked={productDraft.active} onChange={(e) => setProductDraft({ ...productDraft, active: e.target.checked })} /> Active / visible</label>
                      <label><input type="checkbox" checked={productDraft.customizable} onChange={(e) => setProductDraft({ ...productDraft, customizable: e.target.checked })} /> Customisable (add-ons)</label>
                    </div>
                    <div className="admin-form-actions admin-full">
                      <button className="admin-btn admin-btn-primary" type="submit">
                        {productDraft.id ? "Save changes" : "Add product"}
                      </button>
                    </div>
                  </form>
                </section>

                <section className="admin-card">
                  <div className="admin-card-head">
                    <h2>All products</h2>
                    <span>{products.length} total</span>
                  </div>
                  <div className="admin-table-wrap">
                    <table className="admin-table">
                      <thead>
                        <tr><th>Item</th><th>Category</th><th>Price</th><th>Status</th><th>Actions</th></tr>
                      </thead>
                      <tbody>
                        {products.map((product) => (
                          <tr key={product.id}>
                            <td>
                              <div className="admin-item-cell">
                                <span>{product.emoji}</span>
                                <div><strong>{product.name}</strong><small>{product.id}</small></div>
                              </div>
                            </td>
                            <td>{categories.find((c) => c.id === product.categoryId)?.label ?? product.categoryId}</td>
                            <td>{money(product.price)}</td>
                            <td>
                              <span className={`admin-pill ${product.active ? "ok" : "off"}`}>
                                {product.active ? "Live" : "Hidden"}
                              </span>
                            </td>
                            <td>
                              <div className="admin-row-actions">
                                <button className="admin-btn admin-btn-small" type="button" onClick={() => setProductDraft({
                                  id: product.id,
                                  name: product.name,
                                  categoryId: product.categoryId,
                                  price: String(product.price),
                                  emoji: product.emoji,
                                  image: product.image,
                                  tags: product.tags.join(", "),
                                  tone: product.tone,
                                  note: product.note,
                                  description: product.description,
                                  sortOrder: String(product.sortOrder),
                                  active: product.active,
                                  customizable: product.customizable,
                                })}>Edit</button>
                                <button className="admin-btn admin-btn-small" type="button" onClick={() => void patchProduct(product, { active: !product.active })}>
                                  {product.active ? "Hide" : "Show"}
                                </button>
                                <button className="admin-btn admin-btn-small admin-btn-danger" type="button" onClick={() => void removeProduct(product)}>Delete</button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              </div>
            )}

            {tab === "categories" && (
              <div className="admin-stack">
                <section className="admin-card admin-narrow">
                  <div className="admin-card-head">
                    <h2>{categoryDraft.id ? "Edit category" : "Add a category"}</h2>
                    {categoryDraft.id && (
                      <button className="admin-btn admin-btn-link" type="button" onClick={() => setCategoryDraft(emptyCategory())}>Cancel edit</button>
                    )}
                  </div>
                  <form className="admin-form" onSubmit={(event) => void saveCategory(event)}>
                    <label><span>Category name</span><input required value={categoryDraft.label} onChange={(e) => setCategoryDraft({ ...categoryDraft, label: e.target.value })} placeholder="Cold Drinks" /></label>
                    <label><span>ID / slug (auto)</span><input disabled value={categoryDraft.id} placeholder="generated after save" /></label>
                    <label><span>Icon</span><input value={categoryDraft.icon} onChange={(e) => setCategoryDraft({ ...categoryDraft, icon: e.target.value })} /></label>
                    <label><span>Short description</span><input value={categoryDraft.description} onChange={(e) => setCategoryDraft({ ...categoryDraft, description: e.target.value })} /></label>
                    <label><span>Sort order</span><input type="number" value={categoryDraft.sortOrder} onChange={(e) => setCategoryDraft({ ...categoryDraft, sortOrder: e.target.value })} /></label>
                    <div className="admin-checks admin-full">
                      <label><input type="checkbox" checked={categoryDraft.active} onChange={(e) => setCategoryDraft({ ...categoryDraft, active: e.target.checked })} /> Active / visible on site</label>
                    </div>
                    <div className="admin-form-actions admin-full">
                      <button className="admin-btn admin-btn-primary" type="submit">
                        {categoryDraft.id ? "Save changes" : "Add category"}
                      </button>
                    </div>
                  </form>
                </section>

                <section className="admin-card">
                  <div className="admin-card-head"><h2>Categories</h2><span>{categories.length} total</span></div>
                  <div className="admin-table-wrap">
                    <table className="admin-table">
                      <thead><tr><th>Category</th><th>Description</th><th>Products</th><th>Status</th><th>Actions</th></tr></thead>
                      <tbody>
                        {categories.map((category) => (
                          <tr key={category.id}>
                            <td>
                              <div className="admin-item-cell">
                                <span>{category.icon}</span>
                                <div><strong>{category.label}</strong><small>{category.id}</small></div>
                              </div>
                            </td>
                            <td>{category.description || "—"}</td>
                            <td>{products.filter((product) => product.categoryId === category.id).length}</td>
                            <td><span className={`admin-pill ${category.active ? "ok" : "off"}`}>{category.active ? "Live" : "Hidden"}</span></td>
                            <td>
                              <div className="admin-row-actions">
                                <button className="admin-btn admin-btn-small" type="button" onClick={() => setCategoryDraft({
                                  id: category.id,
                                  label: category.label,
                                  icon: category.icon,
                                  description: category.description,
                                  sortOrder: String(category.sortOrder),
                                  active: category.active,
                                })}>Edit</button>
                                {!["all", "addons"].includes(category.id) && (
                                  <button className="admin-btn admin-btn-small admin-btn-danger" type="button" onClick={() => void removeCategory(category)}>Delete</button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              </div>
            )}

            {tab === "tax" && tax && (
              <div className="admin-stack admin-narrow">
                <section className="admin-card">
                  <div className="admin-card-head"><h2>Tax settings</h2><span>applied at checkout</span></div>
                  <form className="admin-form" onSubmit={(event) => void saveTax(event)}>
                    <label><span>Tax label</span><input required value={taxDraft.name} onChange={(e) => setTaxDraft({ ...taxDraft, name: e.target.value })} /></label>
                    <label><span>Rate (%)</span><input required type="number" min="0" max="100" step="0.5" value={taxDraft.ratePercent} onChange={(e) => setTaxDraft({ ...taxDraft, ratePercent: e.target.value })} /></label>
                    <div className="admin-checks admin-full">
                      <label><input type="checkbox" checked={taxDraft.enabled} onChange={(e) => setTaxDraft({ ...taxDraft, enabled: e.target.checked })} /> Charge tax</label>
                      <label><input type="checkbox" checked={taxDraft.appliesToDelivery} onChange={(e) => setTaxDraft({ ...taxDraft, appliesToDelivery: e.target.checked })} /> Apply to delivery fee</label>
                    </div>
                    <div className="admin-form-actions admin-full">
                      <button className="admin-btn admin-btn-primary" type="submit">Save tax settings</button>
                    </div>
                  </form>
                </section>
                <section className="admin-card">
                  <div className="admin-card-head"><h2>Live preview</h2><span>example order</span></div>
                  <TaxPreview rate={Number(taxDraft.ratePercent) || 0} enabled={taxDraft.enabled} appliesToDelivery={taxDraft.appliesToDelivery} />
                </section>
              </div>
            )}

            {tab === "orders" && (
              <section className="admin-card">
                <div className="admin-card-head"><h2>Orders</h2><span>{orders.length} total</span></div>
                <AdminOrderTable orders={orderRows} onStatus={updateOrderStatus} />
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}

function AdminOrderTable({
  orders,
  onStatus,
  compact = false,
}: {
  orders: OrderRow[];
  onStatus: (code: string, status: string) => void;
  compact?: boolean;
}) {
  if (orders.length === 0) {
    return <p className="admin-empty">No orders yet. Your first customer is one click away.</p>;
  }

  return (
    <div className="admin-table-wrap">
      <table className={`admin-table ${compact ? "admin-table-compact" : ""}`}>
        <thead>
          <tr><th>Code</th><th>Customer</th><th>Phone</th><th>{compact ? "Items" : "Address / Mode"}</th><th>Items</th><th>Total</th><th>Payment</th><th>Status</th></tr>
        </thead>
        <tbody>
          {orders.map((order) => (
            <tr key={order.code}>
              <td><strong>{order.code}</strong><small>{new Date(order.createdAt).toLocaleString("en-PK")}</small></td>
              <td>{order.customerName}<small>{order.mode}</small></td>
              <td>
                <a className="admin-link" href={`tel:${order.phone.replace(/[^\d+]/g, "")}`}>{order.phone}</a>
              </td>
              <td>{compact ? order.mode : (order.address || (order.mode === "pickup" ? "Pickup" : "—"))}<small>{order.mode}</small></td>
              <td>{order.items}</td>
              <td>{money(order.total)}</td>
              <td>
                <span
                  className={`admin-pill ${
                    order.paymentStatus === "paid"
                      ? "ok"
                      : order.paymentStatus === "failed"
                        ? "off"
                        : "wait"
                  }`}
                >
                  {paymentStatusLabel(order.paymentStatus)}
                </span>
                <small>{paymentMethodLabel(order.paymentMethod)}</small>
              </td>
              <td>
                <select value={order.status} onChange={(event) => onStatus(order.code, event.target.value)}>
                  {statuses.map((status) => <option key={status} value={status}>{status}</option>)}
                </select>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TaxPreview({
  rate,
  enabled,
  appliesToDelivery,
}: {
  rate: number;
  enabled: boolean;
  appliesToDelivery: boolean;
}) {
  const subtotal = 1000;
  const delivery = 39;
  const tax = enabled ? Math.round((subtotal + (appliesToDelivery ? delivery : 0)) * (rate / 100)) : 0;
  return (
    <div className="admin-tax-preview">
      <div><span>Subtotal</span><strong>{money(subtotal)}</strong></div>
      <div><span>Delivery</span><strong>{money(delivery)}</strong></div>
      <div><span>Tax ({enabled ? `${rate}%` : "off"})</span><strong>{money(tax)}</strong></div>
      <div className="admin-tax-total"><span>Customer pays</span><strong>{money(subtotal + delivery + tax)}</strong></div>
    </div>
  );
}
