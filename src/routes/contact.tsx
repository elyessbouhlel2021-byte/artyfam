import { createFileRoute } from "@tanstack/react-router";
import { Instagram, Mail, MessageCircle } from "lucide-react";
import { useState } from "react";
import { seo } from "@/lib/seo";
import { useStore } from "@/lib/store";
import { CONTACT, INSTAGRAM_URL, WHATSAPP_NUMBER, whatsappLink } from "@/data/config";
import { PageHeader } from "@/components/store/bits";

export const Route = createFileRoute("/contact")({
  head: () =>
    seo("Contact", "Contactez FAMELIO SHOP pour toute question sur un produit ou une commande."),
  component: Contact,
});

function Contact() {
  const { t } = useStore();
  const [sent, setSent] = useState(false);
  const f =
    "mt-1.5 h-12 w-full rounded-md border border-input bg-background px-3 text-base transition hover:border-gold focus:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm";
  const wa = whatsappLink("Bonjour FAMELIO SHOP, j'ai une question.");
  const email = CONTACT.email;
  const row =
    "flex min-h-14 items-center gap-4 rounded-xl border bg-card p-4 transition hover:border-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
  const iconBox =
    "inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-secondary text-secondary-foreground";
  const hasChannels = Boolean(email || (WHATSAPP_NUMBER && wa) || INSTAGRAM_URL);

  return (
    <>
      <PageHeader title={t.pages.contactTitle} subtitle={t.pages.contactText} />
      <div
        className={
          hasChannels
            ? "container-page grid gap-10 py-10 md:py-14 lg:grid-cols-[1fr_22rem] lg:gap-16"
            : "container-page max-w-xl py-10 md:py-14"
        }
      >
        <form
          className="space-y-5 rounded-xl border bg-card p-5 md:p-8"
          onSubmit={(e) => {
            e.preventDefault();
            setSent(true);
          }}
        >
          <label className="block text-sm font-medium">
            {t.pages.name}
            <input required autoComplete="name" className={f} />
          </label>
          <label className="block text-sm font-medium">
            {t.pages.email}
            <input required type="email" autoComplete="email" className={f} />
          </label>
          <label className="block text-sm font-medium">
            {t.pages.message}
            <textarea required rows={5} className={`${f} h-auto py-3`} />
          </label>
          <button className="inline-flex h-12 items-center rounded-md bg-primary px-8 text-sm font-semibold text-primary-foreground shadow-sm transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
            {t.pages.send}
          </button>
          {sent && (
            <p role="status" className="text-sm text-muted-foreground">
              {t.pages.sentPreview}
            </p>
          )}
        </form>

        {hasChannels && (
          <aside aria-label="Contact" className="space-y-3">
            {WHATSAPP_NUMBER && wa && (
              <a href={wa} target="_blank" rel="noreferrer" className={row}>
                <span className={iconBox}>
                  <MessageCircle className="h-5 w-5" />
                </span>
                <span>
                  <span className="block text-sm font-semibold">WhatsApp</span>
                  <span className="block text-sm text-muted-foreground" dir="ltr">
                    {`+${WHATSAPP_NUMBER}`}
                  </span>
                </span>
              </a>
            )}
            {email && (
              <a href={`mailto:${email}`} className={row}>
                <span className={iconBox}>
                  <Mail className="h-5 w-5" />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold">Email</span>
                  <span className="block truncate text-sm text-muted-foreground">{email}</span>
                </span>
              </a>
            )}
            {INSTAGRAM_URL && (
              <a href={INSTAGRAM_URL} target="_blank" rel="noreferrer" className={row}>
                <span className={iconBox}>
                  <Instagram className="h-5 w-5" />
                </span>
                <span>
                  <span className="block text-sm font-semibold">Instagram</span>
                </span>
              </a>
            )}
          </aside>
        )}
      </div>
    </>
  );
}
