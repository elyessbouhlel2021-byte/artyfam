// Single-store configuration: FAMELIO SHOP sells only in Tunisia, in TND.
export type Currency = "TND";

export interface StoreConfig {
  /** Fixed code expected by the existing server-side order function. */
  marketCode: "TN";
  currency: Currency;
  deliveryFee: number;
  freeDeliveryThreshold: number | null;
  regions: string[];
}

export const STORE: StoreConfig = {
  marketCode: "TN",
  currency: "TND",
  deliveryFee: 8,
  freeDeliveryThreshold: 250,
  regions: [
    "Tunis", "Ariana", "Ben Arous", "Manouba", "Nabeul", "Bizerte", "Sousse",
    "Monastir", "Mahdia", "Sfax", "Kairouan", "Gab\u00e8s", "M\u00e9denine", "Gafsa", "B\u00e9ja", "Jendouba",
  ],
};

/**
 * Official logo. Place the original FAMELIO logo file at
 * public/brand/famelio-logo.png and set this to "/brand/famelio-logo.png".
 * While null, a neutral text wordmark is shown instead.
 */
export const LOGO_URL: string | null = null;

/** WhatsApp number in international format (e.g. "216XXXXXXXX"). Null = button disabled. */
export const WHATSAPP_NUMBER: string | null = null;

export const CONTACT = {
  email: null as string | null,
  phone: null as string | null,
  address: null as string | null,
};

export const PAGE_SIZE = 12;
