import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ from: vi.fn() }));
vi.mock("../integrations/supabase/admin-db", () => ({
  db: { from: h.from },
  describeDbError: (e: { message?: string }) => e?.message ?? "db error",
}));

import { MARKET_CODE } from "../integrations/supabase/product-prices-admin";
import {
  MAX_COMBINATIONS,
  addValue,
  deleteVariants,
  countCombinations,
  generateVariants,
  saveStock,
  updateValueField,
  variantLabel,
  type OptionGroup,
  type OptionValue,
  type Variant,
} from "../integrations/supabase/product-options-admin";

type Row = Record<string, unknown>;

/* ---------- fixtures ---------- */

const val = (id: string, group_id: string, value_fr: string, sort_order = 0, hex = ""): OptionValue => ({
  id, group_id, value_fr, value_it: "", value_ar: "", value_en: "", hex, sort_order,
});
const group = (id: string, kind: "text" | "color", values: OptionValue[]): OptionGroup => ({
  id, product_id: "p1", name_fr: id, name_it: "", name_ar: "", name_en: "", kind, sort_order: 0, values,
});
const variant = (valueIds: string[], option_key = [...valueIds].sort().join("|")): Variant => ({
  id: "v-" + option_key, sku: "", is_active: true, option_key, valueIds, quantity: 0,
});

const color = group("color", "color", [
  val("c1", "color", "Rouge", 0, "#ff0000"),
  val("c2", "color", "Bleu", 1, "#0000ff"),
]);
const size = group("size", "text", [val("s1", "size", "S", 0), val("s2", "size", "M", 1)]);

beforeEach(() => {
  h.from.mockReset();
});

/* ---------- pure helpers ---------- */

describe("variantLabel", () => {
  it("joins one value per group, in group order", () => {
    expect(variantLabel(variant(["s2", "c1"]), [color, size])).toBe("Rouge / M");
  });
  it("skips groups the variant has no value for", () => {
    expect(variantLabel(variant(["s1"]), [color, size])).toBe("S");
  });
  it("falls back to 'Variante unique' when there are no options", () => {
    expect(variantLabel(variant([], "default"), [])).toBe("Variante unique");
  });
});

describe("countCombinations", () => {
  it("returns 1 for no groups (single default variant)", () => {
    expect(countCombinations([])).toBe(1);
  });
  it("multiplies value counts across groups", () => {
    expect(countCombinations([color, size])).toBe(4);
  });
  it("returns 0 if any group is empty", () => {
    expect(countCombinations([color, group("empty", "text", [])])).toBe(0);
  });
});

/* ---------- generateVariants: guards (no db access) ---------- */

describe("generateVariants: guards", () => {
  it("rejects a group without values", async () => {
    const empty = group("Matière", "text", []);
    await expect(generateVariants("p1", [color, empty], [])).rejects.toThrow(/Matière/);
    expect(h.from).not.toHaveBeenCalled();
  });

  it(`rejects more than ${MAX_COMBINATIONS} combinations`, async () => {
    const many = (id: string, n: number) =>
      group(id, "text", Array.from({ length: n }, (_, i) => val(`${id}${i}`, id, `v${i}`, i)));
    await expect(generateVariants("p1", [many("a", 15), many("b", 14)], [])).rejects.toThrow(
      /Trop de combinaisons \(210\)/,
    );
    expect(h.from).not.toHaveBeenCalled();
  });

  it("returns 0 and writes nothing when every combination already exists", async () => {
    const existing = [variant(["c1", "s1"]), variant(["c1", "s2"]), variant(["c2", "s1"]), variant(["c2", "s2"])];
    await expect(generateVariants("p1", [color, size], existing)).resolves.toBe(0);
    expect(h.from).not.toHaveBeenCalled();
  });
});

/* ---------- generateVariants: database flow ---------- */

describe("generateVariants: database flow", () => {
  let inserts: Record<string, Row[]>;
  let deletedIds: string[][];

  function setupDb(opts: { linkError?: { message: string }; insertError?: { code?: string; message: string } } = {}) {
    inserts = {};
    deletedIds = [];
    h.from.mockImplementation((table: string) => ({
      insert: (rows: Row[]) => {
        inserts[table] = rows;
        if (table === "product_variants") {
          return {
            select: async () =>
              opts.insertError
                ? { data: null, error: opts.insertError }
                : { data: rows.map((r, i) => ({ id: `new${i}`, option_key: r["option_key"] })), error: null },
          };
        }
        if (table === "product_variant_options") return Promise.resolve({ error: opts.linkError ?? null });
        return Promise.resolve({ error: null });
      },
      delete: () => ({
        in: async (_col: string, ids: string[]) => {
          deletedIds.push(ids);
          return { error: null };
        },
      }),
    }));
  }

  it("creates every combination with links, one zero stock row per variant and legacy columns", async () => {
    setupDb();
    const n = await generateVariants("p1", [color, size], []);

    expect(n).toBe(4);
    const rows = inserts["product_variants"]!;
    expect(rows).toHaveLength(4);
    expect(rows.every((r) => r["is_active"] === true && r["stock"] === 0 && r["product_id"] === "p1")).toBe(true);

    const redS = rows.find((r) => r["option_key"] === "c1|s1")!;
    expect(redS).toMatchObject({ color: "Rouge", color_hex: "#ff0000", size: "S", color_it: null, color_ar: null });

    expect(inserts["product_variant_options"]).toHaveLength(8); // 4 variants x 2 values
    expect(inserts["variant_stock"]).toHaveLength(4);
    expect(inserts["variant_stock"]!.every((r) => r["market"] === MARKET_CODE)).toBe(true);
    expect(inserts["variant_stock"]!.every((r) => r["quantity"] === 0)).toBe(true);
  });

  it("only creates the combinations that are missing", async () => {
    setupDb();
    const n = await generateVariants("p1", [color, size], [variant(["c1", "s1"])]);

    expect(n).toBe(3);
    const keys = inserts["product_variants"]!.map((r) => r["option_key"]);
    expect(keys).not.toContain("c1|s1");
    expect(keys).toEqual(expect.arrayContaining(["c1|s2", "c2|s1", "c2|s2"]));
  });

  it("creates one 'default' variant (no links) for a product without options", async () => {
    setupDb();
    const n = await generateVariants("p1", [], []);

    expect(n).toBe(1);
    expect(inserts["product_variants"]![0]).toMatchObject({ option_key: "default", color: "", size: "" });
    expect(inserts["product_variant_options"]).toBeUndefined();
    expect(inserts["variant_stock"]).toHaveLength(1);
  });

  it("rolls back the created variants if linking fails", async () => {
    setupDb({ linkError: { message: "link failed" } });

    await expect(generateVariants("p1", [color, size], [])).rejects.toThrow("link failed");
    expect(deletedIds).toEqual([["new0", "new1", "new2", "new3"]]);
    expect(inserts["variant_stock"]).toBeUndefined();
  });

  it("maps a unique-violation (23505) to a friendly message and does not link anything", async () => {
    setupDb({ insertError: { code: "23505", message: "duplicate key" } });

    await expect(generateVariants("p1", [color, size], [])).rejects.toThrow(/existent déjà/);
    expect(inserts["product_variant_options"]).toBeUndefined();
    expect(deletedIds).toEqual([]);
  });

  it("surfaces any other insert error message", async () => {
    setupDb({ insertError: { code: "42501", message: "permission denied" } });
    await expect(generateVariants("p1", [color, size], [])).rejects.toThrow("permission denied");
  });
});

/* ---------- addValue ---------- */

describe("addValue", () => {
  let inserted: Row | undefined;

  beforeEach(() => {
    inserted = undefined;
    h.from.mockImplementation(() => ({
      insert: (row: Row) => {
        inserted = row;
        return Promise.resolve({ error: null });
      },
    }));
  });

  it("rejects an empty or whitespace-only value", async () => {
    await expect(addValue(color, "   ", "#000000")).rejects.toThrow("La valeur est requise.");
    expect(h.from).not.toHaveBeenCalled();
  });

  it("rejects a duplicate, ignoring case and surrounding spaces", async () => {
    await expect(addValue(color, "  rouge ", "#00ff00")).rejects.toThrow(/existe déjà/);
    expect(h.from).not.toHaveBeenCalled();
  });

  it("rejects an invalid hex code", async () => {
    await expect(addValue(color, "Vert", "#fff")).rejects.toThrow("Code couleur invalide.");
    await expect(addValue(color, "Vert", "00ff00")).rejects.toThrow("Code couleur invalide.");
    expect(h.from).not.toHaveBeenCalled();
  });

  it("lowercases the hex and appends after the highest sort_order", async () => {
    await addValue(color, "Vert", "#00FF00");
    expect(inserted).toEqual({ group_id: "color", value_fr: "Vert", hex: "#00ff00", sort_order: 2 });
  });

  it("starts at sort_order 0 in an empty group and stores a null hex for text groups", async () => {
    await addValue(group("g", "text", []), "XL", null);
    expect(inserted).toEqual({ group_id: "g", value_fr: "XL", hex: null, sort_order: 0 });
  });

  it("truncates values to 60 characters", async () => {
    await addValue(size, "x".repeat(80), null);
    expect(String(inserted!["value_fr"])).toHaveLength(60);
  });
});

/* ---------- updateValueField ---------- */

describe("updateValueField", () => {
  let payload: Row | undefined;

  function setupUpdate(rows: { id: string }[] | null, error: { message: string } | null = null) {
    payload = undefined;
    h.from.mockImplementation(() => ({
      update: (p: Row) => {
        payload = p;
        return { eq: () => ({ select: async () => ({ data: rows, error }) }) };
      },
    }));
  }

  it("refuses to blank the French value", async () => {
    setupUpdate([{ id: "x" }]);
    await expect(updateValueField("x", "value_fr", "  ")).rejects.toThrow("La valeur est requise.");
    expect(h.from).not.toHaveBeenCalled();
  });

  it("rejects an invalid hex but accepts an empty one (stored as null)", async () => {
    setupUpdate([{ id: "x" }]);
    await expect(updateValueField("x", "hex", "red")).rejects.toThrow("Code couleur invalide.");
    await updateValueField("x", "hex", "");
    expect(payload).toEqual({ hex: null });
  });

  it("lowercases a valid hex", async () => {
    setupUpdate([{ id: "x" }]);
    await updateValueField("x", "hex", "#AABBCC");
    expect(payload).toEqual({ hex: "#aabbcc" });
  });

  it("trims the French value and stores empty translations as null", async () => {
    setupUpdate([{ id: "x" }]);
    await updateValueField("x", "value_fr", "  Rouge  ");
    expect(payload).toEqual({ value_fr: "Rouge" });
    await updateValueField("x", "value_it", "   ");
    expect(payload).toEqual({ value_it: null });
  });

  it("throws when no row was updated (RLS refusal or unknown id)", async () => {
    setupUpdate([]);
    await expect(updateValueField("x", "value_it", "Rosso")).rejects.toThrow(/Mise à jour refusée/);
  });

  it("surfaces database errors", async () => {
    setupUpdate(null, { message: "boom" });
    await expect(updateValueField("x", "value_it", "Rosso")).rejects.toThrow("boom");
  });
});

/* ---------- saveStock ---------- */

describe("saveStock", () => {
  let upserted: Row[] | undefined;
  let conflict: unknown;

  function setupUpsert(returnCount?: number, error: { message: string } | null = null) {
    upserted = undefined;
    h.from.mockImplementation(() => ({
      upsert: (rows: Row[], opts: unknown) => {
        upserted = rows;
        conflict = opts;
        return {
          select: async () => ({
            data: error ? null : rows.slice(0, returnCount ?? rows.length).map((r) => ({ variant_id: r["variant_id"] })),
            error,
          }),
        };
      },
    }));
  }

  const entry = (quantity: string, variantId = "v1") => ({ variantId, quantity });

  it("does nothing for an empty list", async () => {
    setupUpsert();
    await saveStock([]);
    expect(h.from).not.toHaveBeenCalled();
  });

  it("upserts exactly one row per variant, always on the single store market, with parsed integers", async () => {
    setupUpsert();
    await saveStock([entry(" 12 "), entry("7", "v2")]);

    expect(conflict).toEqual({ onConflict: "variant_id,market" });
    expect(upserted).toHaveLength(2);
    expect(upserted!.every((r) => r["market"] === MARKET_CODE)).toBe(true);
    expect(upserted!.some((r) => r["market"] === "IT")).toBe(false);
    const find = (v: string) => upserted!.find((r) => r["variant_id"] === v)!;
    expect(find("v1")["quantity"]).toBe(12);
    expect(find("v2")["quantity"]).toBe(7);
  });

  it("treats empty and whitespace-only fields as 0", async () => {
    setupUpsert();
    await saveStock([entry("   "), entry("", "v2")]);
    expect(upserted).toHaveLength(2);
    expect(upserted!.every((r) => r["quantity"] === 0)).toBe(true);
  });

  it("rejects decimals, negatives, text and out-of-range numbers with one generic message", async () => {
    setupUpsert();
    await expect(saveStock([entry("1.5")])).rejects.toThrow(/entier positif/);
    await expect(saveStock([entry("-1")])).rejects.toThrow(/entier positif/);
    await expect(saveStock([entry("abc")])).rejects.toThrow(/entier positif/);
    await expect(saveStock([entry("1000001")])).rejects.toThrow(/entier positif/);
    expect(h.from).not.toHaveBeenCalled();
  });

  it("rejects exponent and hex notation", async () => {
    setupUpsert();
    await expect(saveStock([entry("1e3")])).rejects.toThrow(/entier positif/);
    await expect(saveStock([entry("0x10")])).rejects.toThrow(/entier positif/);
  });
  it("accepts the upper bound (1,000,000)", async () => {
    setupUpsert();
    await saveStock([entry("1000000")]);
    expect(upserted![0]!["quantity"]).toBe(1000000);
  });

  it("writes nothing if any entry is invalid", async () => {
    setupUpsert();
    await expect(saveStock([entry("1"), entry("x", "v2")])).rejects.toThrow();
    expect(h.from).not.toHaveBeenCalled();
  });

  it("throws a rights error when fewer rows come back than were sent", async () => {
    setupUpsert(1);
    await expect(saveStock([entry("1"), entry("2", "v2")])).rejects.toThrow(/droits insuffisants/);
  });

  it("surfaces database errors", async () => {
    setupUpsert(undefined, { message: "db down" });
    await expect(saveStock([entry("1")])).rejects.toThrow("db down");
  });
});

/* ---------- deleteVariants ---------- */

describe("deleteVariants", () => {
  function setupDelete(data: { id: string }[] | null, error: { code?: string; message: string } | null = null) {
    h.from.mockImplementation(() => ({
      delete: () => ({ in: () => ({ select: async () => ({ data, error }) }) }),
    }));
  }

  it("does nothing for an empty list", async () => {
    await deleteVariants([]);
    expect(h.from).not.toHaveBeenCalled();
  });

  it("deletes when every id is removed", async () => {
    setupDelete([{ id: "a" }, { id: "b" }]);
    await expect(deleteVariants(["a", "b"])).resolves.toBeUndefined();
  });

  it("maps a foreign-key violation (23503) to a friendly message", async () => {
    setupDelete(null, { code: "23503", message: "fk violation" });
    await expect(deleteVariants(["a"])).rejects.toThrow(/commande ou un panier/);
  });

  it("surfaces any other database error", async () => {
    setupDelete(null, { code: "42501", message: "permission denied" });
    await expect(deleteVariants(["a"])).rejects.toThrow("permission denied");
  });

  it("throws when fewer rows than requested were deleted (RLS or unknown id)", async () => {
    setupDelete([{ id: "a" }]);
    await expect(deleteVariants(["a", "b"])).rejects.toThrow(/Suppression refusée/);
  });
});