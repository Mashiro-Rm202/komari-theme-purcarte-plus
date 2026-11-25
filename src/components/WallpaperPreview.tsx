import { useEffect, useRef } from "react";
import { Download, Minus, Plus, RotateCcw, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useWallpaperFraming } from "@/hooks/useWallpaperFraming";

interface WallpaperPreviewProps {
  image: string;
  backgroundImage: string;
  alignment: string;
  open: boolean;
  onClose: () => void;
}

const arrowMovement: Record<string, { x: number; y: number }> = {
  ArrowLeft: { x: -32, y: 0 },
  ArrowRight: { x: 32, y: 0 },
  ArrowUp: { x: 0, y: -32 },
  ArrowDown: { x: 0, y: 32 },
};

export function WallpaperPreview({ image, backgroundImage, alignment, open, onClose }: WallpaperPreviewProps) {
  const { t } = useTranslation();
  const toolbar = useRef<HTMLDivElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const { surface, adjust, reset, onPointerDown, onPointerMove, onPointerEnd } =
    useWallpaperFraming(backgroundImage, alignment, open);

  useEffect(() => {
    if (open) closeButton.current?.focus({ preventScroll: true });
  }, [open]);

  const url = new URL(image, window.location.href);
  const filename = url.pathname.split("/").at(-1) || "wallpaper";
  const sameOrigin = url.origin === window.location.origin;

  return (
    <div
      className="wallpaper-preview"
      data-open={open}
      role="dialog"
      aria-modal={open || undefined}
      aria-label={t("wallpaperPreview.open")}
      inert={!open}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          onClose();
        } else if (event.key === "Tab") {
          const controls = [...(toolbar.current?.querySelectorAll<HTMLElement>("button, a[href]") ?? [])];
          if (!controls.length) return;
          event.preventDefault();
          const index = controls.indexOf(document.activeElement as HTMLElement);
          const step = event.shiftKey ? -1 : 1;
          controls[(index + step + controls.length) % controls.length].focus();
        } else if (!event.ctrlKey && !event.metaKey && !event.altKey) {
          if (event.key === "+" || event.key === "=") {
            event.preventDefault();
            adjust(1.2);
          } else if (event.key === "-") {
            event.preventDefault();
            adjust(1 / 1.2);
          } else if (event.key === "0") {
            event.preventDefault();
            reset();
          } else if (Object.hasOwn(arrowMovement, event.key)) {
            event.preventDefault();
            adjust(1, { x: 0, y: 0 }, arrowMovement[event.key]);
          }
        }
      }}>
      <div
        ref={surface}
        className="wallpaper-preview-surface"
        aria-hidden="true"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onLostPointerCapture={onPointerEnd}
      />
      <div ref={toolbar} className="wallpaper-preview-actions">
        <button type="button" className="wallpaper-preview-action"
          aria-label={t("wallpaperPreview.zoomOut")} title={t("wallpaperPreview.zoomOut")}
          onClick={() => adjust(1 / 1.2)}>
          <Minus size={18} aria-hidden="true" />
        </button>
        <button type="button" className="wallpaper-preview-action"
          aria-label={t("wallpaperPreview.zoomIn")} title={t("wallpaperPreview.zoomIn")}
          onClick={() => adjust(1.2)}>
          <Plus size={18} aria-hidden="true" />
        </button>
        <button type="button" className="wallpaper-preview-action"
          aria-label={t("wallpaperPreview.reset")} title={t("wallpaperPreview.reset")}
          onClick={reset}>
          <RotateCcw size={16} aria-hidden="true" />
        </button>
        <a
          className="wallpaper-preview-action"
          href={image}
          download={sameOrigin ? filename : undefined}
          target={sameOrigin ? undefined : "_blank"}
          rel={sameOrigin ? undefined : "noreferrer"}
          aria-label={t("wallpaperPreview.download")}
          title={t("wallpaperPreview.download")}>
          <Download size={18} aria-hidden="true" />
          <span>{t("wallpaperPreview.download")}</span>
        </a>
        <button
          ref={closeButton}
          type="button"
          className="wallpaper-preview-action"
          onClick={onClose}
          aria-label={t("wallpaperPreview.close")}
          title={t("wallpaperPreview.close")}>
          <X size={18} aria-hidden="true" />
          <span>{t("wallpaperPreview.close")}</span>
        </button>
      </div>
    </div>
  );
}
