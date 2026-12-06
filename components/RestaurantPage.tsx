"use client";

import { useEffect, useMemo, useState } from "react";
import {
  addOns as seedAddOns,
  categories as seedCategories,
  deliveryFeeFor,
  menuItems as seedItems,
  money,
  site as seedSite,
  type AddOn,
  type MenuItem as SeedMenuItem,
} from "@/lib/menu";
import { calculateTax, defaultTaxSettings, type TaxSettings } from "@/lib/tax";
import {
  paymentMethodLabel,
  paymentStatusLabel,
  type PaymentMethod,
} from "@/lib/payment-methods";

type Mode = "delivery" | "pickup";
type Filter = string;

type DisplayItem = Omit<SeedMenuItem, "category"> & { category: string };

type PublicCategory = {
  id: string;
  label: string;
  icon: string;
  description: string;
};

type CatalogState = {
  site: typeof seedSite;
  categories: PublicCategory[];
  items: DisplayItem[];
  addOns: AddOn[];
  tax: TaxSettings;
};

type CartLine = {
  key: string;
  itemId: string;
  addOnIds: string[];
  qty: number;
};

type PlacedOrder = {
  code: string;
  customerName: string;
  mode: Mode;
  address: string | null;
  notes: string | null;
  items: { name: string; qty: number; addOnNames: string[]; lineTotal: number }[];
  subtotal: number;
  deliveryFee: number;
  taxAmount: number;
  taxRate: number;
  total: number;
  status: string;
  eta: string;
  paymentMethod: PaymentMethod;
  paymentStatus: "unpaid" | "pending" | "paid" | "failed" | "cancelled";
  paidAt: string | null;
  createdAt: string;
};

const categoryLabel = (item: DisplayItem, labels: Map<string, string>) =>
  (labels.get(item.category) ?? item.category).toUpperCase();

const displayTag = (tag?: string) =>
  tag ? tag.replace(/[^\x20-\x7E]/g, "").replace(/\s+/g, " ").trim() : "";

function BagIcon() {
  return (
    <svg className="bag-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M5.5 8.5h13l1 11h-15l1-11Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M9 9V6.5a3 3 0 0 1 6 0V9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

const seedCatalog: CatalogState = {
  site: seedSite,
  categories: seedCategories.map((category) => ({
    id: category.id,
    label: category.label,
    icon: category.icon,
    description:
      category.id === "burger"
        ? "Smashed, stacked and seriously saucy."
        : category.id === "wrap"
          ? "One wrap. Zero regrets."
          : category.id === "fries"
            ? "Six crispy personalities. Pick your mood."
            : "Small upgrades. Big main-character energy.",
  })),
  items: seedItems,
  addOns: seedAddOns,
  tax: defaultTaxSettings,
};

const tickerText = [
  "STAY LAZY",
  "EAT CRAZY",
  "FRESH OFF THE GRILL",
  "CASH OR CARD",
  "COOKED TO ORDER",
  "ORDER IN, STAY IN",
];

const paymentOptions: { id: PaymentMethod; label: string; note: string }[] = [
  { id: "cod", label: "Cash on delivery", note: "Pay when it arrives" },
  { id: "card", label: "Debit / credit card", note: "Visa · Mastercard" },
  { id: "jazzcash", label: "JazzCash", note: "Mobile wallet" },
  { id: "easypaisa", label: "Easypaisa", note: "Mobile wallet" },
];

export default function RestaurantPage() {
  const [catalog, setCatalog] = useState<CatalogState>(seedCatalog);
  const [activeCategory, setActiveCategory] = useState<Filter>("all");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [customizeItem, setCustomizeItem] = useState<DisplayItem | null>(null);
  const [selectedAddOns, setSelectedAddOns] = useState<string[]>([]);
  const [customizeQty, setCustomizeQty] = useState(1);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [form, setForm] = useState<{
    customerName: string;
    phone: string;
    mode: Mode;
    address: string;
    paymentMethod: PaymentMethod;
  }>({ customerName: "", phone: "", mode: "delivery", address: "", paymentMethod: "cod" });
  const [submitting, setSubmitting] = useState(false);
  const [orderError, setOrderError] = useState("");
  const [order, setOrder] = useState<PlacedOrder | null>(null);
  const [statusRefreshing, setStatusRefreshing] = useState(false);
  const [toast, setToast] = useState("");

  const { site, categories, tax } = catalog;
  const menuItems = catalog.items;
  const addOns = catalog.addOns;

  const itemMap = useMemo(
    () => new Map(menuItems.map((item) => [item.id, item] as const)),
    [menuItems],
  );
  const addOnMap = useMemo(
    () => new Map(addOns.map((addOn) => [addOn.id, addOn] as const)),
    [addOns],
  );
  const categoryLabels = useMemo(
    () => new Map(categories.map((category) => [category.id, category.label] as const)),
    [categories],
  );

  useEffect(() => {
    let active = true;

    async function loadCatalog() {
      try {
        // Let the browser/CDN honor cache headers; this avoids a DB hit per page view.
        const response = await fetch("/api/menu");
        const data = (await response.json()) as Partial<CatalogState>;
        if (!response.ok || !Array.isArray(data.items) || !Array.isArray(data.categories) || !Array.isArray(data.addOns)) {
          return;
        }
        if (!active) return;
        setCatalog({
          site: data.site ?? seedSite,
          categories: data.categories,
          items: data.items,
          addOns: data.addOns,
          tax: data.tax ?? defaultTaxSettings,
        });
        setActiveCategory((current) =>
          current === "all" || data.categories!.some((category) => category.id === current)
            ? current
            : "all",
        );
      } catch {
        /* keep the seeded menu if the API is unavailable */
      }
    }

    void loadCatalog();
    // Refresh occasionally instead of on every tab focus to avoid request storms.
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void loadCatalog();
    }, 120_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("lazyboys-cart");
      if (saved) setCart(JSON.parse(saved) as CartLine[]);
    } catch {
      /* ignore broken cart */
    }
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem("lazyboys-cart", JSON.stringify(cart));
    } catch {
      /* storage unavailable */
    }
  }, [cart]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 2200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const overlayOpen = cartOpen || Boolean(customizeItem) || checkoutOpen;

  useEffect(() => {
    document.body.style.overflow = overlayOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [overlayOpen]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (checkoutOpen) {
        setCheckoutOpen(false);
        setOrder(null);
      } else if (customizeItem) {
        setCustomizeItem(null);
      } else if (cartOpen) {
        setCartOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [cartOpen, checkoutOpen, customizeItem]);

  const enrichedCart = useMemo(
    () =>
      cart
        .map((line) => {
          const item = itemMap.get(line.itemId);
          if (!item) return null;
          const addOnNames = line.addOnIds
            .map((id) => addOnMap.get(id)?.name)
            .filter((name): name is string => Boolean(name));
          const extras = line.addOnIds.reduce((sum, id) => sum + (addOnMap.get(id)?.price ?? 0), 0);
          const unitPrice = item.price + extras;
          return { ...line, item, addOnNames, unitPrice, lineTotal: unitPrice * line.qty };
        })
        .filter((line): line is NonNullable<typeof line> => Boolean(line)),
    [cart, itemMap, addOnMap],
  );

  const itemCount = enrichedCart.reduce((sum, line) => sum + line.qty, 0);
  const subtotal = enrichedCart.reduce((sum, line) => sum + line.lineTotal, 0);
  const deliveryFee = form.mode === "delivery" ? deliveryFeeFor(subtotal) : 0;
  const taxAmount = calculateTax(subtotal, deliveryFee, tax);
  const total = subtotal + deliveryFee + taxAmount;

  const onlineOrder = Boolean(order && order.paymentMethod !== "cod");
  const paymentNeedsAction = Boolean(onlineOrder && order && order.paymentStatus !== "paid");
  const successHeading =
    order?.paymentStatus === "paid"
      ? "Payment received."
      : order?.paymentStatus === "failed"
        ? "Order saved. Payment didn't complete."
        : onlineOrder
          ? "Order saved. Payment pending."
          : "You're eating well today.";

  const menuGroups = categories
    .filter((category) => category.id !== "all" && category.id !== "addons")
    .map((category) => ({
      id: category.id,
      icon: category.icon,
      title: category.label,
      sub: category.description,
      items: menuItems.filter((item) => item.category === category.id),
    }));

  const visibleGroups = menuGroups.filter(
    (group) => activeCategory === "all" || activeCategory === group.id,
  );
  const visibleAddOns = activeCategory === "all" || activeCategory === "addons";

  const customizeUnit =
    (customizeItem?.price ?? 0) +
    selectedAddOns.reduce((sum, id) => sum + (addOnMap.get(id)?.price ?? 0), 0);

  function addToCart(item: DisplayItem, addOnIds: string[] = [], qty = 1) {
    const normalized = [...addOnIds].sort();
    const key = `${item.id}::${normalized.join(",")}`;
    setCart((prev) => {
      const existing = prev.find((line) => line.key === key);
      if (existing) {
        return prev.map((line) => (line.key === key ? { ...line, qty: line.qty + qty } : line));
      }
      return [...prev, { key, itemId: item.id, addOnIds: normalized, qty }];
    });
    setCustomizeItem(null);
    setSelectedAddOns([]);
    setCustomizeQty(1);
    setToast(`${item.name} added to the bag`);
  }

  function handleCardClick(item: DisplayItem) {
    if (!item.customizable) {
      addToCart(item);
      return;
    }
    setSelectedAddOns([]);
    setCustomizeQty(1);
    setCustomizeItem(item);
  }

  function updateQty(key: string, delta: number) {
    setCart((prev) =>
      prev
        .map((line) => (line.key === key ? { ...line, qty: line.qty + delta } : line))
        .filter((line) => line.qty > 0),
    );
  }

  function toggleAddOn(id: string) {
    setSelectedAddOns((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function beginPayment(code: string, phone: string, method: PaymentMethod) {
    const response = await fetch("/api/payments/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, phone, method }),
    });
    const data = (await response.json()) as { ok: boolean; error?: string; redirectUrl?: string };
    if (!response.ok || !data.redirectUrl) {
      throw new Error(data.error ?? "We couldn't open the payment page.");
    }

    try {
      sessionStorage.setItem("lb_last_order", JSON.stringify({ code, phone }));
    } catch {
      // Storage can be unavailable in private browsing; the payment still works.
    }
    window.location.assign(data.redirectUrl);
  }

  async function placeOrder(event: React.FormEvent) {
    event.preventDefault();
    setOrderError("");

    if (form.customerName.trim().length < 2) return setOrderError("Add your name so we know who to feed.");
    if (form.phone.replace(/\D/g, "").length < 7) return setOrderError("That phone number doesn't look right.");
    if (form.mode === "delivery" && form.address.trim().length < 5) {
      return setOrderError("We need a delivery address to find you.");
    }
    if (enrichedCart.length === 0) return setOrderError("Your bag is empty.");

    setSubmitting(true);
    try {
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName: form.customerName,
          phone: form.phone,
          mode: form.mode,
          address: form.mode === "delivery" ? form.address : null,
          paymentMethod: form.paymentMethod,
          items: cart.map((line) => ({ itemId: line.itemId, addOnIds: line.addOnIds, qty: line.qty })),
        }),
      });
      const data = (await response.json()) as { ok: boolean; error?: string; order?: PlacedOrder };
      if (!response.ok || !data.order) {
        setOrderError(data.error ?? "Something went wrong. Try again.");
        return;
      }

      setOrder(data.order);
      setCart([]);
      setCartOpen(false);

      if (form.paymentMethod !== "cod") {
        try {
          await beginPayment(data.order.code, form.phone, form.paymentMethod);
        } catch (paymentError) {
          setOrderError(
            paymentError instanceof Error
              ? paymentError.message
              : "Your order is saved, but the payment page couldn't open.",
          );
        }
      }
    } catch {
      setOrderError("Network error. Check your connection and retry.");
    } finally {
      setSubmitting(false);
    }
  }

  async function refreshOrder(code: string, phone: string): Promise<boolean> {
    const cleanPhone = phone.trim();
    if (!code || !cleanPhone) {
      setOrderError("Enter the phone number used for this order.");
      return false;
    }
    setStatusRefreshing(true);
    setOrderError("");
    try {
      const response = await fetch(
        `/api/orders?code=${encodeURIComponent(code)}&phone=${encodeURIComponent(cleanPhone)}`,
      );
      const data = (await response.json()) as { ok: boolean; error?: string; order?: PlacedOrder };
      if (!response.ok || !data.order) {
        setOrderError(data.error ?? "Couldn't find that order.");
        return false;
      }
      setOrder(data.order);
      return true;
    } catch {
      setOrderError("Network error. Try again in a bit.");
      return false;
    } finally {
      setStatusRefreshing(false);
    }
  }

  async function retryPayment() {
    if (!order || order.paymentMethod === "cod") return;

    if (!form.phone.trim()) {
      setOrderError("Enter the phone number used for this order to retry payment.");
      return;
    }

    setOrderError("");
    setSubmitting(true);
    try {
      await beginPayment(order.code, form.phone, order.paymentMethod);
    } catch (paymentError) {
      setOrderError(
        paymentError instanceof Error
          ? paymentError.message
          : "We couldn't open the payment page. Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  function closeCheckout() {
    setCheckoutOpen(false);
    setOrder(null);
    setOrderError("");
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const payment = params.get("payment");
    const code = params.get("code");
    if (!payment || !code) return;

    window.history.replaceState({}, "", window.location.pathname);

    let stored: { code?: string; phone?: string } | null = null;
    try {
      stored = JSON.parse(sessionStorage.getItem("lb_last_order") ?? "null") as
        | { code?: string; phone?: string }
        | null;
    } catch {
      stored = null;
    }

    if (payment === "success") {
      setToast(`Payment received for ${code}.`);
    } else {
      setToast(`Payment didn't complete for ${code}. Your order is saved.`);
    }

    if (stored?.phone && stored.code === code) {
      const phone = stored.phone;
      setForm((prev) => ({ ...prev, phone }));
      void refreshOrder(code, phone).then((found) => {
        if (found) setCheckoutOpen(true);
      });
    }
  }, []);

  return (
    <div className="site">
      <div className="grain" aria-hidden="true" />

      <div className="ticker" aria-hidden="true">
        <div className="ticker-track">
          {[0, 1].map((group) => (
            <span className="ticker-group" key={group}>
              {tickerText.map((text) => (
                <span key={text}>{text}</span>
              ))}
            </span>
          ))}
        </div>
      </div>

      <header className="nav">
        <span className="nav-note" aria-hidden="true">
          <b>Fresh</b> burgers · wraps · fries
        </span>
        <a className="nav-brand" href="#top" aria-label="Lazy Boys home">
          <span className="brand-mark">
            <img className="brand-logo" src="/logo.png" alt="Lazy Boys logo" />
          </span>
          <span className="brand-text">
            <span className="brand-word">LAZY <em>BOYS</em></span>
          </span>
        </a>
        <button className="nav-cart" onClick={() => setCartOpen(true)} aria-label={`Open bag, ${itemCount} items`}>
          <BagIcon />
          <span className="nav-cart-label">Bag</span>
          <span className="cart-count">{itemCount}</span>
        </button>
      </header>

      <main>
        <section className="hero" id="top">
          <div className="hero-inner">
            <div className="hero-copy">
              <span className="eyebrow"><i /> CASH OR CARD</span>
              <h1>
                STAY LAZY
                <br />
                <span className="hero-accent">EAT</span> <span className="hero-highlight">CRAZY</span>
              </h1>
              <p>
                Smashed burgers, warm wraps and loaded fries. Pick what you want, stay where you are — we&apos;ll
                cook it fresh and bring it to your door.
              </p>
              <div className="hero-actions">
                <a className="btn btn-dark" href="#menu">
                  Explore menu <span aria-hidden="true">→</span>
                </a>
                <button className="btn btn-ghost" onClick={() => setCartOpen(true)}>
                  View bag <BagIcon />
                </button>
              </div>
            </div>

            <div className="hero-art" aria-label="Fresh Lazy Boys burger">
              <div className="hero-photo">
                <img src="/images/hero-burger.jpg" alt="Juicy smashed beef burger from Lazy Boys" />
              </div>
              <div className="hero-caption">
                <span>MADE FRESH</span>
                <strong>Every single order.</strong>
              </div>
            </div>
          </div>
        </section>

        <section className="menu-section" id="menu">
          <div className="section-head">
            <div>
              <span className="section-kicker">THE MENU</span>
              <h2>Built for <em>the lazy.</em></h2>
              <p>Smashed burgers, warm wraps and fries made fresh when you order.</p>
            </div>
          </div>

          <div className="filters" role="tablist" aria-label="Menu categories">
            {categories.map((category) => (
              <button
                key={category.id}
                role="tab"
                aria-selected={activeCategory === category.id}
                className={`filter ${activeCategory === category.id ? "is-active" : ""}`}
                onClick={() => setActiveCategory(category.id as Filter)}
              >
                {category.label}
              </button>
            ))}
          </div>

          {visibleGroups.map((group) => (
            <div className="menu-group" key={group.id}>
              <div className="group-head">
                <div>
                  <h3>{group.title}</h3>
                  <p>{group.sub}</p>
                </div>
                <span className="group-count">
                  {group.items.length} {group.items.length === 1 ? "item" : "items"}
                </span>
              </div>

              <div className="food-grid">
                {group.items.map((item) => (
                  <article className="food-card" data-tone={item.tone} key={item.id}>
                    <div className="card-art">
                      <img src={item.image} alt={item.name} loading="lazy" />
                      {displayTag(item.tags[0]) && <span className="card-tag">{displayTag(item.tags[0])}</span>}
                    </div>
                    <div className="card-info">
                      <span className="card-category">{categoryLabel(item, categoryLabels)}</span>
                      <h3>{item.name}</h3>
                      <p>{item.desc}</p>
                      <div className="card-actions">
                        <strong className="price">{money(item.price)}</strong>
                        <button className="add-btn" onClick={() => handleCardClick(item)} aria-label={`Add ${item.name}`}>
                          <span aria-hidden="true">+</span>
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          ))}

          {visibleGroups.length === 0 && (
            <div className="menu-empty">
              <h3>Coming soon</h3>
              <p>Items in this category will appear here once they’re available.</p>
            </div>
          )}

          {visibleAddOns && (
            <div className="addons-block">
              <div className="addons-head">
                <div>
                  <span className="section-kicker">THE EXTRAS</span>
                  <h3>Make it <em>yours.</em></h3>
                </div>
                <p>A little something extra never hurt. Add these to any customisable item.</p>
              </div>
              <div className="addons-grid">
                {addOns.map((addOn) => (
                  <div className="addon-card" key={addOn.id}>
                    <div>
                      <strong>{addOn.name}</strong>
                      <small>{addOn.note}</small>
                    </div>
                    <div className="addon-right">
                      <span>+{money(addOn.price)}</span>
                      <button
                        onClick={() => {
                          const demoItem = menuItems.find((item) => item.customizable) ?? menuItems[0];
                          if (!demoItem) return;
                          setSelectedAddOns([addOn.id]);
                          setCustomizeQty(1);
                          setCustomizeItem(demoItem);
                        }}
                        aria-label={`Add ${addOn.name} to an item`}
                      >
                        +
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </main>

      <footer className="footer">
        <div className="footer-contact">
          <div className="footer-contact-copy">
            <span className="section-kicker">CONTACT</span>
            <h3>Lazy Boys</h3>
            <p>{site.hours}{site.areas ? ` • ${site.areas}` : ""}</p>
          </div>
          <div className="footer-contact-actions">
            {site.phone ? (
              <a className="btn btn-dark" href={`tel:{string(site.phone).replace(/[^\d+]/g, "")}`}>
                Call / WhatsApp: {site.phone}
              </a>
            ) : (
              <span className="footer-contact-note">Contact details coming soon. Update phone/WhatsApp in site settings.</span>
            )}
            {site.whatsapp ? (
              <a className="btn btn-ghost" href={site.whatsapp} target="_blank" rel="noreferrer">
                Open WhatsApp
              </a>
            ) : null}
            {site.instagram ? <span className="footer-contact-note">Instagram: {site.instagram}</span> : null}
          </div>
        </div>
        <div className="footer-bottom">
          <span>© {new Date().getFullYear()} Lazy Boys. Cooked fresh, delivered to your door.</span>
          <span>Cash or card • {site.hours}</span>
        </div>
      </footer>

      {itemCount > 0 && !cartOpen && !checkoutOpen && !customizeItem && (
        <button className="mobile-cart-bar" onClick={() => setCartOpen(true)}>
          <span>{itemCount} item{itemCount > 1 ? "s" : ""} in bag</span>
          <strong>{money(total)} · VIEW BAG →</strong>
        </button>
      )}

      {cartOpen && (
        <div className="overlay" onMouseDown={() => setCartOpen(false)}>
          <aside className="drawer" onMouseDown={(e) => e.stopPropagation()} aria-label="Your bag">
            <div className="drawer-head">
              <div>
                <h2>Your bag</h2>
                <span className="drawer-count">{itemCount} item{itemCount === 1 ? "" : "s"}</span>
              </div>
              <button className="icon-btn" onClick={() => setCartOpen(false)} aria-label="Close bag">✕</button>
            </div>

            {enrichedCart.length === 0 ? (
              <div className="empty-bag">
                <span className="empty-bag-mark" aria-hidden="true">+</span>
                <h3>Your bag is empty.</h3>
                <p>Add something from the menu to get started.</p>
                <button className="btn btn-dark" onClick={() => { setCartOpen(false); document.getElementById("menu")?.scrollIntoView({ behavior: "smooth" }); }}>
                  Browse the menu
                </button>
              </div>
            ) : (
              <>
                <div className="drawer-items">
                  {enrichedCart.map((line) => (
                    <div className="cart-line" key={line.key}>
                      <span className="cart-thumb"><img src={line.item.image} alt="" /></span>
                      <div className="cart-line-info">
                        <strong>{line.item.name}</strong>
                        {line.addOnNames.length > 0 && <small>+ {line.addOnNames.join(", ")}</small>}
                        <span>{money(line.unitPrice)} each</span>
                        <div className="qty-control">
                          <button onClick={() => updateQty(line.key, -1)} aria-label={`Remove one ${line.item.name}`}>−</button>
                          <b>{line.qty}</b>
                          <button onClick={() => updateQty(line.key, 1)} aria-label={`Add one ${line.item.name}`}>＋</button>
                        </div>
                      </div>
                      <div className="cart-line-right">
                        <strong>{money(line.lineTotal)}</strong>
                        <button onClick={() => updateQty(line.key, -line.qty)} aria-label={`Remove ${line.item.name}`}>✕</button>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="drawer-foot">
                  <div className="totals">
                    <div><span>Subtotal</span><strong>{money(subtotal)}</strong></div>
                    <div><span>Delivery</span><strong>{deliveryFee === 0 ? "FREE" : money(deliveryFee)}</strong></div>
                    {taxAmount > 0 && (
                      <div><span>{tax.name} ({tax.ratePercent}%)</span><strong>{money(taxAmount)}</strong></div>
                    )}
                    <div className="grand"><span>Total</span><strong>{money(total)}</strong></div>
                  </div>
                  <button className="btn btn-dark btn-wide" onClick={() => { setCartOpen(false); setOrder(null); setCheckoutOpen(true); }}>
                    CHECKOUT <span>→</span>
                  </button>
                  <small className="cod-note">Cash or card · Secure checkout</small>
                </div>
              </>
            )}
          </aside>
        </div>
      )}

      {customizeItem && (
        <div className="overlay center" onMouseDown={() => setCustomizeItem(null)}>
          <div className="modal customize-modal" role="dialog" aria-modal="true" aria-label={`Customise ${customizeItem.name}`} onMouseDown={(e) => e.stopPropagation()}>
            <button className="icon-btn modal-close" onClick={() => setCustomizeItem(null)} aria-label="Close">✕</button>
            <div className="customize-head" data-tone={customizeItem.tone}>
              <img className="customize-image" src={customizeItem.image} alt={customizeItem.name} />
              <div>
                <span className="section-kicker">{categoryLabel(customizeItem, categoryLabels)}</span>
                <h2>{customizeItem.name}</h2>
                <p>{customizeItem.desc}</p>
              </div>
            </div>
            <div className="modal-body">
              <h4>MAKE IT YOURS <span>(optional)</span></h4>
              <div className="option-list">
                {addOns.map((addOn) => {
                  const selected = selectedAddOns.includes(addOn.id);
                  return (
                    <button
                      key={addOn.id}
                      className={`option ${selected ? "is-selected" : ""}`}
                      onClick={() => toggleAddOn(addOn.id)}
                      aria-pressed={selected}
                    >
                      <span className="option-text"><strong>{addOn.name}</strong><small>{addOn.note}</small></span>
                      <span className="option-price">+{money(addOn.price)}</span>
                      <span className="option-check">{selected ? "✓" : ""}</span>
                    </button>
                  );
                })}
              </div>
              <div className="qty-row">
                <span>Quantity</span>
                <div className="qty-control">
                  <button onClick={() => setCustomizeQty((q) => Math.max(1, q - 1))} aria-label="Decrease quantity">−</button>
                  <b>{customizeQty}</b>
                  <button onClick={() => setCustomizeQty((q) => Math.min(20, q + 1))} aria-label="Increase quantity">＋</button>
                </div>
              </div>
            </div>
            <div className="modal-foot">
              <button className="btn btn-dark btn-wide" onClick={() => addToCart(customizeItem, selectedAddOns, customizeQty)}>
                ADD TO BAG · {money(customizeUnit * customizeQty)} <span>→</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {checkoutOpen && (
        <div className="overlay center" onMouseDown={closeCheckout}>
          <div className="modal checkout-modal" role="dialog" aria-modal="true" aria-label="Checkout" onMouseDown={(e) => e.stopPropagation()}>
            <button className="icon-btn modal-close" onClick={closeCheckout} aria-label="Close checkout">✕</button>

            {order ? (
              <div className="success">
                <div className="success-badge">✓</div>
                <span className="section-kicker">ORDER PLACED</span>
                <h2>{successHeading}</h2>
                <p className="success-sub">
                  Thanks, {order.customerName.split(" ")[0]}.{" "}
                  {order.paymentMethod === "cod"
                    ? "Your order is confirmed and you'll pay cash on arrival."
                    : order.paymentStatus === "paid"
                      ? "Your payment is confirmed and the kitchen has your order."
                      : order.paymentStatus === "failed"
                        ? "Your order is saved, but the payment didn't complete."
                        : "Your order is saved while payment is being completed."}
                </p>
                <div className="order-code">
                  <span>YOUR ORDER CODE</span>
                  <strong>{order.code}</strong>
                </div>
                <div className="order-payment">
                  <div>
                    <span>PAYMENT</span>
                    <strong>{paymentMethodLabel(order.paymentMethod)}</strong>
                  </div>
                  <span className={`payment-state ${order.paymentStatus}`}>
                    {paymentStatusLabel(order.paymentStatus)}
                  </span>
                </div>
                <div className="status-row">
                  <span className="status-pill">{order.status}</span>
                  <span>{order.eta}</span>
                </div>
                <div className="success-summary">
                  {order.items.map((line) => (
                    <div key={line.name}>
                      <span>{line.qty} × {line.name}{line.addOnNames.length ? ` (+${line.addOnNames.join(", ")})` : ""}</span>
                      <strong>{money(line.lineTotal)}</strong>
                    </div>
                  ))}
                  {order.taxAmount > 0 && (
                    <div><span>Tax ({order.taxRate}%)</span><strong>{money(order.taxAmount)}</strong></div>
                  )}
                  <div className="grand"><span>Total · {order.mode === "delivery" ? "Delivery" : "Pickup"}</span><strong>{money(order.total)}</strong></div>
                </div>
                {orderError && <p className="form-error">{orderError}</p>}
                {paymentNeedsAction && (
                  <button className="btn btn-dark btn-wide" onClick={() => void retryPayment()} disabled={submitting}>
                    {submitting
                      ? "OPENING PAYMENT…"
                      : `${order.paymentStatus === "failed" ? "RETRY PAYMENT" : "COMPLETE PAYMENT"} · ${money(order.total)}`}{" "}
                    <span>→</span>
                  </button>
                )}
                <button className="text-btn" onClick={() => refreshOrder(order.code, form.phone)} disabled={statusRefreshing}>
                  {statusRefreshing ? "Checking…" : "↻ Refresh order status"}
                </button>
                <button className="btn btn-dark btn-wide" onClick={closeCheckout}>Back to menu</button>
              </div>
            ) : (
              <form onSubmit={placeOrder}>
                <div className="checkout-head">
                  <span className="section-kicker">ALMOST THERE</span>
                </div>

                <div className="mode-toggle" role="group" aria-label="Order mode">
                  <button type="button" className={form.mode === "delivery" ? "is-active" : ""} onClick={() => setForm({ ...form, mode: "delivery" })}>Delivery</button>
                  <button type="button" className={form.mode === "pickup" ? "is-active" : ""} onClick={() => setForm({ ...form, mode: "pickup" })}>Pickup</button>
                </div>

                <div className="form-grid">
                  <label>Your name<input value={form.customerName} onChange={(e) => setForm({ ...form, customerName: e.target.value })} placeholder="e.g. Lazy Legend" /></label>
                  <label>Phone number<input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="10-digit mobile number" inputMode="tel" /></label>
                  {form.mode === "delivery" && (
                    <label className="full">Delivery address<textarea value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} placeholder="Flat, building, street, landmark…" rows={2} /></label>
                  )}
                </div>

                <div className="payment-picker">
                  <div className="payment-picker-head">
                    <h4>Payment</h4>
                    <span>Choose how you&apos;ll pay</span>
                  </div>
                  <div className="payment-options" role="radiogroup" aria-label="Payment method">
                    {paymentOptions.map((option) => {
                      const selected = form.paymentMethod === option.id;
                      return (
                        <button
                          key={option.id}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          className={`payment-option ${selected ? "is-active" : ""}`}
                          onClick={() => {
                            setOrderError("");
                            setForm((prev) => ({ ...prev, paymentMethod: option.id }));
                          }}
                        >
                          <span className="payment-radio" aria-hidden="true" />
                          <span className="payment-text">
                            <strong>{option.label}</strong>
                            <small>{option.note}</small>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <p className="payment-note">
                    {form.paymentMethod === "cod"
                      ? "Pay the rider when your food arrives."
                      : "You'll finish payment on the secure hosted checkout. No card details are stored on this site."}
                  </p>
                </div>

                <div className="checkout-summary">
                  {enrichedCart.map((line) => (
                    <div key={line.key}>
                      <span>{line.qty} × {line.item.name}{line.addOnNames.length ? ` (+${line.addOnNames.join(", ")})` : ""}</span>
                      <strong>{money(line.lineTotal)}</strong>
                    </div>
                  ))}
                  <div><span>Delivery</span><strong>{deliveryFee === 0 ? "FREE" : money(deliveryFee)}</strong></div>
                  {taxAmount > 0 && (
                    <div><span>{tax.name} ({tax.ratePercent}%)</span><strong>{money(taxAmount)}</strong></div>
                  )}
                  <div className="grand"><span>Total</span><strong>{money(total)}</strong></div>
                </div>

                {orderError && <p className="form-error">{orderError}</p>}
                <button className="btn btn-dark btn-wide" type="submit" disabled={submitting}>
                  {submitting
                    ? "PLACING ORDER…"
                    : form.paymentMethod === "cod"
                      ? `PLACE ORDER · ${money(total)}`
                      : `CONTINUE TO PAYMENT · ${money(total)}`}{" "}
                  <span>→</span>
                </button>
                <small className="cod-note">
                  {form.paymentMethod === "cod"
                    ? "We'll call you when it's on the way. Payment is cash at the door."
                    : "Payment opens on the provider's secure checkout. Lazy Boys never sees your card or wallet credentials."}
                </small>
              </form>
            )}
          </div>
        </div>
      )}

      {toast && <div className="toast" role="status">✓ {toast}</div>}
    </div>
  );
}

