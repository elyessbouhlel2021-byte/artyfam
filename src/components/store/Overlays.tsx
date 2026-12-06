import { MessageCircle } from "lucide-react";
import { useStore } from "@/lib/store";
import { WHATSAPP_NUMBER } from "@/data/config";

export function WhatsAppButton() {
  const { t } = useStore();
  const cls = "fixed bottom-5 end-5 z-40 inline-flex h-12 w-12 items-center justify-center rounded-full shadow-soft";
  if (!WHATSAPP_NUMBER) {
    return (
      <button type="button" disabled aria-label={t.whatsapp.disabled} title={t.whatsapp.disabled}
        className={`${cls} cursor-not-allowed bg-muted text-muted-foreground`}>
        <MessageCircle className="h-5 w-5" />
      </button>
    );
  }
  return (
    <a href={`https://wa.me/${WHATSAPP_NUMBER}`} target="_blank" rel="noreferrer" aria-label={t.whatsapp.label}
      className={`${cls} bg-primary text-primary-foreground`}>
      <MessageCircle className="h-5 w-5" />
    </a>
  );
}

