import { useEffect, useState, type PointerEvent } from "react";
import { createPortal } from "react-dom";

function Zoomable({ src, alt, full, onOpen }: { src: string; alt: string; full?: boolean; onOpen?: () => void }) {
  const [on, setOn] = useState(false);
  const [pos, setPos] = useState("50% 50%");

  const move = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const clamp = (n: number) => Math.min(100, Math.max(0, n));
    setPos(`${clamp(((e.clientX - r.left) / r.width) * 100)}% ${clamp(((e.clientY - r.top) / r.height) * 100)}%`);
    
  };

  return (
    <div
      onPointerMove={move}
      
      onClick={(e) => {
        if (onOpen) onOpen();
        else { move(e as unknown as PointerEvent<HTMLDivElement>); setOn(!on); }
      }}
      className={`min-w-0 overflow-hidden rounded-xl ${full ? (on ? "touch-none cursor-zoom-out" : "cursor-zoom-in") : "cursor-zoom-in border"}`}
    >
      <img
        src={src}
        alt={alt}
        draggable={false}
        style={{ transformOrigin: pos, transform: on ? "scale(1.8)" : "scale(1)" }}
        className={`block h-auto w-auto max-w-full transition-transform duration-300 ease-out ${full ? "max-h-[90vh]" : "max-h-[calc(100vh-8rem)]"}`}
      />
    </div>
  );
}

export function ImageZoom({ src, alt }: { src: string; alt: string }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <Zoomable src={src} alt={alt} onOpen={() => setOpen(true)} />
      {open &&
        createPortal(
          <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/95 p-4">
            <Zoomable src={src} alt={alt} full />
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Fermer"
              className="absolute right-4 top-4 h-11 w-11 rounded-full bg-white text-xl text-black"
            >
              X
            </button>
          </div>,
          document.body,
        )}
    </>
  );
}
