import { Link } from "@tanstack/react-router";
import { Instagram, Mail, MessageCircle } from "lucide-react";
import { useStore } from "@/lib/store";
import { CONTACT, INSTAGRAM_URL, WHATSAPP_NUMBER, whatsappLink } from "@/data/config";
import { Logo } from "./bits";

export function Footer() {
  const { t } = useStore();
  const l =
    "inline-flex min-h-9 items-center text-sm text-primary-foreground/75 transition hover:text-primary-foreground dark:text-secondary-foreground/80 dark:hover:text-secondary-foreground";
  const icon =
    "inline-flex h-11 w-11 items-center justify-center rounded-full border border-current/20 transition hover:border-current/60 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
  const wa = whatsappLink("Bonjour FAMELIO SHOP, j'ai une question.");
  const email = CONTACT.email;
  return (
    <footer className="mt-8 bg-primary text-primary-foreground dark:bg-secondary dark:text-secondary-foreground md:mt-12">
      <div className="container-page grid gap-10 py-12 sm:grid-cols-2 md:py-16 lg:grid-cols-[1.4fr_1fr_1fr_1.2fr]">
        <div>
          <Logo tone="cream" />
          <p className="mt-4 max-w-xs text-sm leading-relaxed opacity-75">{t.footer.tagline}</p>
        </div>
        <div>
          <h3 className="eyebrow mb-3">{t.nav.shop}</h3>
          <ul>
            <li>
              <Link to="/shop" className={l}>
                {t.common.viewAll}
              </Link>
            </li>
          </ul>
        </div>
        <div>
          <h3 className="eyebrow mb-3">{t.footer.policies}</h3>
          <ul>
            <li>
              <Link to="/shipping" className={l}>
                {t.footer.shipping}
              </Link>
            </li>
            <li>
              <Link to="/returns" className={l}>
                {t.footer.returns}
              </Link>
            </li>
            <li>
              <Link to="/privacy" className={l}>
                {t.footer.privacy}
              </Link>
            </li>
            <li>
              <Link to="/terms" className={l}>
                {t.footer.terms}
              </Link>
            </li>
            <li>
              <Link to="/faq" className={l}>
                {t.nav.faq}
              </Link>
            </li>
          </ul>
        </div>
        <div>
          <h3 className="eyebrow mb-3">{t.footer.help}</h3>
          <ul className="text-sm">
            <li>
              <Link to="/contact" className={l}>
                {t.nav.contact}
              </Link>
            </li>
            {email && (
              <li>
                <a href={`mailto:${email}`} className={l}>
                  {email}
                </a>
              </li>
            )}
            {WHATSAPP_NUMBER && wa && (
              <li>
                <a
                  href={wa}
                  target="_blank"
                  rel="noreferrer"
                  className={l}
                  dir="ltr"
                >{`+${WHATSAPP_NUMBER}`}</a>
              </li>
            )}
          </ul>
          <h3 className="eyebrow mb-3 mt-6">{t.footer.follow}</h3>
          <div className="flex gap-2">
            {wa && (
              <a
                href={wa}
                target="_blank"
                rel="noreferrer"
                aria-label="WhatsApp"
                title="WhatsApp"
                className={icon}
              >
                <MessageCircle className="h-4 w-4" />
              </a>
            )}
            {INSTAGRAM_URL && (
              <a
                href={INSTAGRAM_URL}
                target="_blank"
                rel="noreferrer"
                aria-label="Instagram"
                title="Instagram"
                className={icon}
              >
                <Instagram className="h-4 w-4" />
              </a>
            )}
            {email && (
              <a href={`mailto:${email}`} aria-label="Email" title={email} className={icon}>
                <Mail className="h-4 w-4" />
              </a>
            )}
          </div>
        </div>
      </div>
      <div className="border-t border-current/10">
        <div className="container-page py-5 text-xs opacity-60">
          © 2026 FAMELIO SHOP. {t.footer.rights}
        </div>
      </div>
    </footer>
  );
}
