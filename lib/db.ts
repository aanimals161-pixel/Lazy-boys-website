import { randomBytes, randomUUID } from "node:crypto";
import type { OnlinePaymentMethod, PaymentMethod, PaymentStatus } from "@/lib/payment-methods";
import { SupabaseRequestError, eq, insertRows, rpc, selectRows, updateRows } from "@/lib/supabase";

export type OrderMode = "delivery" | "pickup";

export type StoredOrder = {
  id: string;
  code: string;
  customer_name: string;
  phone: string;
  mode: OrderMode;
  address: string | null;
  notes: string | null;
  items: string;
  subtotal: number;
  delivery_fee: number;
  tax_amount: number;
  tax_rate: number;
  total: number;
  status: string;
  admin_status: string | null;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  payment_ref: string | null;
  paid_at: string | null;
  created_at: string;
};

export type PublicOrder = {
  code: string;
  customerName: string;
  phone: string;
  mode: OrderMode;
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
  paymentStatus: PaymentStatus;
  paidAt: string | null;
  createdAt: string;
};

export type PaymentIntent = {
  token: string;
  order_code: string;
  provider: string;
  method: OnlinePaymentMethod;
  amount: number;
  status: PaymentStatus;
  provider_ref: string | null;
  created_at: string;
  updated_at: string;
  paid_at: string | null;
};

function makeCode(): string {
  const stamp = Date.now().toString(36).toUpperCase().slice(-4);
  const suffix = Math.floor(Math.random() * 900 + 100);
  return `LB-${stamp}${suffix}`;
}

function isUniqueViolation(error: unknown): boolean {
  return error instanceof SupabaseRequestError && error.code === "23505";
}

export async function createOrder(input: {
  customerName: string;
  phone: string;
  mode: OrderMode;
  address: string | null;
  notes: string | null;
  items: { name: string; qty: number; addOnNames: string[]; lineTotal: number }[];
  subtotal: number;
  deliveryFee: number;
  taxAmount: number;
  taxRate: number;
  total: number;
  paymentMethod: PaymentMethod;
}): Promise<StoredOrder> {
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const order: StoredOrder = {
      id: randomUUID(),
      code: makeCode(),
      customer_name: input.customerName,
      phone: input.phone,
      mode: input.mode,
      address: input.address,
      notes: input.notes,
      items: JSON.stringify(input.items),
      subtotal: input.subtotal,
      delivery_fee: input.deliveryFee,
      tax_amount: input.taxAmount,
      tax_rate: input.taxRate,
      total: input.total,
      status: "Received",
      admin_status: null,
      payment_method: input.paymentMethod,
      payment_status: input.paymentMethod === "cod" ? "unpaid" : "pending",
      payment_ref: null,
      paid_at: null,
      created_at: new Date().toISOString(),
    };

    try {
      const rows = await insertRows<StoredOrder>("orders", [order]);
      return rows[0] ?? order;
    } catch (error) {
      if (isUniqueViolation(error) && attempt < 5) continue;
      throw error;
    }
  }

  throw new Error("Could not generate a unique order code.");
}

export async function getOrderByCode(code: string): Promise<StoredOrder | undefined> {
  const rows = await selectRows<StoredOrder>("orders", [eq("code", code.toUpperCase())]);
  return rows[0];
}

export async function listOrders(): Promise<StoredOrder[]> {
  return selectRows<StoredOrder>("orders", ["order=created_at.desc"]);
}

export async function setOrderStatus(
  code: string,
  status: string,
): Promise<StoredOrder | undefined> {
  const rows = await updateRows<StoredOrder>("orders", [eq("code", code.toUpperCase())], {
    admin_status: status,
  });
  return rows[0];
}

export async function createPaymentIntent(input: {
  orderCode: string;
  provider: string;
  method: OnlinePaymentMethod;
  amount: number;
}): Promise<PaymentIntent> {
  const token = randomBytes(24).toString("hex");
  const rows = await rpc<PaymentIntent[]>("create_payment_intent", {
    p_token: token,
    p_order_code: input.orderCode.toUpperCase(),
    p_provider: input.provider,
    p_method: input.method,
    p_amount: input.amount,
  });

  const intent = rows[0];
  if (!intent) throw new Error("The payment session could not be created.");
  return intent;
}

export async function getPaymentIntent(token: string): Promise<PaymentIntent | undefined> {
  const rows = await selectRows<PaymentIntent>("payment_intents", [eq("token", token)]);
  return rows[0];
}

export async function completePaymentIntent(
  token: string,
  outcome: "paid" | "failed",
): Promise<{ intent: PaymentIntent; order: StoredOrder | undefined } | undefined> {
  const rows = await rpc<PaymentIntent[]>("complete_payment_intent", {
    p_token: token,
    p_outcome: outcome,
  });
  const intent = rows[0];
  if (!intent) return undefined;

  const order = await getOrderByCode(intent.order_code);
  return { intent, order };
}

export function orderStatus(order: StoredOrder): { status: string; eta: string } {
  if (order.admin_status) {
    return {
      status: order.admin_status,
      eta: "Updated by the Lazy Boys team.",
    };
  }

  const minutes = (Date.now() - Date.parse(order.created_at)) / 60000;

  if (minutes < 2) {
    return { status: "Order received", eta: "We've got it. Counting down with you." };
  }
  if (minutes < 10) {
    return { status: "In the kitchen", eta: "Smashing, tossing, packing… the good stuff." };
  }
  if (minutes < 22) {
    return {
      status: order.mode === "delivery" ? "Out for delivery" : "Ready for pickup",
      eta: order.mode === "delivery" ? "Rider is on the way." : "Come through, it's hot.",
    };
  }
  return { status: "Completed", eta: "Hope it was bussin'. Order again!" };
}

export function toPublicOrder(order: StoredOrder): PublicOrder {
  const live = orderStatus(order);
  return {
    code: order.code,
    customerName: order.customer_name,
    phone: order.phone,
    mode: order.mode,
    address: order.address,
    notes: order.notes,
    items: JSON.parse(order.items) as PublicOrder["items"],
    subtotal: order.subtotal,
    deliveryFee: order.delivery_fee,
    taxAmount: order.tax_amount,
    taxRate: order.tax_rate,
    total: order.total,
    status: live.status,
    eta: live.eta,
    paymentMethod: order.payment_method,
    paymentStatus: order.payment_status,
    paidAt: order.paid_at,
    createdAt: order.created_at,
  };
}
