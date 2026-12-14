// Adds English (EN) to the FAMELIO SHOP storefront. Run from E:\artyfam.
// All files are checked first: if anything is missing, nothing is written.
import { readFileSync, writeFileSync } from "node:fs";

const files = new Map();
const load = (p) => files.get(p) ?? readFileSync(p, "utf8");
function edit(path, search, replace) {
  const before = load(path);
  const after = before.replace(search, replace);
  if (after === before) throw new Error(`Introuvable dans ${path} : ${search}`);
  files.set(path, after);
}

const EN = `const en: Dict = {
  nav: { home: "Home", shop: "Shop", categories: "Categories", contact: "Contact", faq: "FAQ", cart: "Cart", search: "Search", menu: "Menu" },
  common: {
    searchPlaceholder: "Search for a product…", viewAll: "View all", shopNow: "Discover", addToCart: "Add to cart",
    added: "Added to cart", close: "Close", back: "Back", language: "Language", market: "Market", theme: "Theme",
    lightMode: "Light mode", darkMode: "Dark mode", imagePending: "Image coming soon", new: "New", sale: "Sale",
    inStock: "In stock", lowStock: "Low stock", outOfStock: "Out of stock", previous: "Previous", next: "Next",
    page: "Page", products: "products", results: "results", logoPlaceholder: "Official logo to be added",
  },
  origin: {
    title: "Origin", all: "All", tunisia: "Tunisia", italy: "Italy",
  },
  home: {
    heroEyebrow: "Maison FAMELIO SHOP", heroTitle: "The essentials, carefully chosen.",
    heroText: "Clothing, shoes, bags and everyday objects — selected for Tunisia.",
    categories: "Our categories", newArrivals: "New arrivals", featured: "Selection", popular: "Popular categories", all: "All products",
  },
  filters: {
    title: "Filters", category: "Category", allCategories: "All", price: "Price", min: "Min", max: "Max", size: "Size",
    color: "Colour", promoOnly: "Sale items only", sort: "Sort", newest: "Newest", priceAsc: "Price: low to high",
    priceDesc: "Price: high to low", reset: "Reset filters", apply: "Apply", noResults: "No products found",
    noResultsText: "Try adjusting your filters or search.", searchFor: "Results for",
  },
  product: {
    color: "Colour", size: "Size / shoe size", quantity: "Quantity", description: "Description", related: "You may also like",
    selectSize: "Please choose a size", notFound: "Product not found", decrease: "Decrease", increase: "Increase",
  },
  cart: {
    title: "Your cart", empty: "Your cart is empty", emptyText: "Browse the shop to find something you love.",
    product: "Product", unitPrice: "Unit price", lineTotal: "Total", remove: "Remove", subtotal: "Subtotal",
    delivery: "Delivery", free: "Free", total: "Total", checkout: "Checkout", continue: "Continue shopping",
    freeFrom: "Free delivery from", remaining: "Only {amount} left for free delivery",
  },
  checkout: {
    title: "Complete your order", contact: "Delivery details", firstName: "First name", lastName: "Last name", country: "Country",
    region: "Region / province", address: "Full address", phone: "Phone", payment: "Payment method",
    cod: "Cash on delivery", codText: "You pay in cash when you receive your order.",
    summary: "Order summary", place: "Confirm order", placing: "Sending…", selectRegion: "Select",
    previewNotice: "Interface preview: no order is being saved for now.",
    previewState: "Preview state", previewSuccess: "Success", previewError: "Error",
    errorTitle: "The order could not be sent", errorText: "Error preview — please try again later.",
  },
  validation: {
    required: "This field is required", phone: "Invalid phone number", min: "Too short", fixErrors: "Please correct the highlighted fields.",
  },
  confirmation: {
    title: "Confirmation preview", reference: "Preview reference",
    text: "This is a preview of the confirmation screen. No order has been saved or sent.",
    back: "Back to the shop",
  },
  footer: {
    tagline: "A careful selection for Tunisia.", help: "Help", policies: "Information", follow: "Follow us",
    shipping: "Delivery", returns: "Returns", privacy: "Privacy", terms: "Terms and conditions", rights: "All rights reserved.",
    contactPending: "Contact details to be set up", socialPending: "Social networks coming soon",
  },
  whatsapp: { label: "WhatsApp contact", disabled: "WhatsApp coming soon" },
  pages: {
    contactTitle: "Contact", contactText: "A question about a product or an order? Write to us.",
    name: "Name", email: "Email", message: "Message", send: "Send", sentPreview: "Preview: the message is not sent yet.",
    faqTitle: "Frequently asked questions",
    faq: [
      ["How long does delivery take?", "Delivery times depend on your region. They will be given when your order is confirmed."],
      ["How do I pay for my order?", "You pay in cash on delivery."],
      ["Can I return an item?", "Yes, see our Returns page for the conditions."],
      ["Do you deliver to Italy?", "No, FAMELIO SHOP only delivers in Tunisia. Some products come from Italy but are sold in Tunisian dinars (TND)."],
    ],
    shippingTitle: "Delivery", returnsTitle: "Returns & exchanges", privacyTitle: "Privacy policy", termsTitle: "Terms of sale",
    policyPlaceholder: "Temporary content. The official text of this page will be provided and published by FAMELIO SHOP.",
  },
  notFound: { title: "Page not found", text: "The requested page does not exist.", home: "Back to home" },
};
`;

const tr = "src/i18n/translations.ts";
if (load(tr).includes("const en: Dict")) {
  console.log("L'anglais est déjà ajouté.");
  process.exit(0);
}
const eol = load(tr).includes("\r\n") ? "\r\n" : "\n";
edit(tr, "export const translations = { fr, it, ar } as const;",
  () => EN.replace(/\n/g, eol) + eol + "export const translations = { fr, it, ar, en } as const;");

const cat = "src/data/catalog.ts";
edit(cat, 'export type Lang = "fr" | "it" | "ar";', 'export type Lang = "fr" | "it" | "ar" | "en";');
// Demo data: English reuses the French text.
edit(cat, /\bfr: ("(?:[^"\\]|\\.)*"|`[^`]*`),(\s*)/g, "fr: $1,$2en: $1,$2");

edit("src/components/store/bits.tsx", '<option value="it">IT</option>',
  (m) => `${m}<option value="en">EN</option>`);

edit("src/components/store/Catalog.tsx", 'Record<"fr" | "it" | "ar", string>', 'Record<"fr" | "it" | "ar" | "en", string>');

edit("src/lib/shop.ts", 'ar: "ar" }', 'ar: "ar", en: "en" }');

const sf = "src/integrations/supabase/storefront.ts";
// Database content has no English column yet: show the French text.
edit(sf, "ar: ar ?? fallback }", "ar: ar ?? fallback, en: fr ?? fallback }");
edit(sf, 'ar: "تخفيض" }', 'ar: "تخفيض", en: "Sale" }');

const co = "src/routes/checkout.tsx";
edit(co, 'Record<"fr" | "it" | "ar", string>', 'Record<"fr" | "it" | "ar" | "en", string>');
const errors = [
  ["Un articolo del carrello non è più disponibile", "An item in your cart is no longer available in the requested quantity. Please update your cart."],
  ["Questa combinazione colore/taglia", "This colour/size combination no longer exists."],
  ["Un prodotto del carrello non è più in vendita", "A product in your cart is no longer on sale."],
  ["Un prodotto del carrello non è venduto", "A product in your cart is not sold in this country."],
];
for (const [it, en] of errors) {
  edit(co, new RegExp(`^([ \\t]*)(it: "${it})`, "m"), (_m, sp, rest) => `${sp}en: "${en}",${eol}${sp}${rest}`);
}

for (const [path, content] of files) writeFileSync(path, content, "utf8");
console.log(`OK : ${files.size} fichiers modifiés.`);
