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
  deliveryFee: 7,
  freeDeliveryThreshold: 150,
  regions: [
    "Tunis",
    "Ariana",
    "Ben Arous",
    "Manouba",
    "Nabeul",
    "Bizerte",
    "Sousse",
    "Monastir",
    "Mahdia",
    "Sfax",
    "Kairouan",
    "Gab\u00e8s",
    "M\u00e9denine",
    "Gafsa",
    "B\u00e9ja",
    "Jendouba",
  ],
};

/** 1 EUR in TND for products bought on SHEIN (price in TND = price in EUR x this rate). */
export const EUR_TO_TND = 4;

/**
 * Official logos (files in public/brand). BASE_URL keeps them working under
 * the GitHub Pages base path (/artyfam).
 * - logoDark: used in dark mode, its background is the dark carbon tone.
 * - logoLight: used in light mode, its background is the cream tone.
 */
const BASE = import.meta.env.BASE_URL;
export const LOGOS = {
  dark: `${BASE}famelio-dark.png`,
  light: `${BASE}famelio-light.png`,
} as const;

/** Kept for compatibility with older imports; prefer LOGOS. */
export const LOGO_URL: string | null = LOGOS.light;

/** WhatsApp number in international format, digits only. Null = button disabled. */
export const WHATSAPP_NUMBER: string | null = "21627287642";

export const CONTACT = {
  email: "famelioshop@gmail.com" as string | null,
  phone: "+21627287642" as string | null,
  address: null as string | null,
  instagram: "famelioshop" as string | null,
};

export const INSTAGRAM_URL = CONTACT.instagram
  ? `https://instagram.com/${CONTACT.instagram}`
  : null;

/** WhatsApp link, optionally with a pre-filled message. */
export function whatsappLink(message?: string): string | null {
  if (!WHATSAPP_NUMBER) return null;
  return `https://wa.me/${WHATSAPP_NUMBER}${message ? `?text=${encodeURIComponent(message)}` : ""}`;
}

/** tawk.to live chat (embed.tawk.to/<propertyId>/<widgetId>). */
export const TAWK = { propertyId: "6b158521a676243cb8eda90e", widgetId: "1k96103bf" } as const;

export const PAGE_SIZE = 12;
