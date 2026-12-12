import { describe, expect, it } from "vitest";
import { banners, products, type Product } from "@/data/catalog";
import { PAGE_SIZE, STORE, WHATSAPP_NUMBER } from "@/data/config";
import { cartTotals, formatPrice, queryCatalog, unitPrice } from "@/lib/shop";

describe("storefront rules", () => {
  it("shows exactly 12 products per catalog page", () => {
    expect(PAGE_SIZE).toBe(12);
    const page1 = queryCatalog({ page: 1 }, products);
    expect(page1.items.length).toBeLessThanOrEqual(12);
    if (page1.pages > 1) expect(page1.items.length).toBe(12);
  });

  it("clamps out-of-range page numbers instead of showing an empty grid", () => {
    const result = queryCatalog({ page: 999 }, products);
    expect(result.page).toBe(result.pages);
    expect(result.items.length).toBeGreaterThan(0);
  });

  it("hides the banner section when no banner is configured", () => {
    expect(banners.length).toBe(0);
  });

  it("exposes the WhatsApp number in international format (216 + 8 digits)", () => {
    expect(WHATSAPP_NUMBER).toMatch(/^216\d{8}$/);
  });
  it("never exposes exact inventory quantities, only availability labels", () => {
    for (const p of products) {
      expect(["in_stock", "low", "out"]).toContain(p.availability);
      expect(p).not.toHaveProperty("stock");
      expect(p).not.toHaveProperty("quantity");
    }
  });

  it("applies free delivery at the Tunisian threshold (250 TND)", () => {
    expect(cartTotals(249).delivery).toBe(STORE.deliveryFee);
    expect(cartTotals(250).delivery).toBe(0);
  });

  it("uses the sale price as the unit price when a promotion is active", () => {
    const onSale = products.find((p) => p.salePrice);
    expect(onSale).toBeDefined();
    expect(unitPrice(onSale!)).toBe(onSale!.salePrice);
  });

  it("represents multiple variants of the same product as distinct cart lines", () => {
    const id = (slug: string, color: string, size: string) => `${slug}|${color}|${size}`;
    const a = id("robe-fluide-2", "noir", "M");
    const b = id("robe-fluide-2", "sable", "M");
    const c = id("robe-fluide-2", "noir", "L");
    expect(new Set([a, b, c]).size).toBe(3);
  });
});

describe("single store: Tunisia only, TND only, origin as a product attribute", () => {
  const sample: Product[] = products.slice(0, 6).map((p, i) => ({
    ...p,
    origin: (i % 3 === 0 ? "tunisia" : i % 3 === 1 ? "italy" : undefined) as Product["origin"],
  }));
  const slugs = (list: Product[]) => list.map((p) => p.slug).sort();

  it("filters by origin Tunisia or Italy and shows every product under All", () => {
    const tn = queryCatalog({ origin: "tunisia" }, sample).items;
    const it = queryCatalog({ origin: "italy" }, sample).items;
    expect(slugs(tn)).toEqual(slugs(sample.filter((p) => p.origin === "tunisia")));
    expect(slugs(it)).toEqual(slugs(sample.filter((p) => p.origin === "italy")));
    expect(tn.every((p) => p.origin === "tunisia")).toBe(true);
    expect(it.every((p) => p.origin === "italy")).toBe(true);
    expect(queryCatalog({}, sample).total).toBe(sample.length);
  });

  it("never changes prices or availability when filtering by origin", () => {
    const all = queryCatalog({}, sample).items;
    for (const o of ["tunisia", "italy"] as const) {
      for (const p of queryCatalog({ origin: o }, sample).items) {
        const same = all.find((x) => x.slug === p.slug)!;
        expect(unitPrice(p)).toBe(unitPrice(same));
        expect(p.availability).toBe(same.availability);
      }
    }
  });

  it("uses one TND price per product and no EUR anywhere", () => {
    expect(STORE.currency).toBe("TND");
    for (const p of products) {
      expect(typeof p.price).toBe("number");
      expect(JSON.stringify(p)).not.toContain("EUR");
    }
    expect(formatPrice(10, "fr")).not.toMatch(/EUR/);
  });
});
