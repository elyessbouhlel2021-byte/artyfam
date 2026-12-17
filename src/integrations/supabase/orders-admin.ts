// Browser-side order administration. Rights are enforced by the database
// (RLS "admin read orders" + admin_* functions that check is_admin()).
import { db, describeDbError } from "./admin-db";

export const STATUSES: { value: string; label: string }[] = [
  { value: "new", label: "En attente" },
  { value: "paid", label: "Payée" },
  { value: "shipped", label: "Expédiée" },
  { value: "delivered", label: "Livrée" },
  { value: "cancelled", label: "Annulée" },
  { value: "returned", label: "Retournée" },
];
export const SELECTABLE_STATUSES = STATUSES.filter((s) => s.value !== "returned");
export const DELETABLE_STATUSES = ["delivered", "cancelled", "returned"];
export const RETURNABLE_STATUSES = ["shipped", "delivered"];

export interface OrderLine {
  id: string;
  productName: string;
  color: string;
  size: string;
  qty: number;
  unitPrice: number;
  total: number;
  status: string;
  returnReceived: boolean | null;
  returnDefective: boolean | null;
  returnRestocked: boolean | null;
  returnNote: string;
}
export interface Order {
  key: string;
  reference: string;
  createdAt: string;
  status: string; // valeur commune, ou "mixed" si les lignes n'ont pas toutes le même statut
  name: string;
  phone: string;
  governorate: string;
  delegation: string;
  address: string;
  notes: string;
  lines: OrderLine[];
  ids: string[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  whatsappValidated: boolean;
  returnReceived: boolean | null;
  returnDefective: boolean | null;
  returnRestocked: boolean | null;
  returnNote: string;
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
  notes: string | null;
  governorate: string | null;
  delegation: string | null;
  created_at: string | null;
  reference: string | null;
  unit_price: number | string | null;
  delivery_fee: number | string | null;
  whatsapp_validated_at: string | null;
  return_received: boolean | null;
  return_defective: boolean | null;
  return_restocked: boolean | null;
  return_note: string | null;
}

const COLS =
  "id, product_id, color, size, qty, total_price, status, customer_name, customer_phone, customer_address, notes, governorate, delegation, created_at, reference, unit_price, delivery_fee, whatsapp_validated_at, return_received, return_defective, return_restocked, return_note";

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
  const validated = new Map<string, number>();
  for (const r of rows) {
    const key = r.reference ?? r.id;
    const qty = Number(r.qty);
    const total = Number(r.total_price);
    const fee = Number(r.delivery_fee ?? 0);
    const line: OrderLine = {
      id: r.id,
      productName: names.get(r.product_id) ?? "Produit supprimé",
      color: r.color ?? "",
      size: r.size ?? "",
      qty,
      unitPrice: r.unit_price === null ? (qty > 0 ? total / qty : 0) : Number(r.unit_price),
      total,
      status: r.status ?? "new",
      returnReceived: r.return_received,
      returnDefective: r.return_defective,
      returnRestocked: r.return_restocked,
      returnNote: r.return_note ?? "",
    };
    if (r.whatsapp_validated_at) validated.set(key, (validated.get(key) ?? 0) + 1);
    const ex = map.get(key);
    if (ex) {
      ex.lines.push(line);
      ex.ids.push(r.id);
      ex.subtotal += total;
      ex.deliveryFee += fee;
      ex.total += total + fee;
    } else {
      map.set(key, {
        key,
        reference: r.reference ?? "—",
        createdAt: r.created_at ?? "",
        status: r.status ?? "new",
        name: r.customer_name ?? "",
        phone: r.customer_phone ?? "",
        governorate: r.governorate ?? "",
        delegation: r.delegation ?? "",
        address: r.customer_address ?? "",
        notes: r.notes ?? "",
        lines: [line],
        ids: [r.id],
        subtotal: total,
        deliveryFee: fee,
        total: total + fee,
        whatsappValidated: false,
        returnReceived: r.return_received,
        returnDefective: r.return_defective,
        returnRestocked: r.return_restocked,
        returnNote: r.return_note ?? "",
      });
    }
  }
  const out = Array.from(map.values());
  for (const o of out) {
    o.whatsappValidated = (validated.get(o.key) ?? 0) === o.lines.length;
    // Une commande peut avoir des lignes à des statuts différents
    // (ex: un seul article retourné). On le signale avec "mixed".
    const distinctStatuses = new Set(o.lines.map((l) => l.status));
    o.status = distinctStatuses.size === 1 ? o.lines[0]!.status : "mixed";
  }
  return out;
}

function explain(error: { code?: string | undefined; message?: string | undefined }): Error {
  const m = error.message ?? "";
  if (m.includes("out_of_stock")) return new Error("Stock insuffisant pour réactiver cette commande.");
  if (m.includes("order_active")) return new Error("Suppression impossible : la commande est encore active. Elle doit être Livrée, Annulée ou Retournée.");
  if (m.includes("whatsapp_not_validated")) return new Error("Suppression impossible : la validation WhatsApp n'est pas confirmée.");
  if (m.includes("order_returned")) return new Error("Cette commande est retournée : son statut ne peut plus changer.");
  if (m.includes("use_return_for_delivered")) return new Error("Une commande livrée ne s'annule pas : utilisez « Retour ».");
  if (m.includes("order_not_returnable")) return new Error("Seule une commande Expédiée ou Livrée peut être retournée.");
  return new Error(describeDbError(error));
}

export async function setOrderStatus(ids: string[], status: string): Promise<void> {
  const { error } = await db.rpc("admin_set_order_status", { p_ids: ids, p_status: status });
  if (error) throw explain(error);
}

export async function markWhatsappValidated(ids: string[]): Promise<void> {
  const { error } = await db.rpc("admin_mark_whatsapp_validated", { p_ids: ids });
  if (error) throw explain(error);
}

export async function returnOrders(ids: string[], received: boolean, defective: boolean, note: string): Promise<void> {
  const { error } = await db.rpc("admin_return_orders", {
    p_ids: ids, p_received: received, p_defective: defective, p_note: note,
  });
  if (error) throw explain(error);
}

export async function deleteOrders(ids: string[]): Promise<void> {
  const { error } = await db.rpc("admin_delete_orders", { p_ids: ids });
  if (error) throw explain(error);
}

/** wa.me number for a Tunisian phone: digits only, 216 prefix added when missing. */
export function waNumber(phone: string): string {
  const d = phone.replace(/[^0-9+]/g, "").replace(/^\+/, "").replace(/^00/, "");
  return d.length === 8 ? "216" + d : d;
}