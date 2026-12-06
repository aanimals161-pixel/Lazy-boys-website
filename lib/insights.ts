import { listOrders, orderStatus, type StoredOrder } from "@/lib/db";
import type { PaymentMethod, PaymentStatus } from "@/lib/payment-methods";

type ItemLine = { name: string; qty: number; lineTotal: number };

export type AdminInsights = {
  revenue: number;
  todayRevenue: number;
  weekRevenue: number;
  taxCollected: number;
  orderCount: number;
  todayOrders: number;
  averageOrderValue: number;
  deliveryOrders: number;
  pickupOrders: number;
  statusCounts: { name: string; count: number }[];
  topItems: { name: string; qty: number; revenue: number }[];
  dailySales: { label: string; date: string; revenue: number; orders: number }[];
  recentOrders: {
    code: string;
    customerName: string;
    phone: string;
    mode: string;
    address: string | null;
    items: number;
    total: number;
    status: string;
    paymentMethod: PaymentMethod;
    paymentStatus: PaymentStatus;
    createdAt: string;
  }[];
};

function dayKey(iso: string): string {
  return new Date(iso).toISOString().slice(0, 10);
}

export async function getInsights(): Promise<AdminInsights> {
  const orders = await listOrders();
  const now = new Date();
  const today = dayKey(now.toISOString());

  const revenue = orders.reduce((sum, order) => sum + order.total, 0);
  const taxCollected = orders.reduce((sum, order) => sum + order.tax_amount, 0);
  const todayOrders = orders.filter((order) => dayKey(order.created_at) === today);
  const deliveryOrders = orders.filter((order) => order.mode === "delivery").length;
  const pickupOrders = orders.filter((order) => order.mode === "pickup").length;

  const itemMap = new Map<string, { name: string; qty: number; revenue: number }>();
  for (const order of orders) {
    let parsed: ItemLine[] = [];
    try {
      parsed = JSON.parse(order.items) as ItemLine[];
    } catch {
      parsed = [];
    }
    for (const line of parsed) {
      const current = itemMap.get(line.name) ?? { name: line.name, qty: 0, revenue: 0 };
      current.qty += line.qty;
      current.revenue += line.lineTotal;
      itemMap.set(line.name, current);
    }
  }

  const daily = new Map<string, { revenue: number; orders: number }>();
  for (let offset = 6; offset >= 0; offset -= 1) {
    const date = new Date(now);
    date.setUTCDate(date.getUTCDate() - offset);
    daily.set(dayKey(date.toISOString()), { revenue: 0, orders: 0 });
  }
  for (const order of orders) {
    const key = dayKey(order.created_at);
    const bucket = daily.get(key);
    if (bucket) {
      bucket.revenue += order.total;
      bucket.orders += 1;
    }
  }
  const dailySales = [...daily.entries()].map(([date, value]) => ({
    date,
    label: new Date(`${date}T00:00:00Z`).toLocaleDateString("en-PK", {
      weekday: "short",
      timeZone: "UTC",
    }),
    ...value,
  }));

  const statusMap = new Map<string, number>();
  for (const order of orders) {
    const status = orderStatus(order).status;
    statusMap.set(status, (statusMap.get(status) ?? 0) + 1);
  }

  return {
    revenue,
    todayRevenue: todayOrders.reduce((sum, order) => sum + order.total, 0),
    weekRevenue: dailySales.reduce((sum, day) => sum + day.revenue, 0),
    taxCollected,
    orderCount: orders.length,
    todayOrders: todayOrders.length,
    averageOrderValue: orders.length ? Math.round(revenue / orders.length) : 0,
    deliveryOrders,
    pickupOrders,
    statusCounts: [...statusMap.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count),
    topItems: [...itemMap.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 6),
    dailySales,
    recentOrders: orders.slice(0, 12).map((order: StoredOrder) => {
      let count = 0;
      try {
        count = (JSON.parse(order.items) as ItemLine[]).reduce((sum, line) => sum + line.qty, 0);
      } catch {
        count = 0;
      }
      return {
        code: order.code,
        customerName: order.customer_name,
        phone: order.phone,
        mode: order.mode,
        address: order.address,
        items: count,
        total: order.total,
        status: orderStatus(order).status,
        paymentMethod: order.payment_method,
        paymentStatus: order.payment_status,
        createdAt: order.created_at,
      };
    }),
  };
}
