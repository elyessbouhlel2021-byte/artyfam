// Browser-side order administration. Rights are enforced by the database
// (RLS "admin read orders" + admin_set_order_status checks is_admin()).
import { db, describeDbError } from "./admin-db";

export const STATUSES: { value: string; label: string }[] = [
  { value: "new", label: "Nouvelle" },
  { value: "paid", label: "Payée" },
  { value: "shipped", label: "Expédiée" },
  { value: "delivered", label: "Livrée" },
  { value: "cancelled", label: "Annulée" },
];

export interface OrderLine {
  id: string;
  productName: string;
  color: string;
  size: string;
  qty: number;
  unitPrice: number;
  total: number;
}
export interface Order {
  key: string;
  reference: string;
  createdAt: string;
  market: "TN" | "IT";
  status: string;
  name: string;
  phone: string;
  address: string;
  lines: OrderLine[];
  ids: string[];
  total: number;
}

interface RawOrder {
  id: string;
  product_id: string;
  color: string | null;
  size: string | null;
  qty: number;
  total_price: number | string;
  status: string | null;
  customer_name: string | null;
  customer_phone: string | null;
  customer_address: string | null;
  created_at: string | null;
  reference: string | null;
  market: string | null;
  unit_price: number | string | null;
}

const COLS =
  "id, product_id, color, size, qty, total_price, status, customer_name, customer_phone, customer_address, created_at, reference, market, unit_price";

export async function listOrders(): Promise<Order[]> {
  const { data, error } = await db.from("orders").select(COLS).order("created_at", { ascending: false }).limit(500);
  if (error) throw new Error(describeDbError(error));
  const rows = (data ?? []) as RawOrder[];

  const names = new Map<string, string>();
  const pids = Array.from(new Set(rows.map((r) => r.product_id)));
  if (pids.length > 0) {
    const p = await db.from("products").select("id, name_fr").in("id", pids);
    if (p.error) throw new Error(describeDbError(p.error));
    for (const x of (p.data ?? []) as { id: string; name_fr: string }[]) names.set(x.id, x.name_fr);
  }

  const map = new Map<string, Order>();
  for (const r of rows) {
    const key = r.reference ?? r.id;
    const qty = Number(r.qty);
    const total = Number(r.total_price);
    const line: OrderLine = {
      id: r.id,
      productName: names.get(r.product_id) ?? "Produit supprimé",
      color: r.color ?? "",
      size: r.size ?? "",
      qty,
      unitPrice: r.unit_price === null ? (qty > 0 ? total / qty : 0) : Number(r.unit_price),
      total,
    };
    const ex = map.get(key);
    if (ex) {
      ex.lines.push(line);
      ex.ids.push(r.id);
      ex.total += total;
    } else {
      map.set(key, {
        key,
        reference: r.reference ?? "—",
        createdAt: r.created_at ?? "",
        market: r.market === "IT" ? "IT" : "TN",
        status: r.status ?? "new",
        name: r.customer_name ?? "",
        phone: r.customer_phone ?? "",
        address: r.customer_address ?? "",
        lines: [line],
        ids: [r.id],
        total,
      });
    }
  }
  return Array.from(map.values());
}

export async function setOrderStatus(ids: string[], status: string): Promise<void> {
  const { error } = await db.rpc("admin_set_order_status", { p_ids: ids, p_status: status });
  if (error) {
    if (error.message.includes("out_of_stock")) {
      throw new Error("Stock insuffisant pour réactiver cette commande.");
    }
    throw new Error(describeDbError(error));
  }
}