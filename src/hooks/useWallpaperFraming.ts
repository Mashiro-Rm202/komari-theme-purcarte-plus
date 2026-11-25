import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import type { PointerEvent } from "react";

type Point = { x: number; y: number };

type Framing = {
  size: { width: number; height: number };
  viewport: DOMRect;
  scale: number;
  offset: Point;
};

function cssLength(value: string, reference: number) {
  const length = /^(-?[\d.]+)(px|%)$/.exec(value);
  if (length) {
    const amount = Number(length[1]);
    return length[2] === "%" ? reference * amount / 100 : amount;
  }
  const combined = /^calc\((-?[\d.]+)% ([+-]) ([\d.]+)px\)$/.exec(value);
  if (combined) {
    return reference * Number(combined[1]) / 100 + Number(`${combined[2]}${combined[3]}`);
  }
  return undefined;
}

function positionOffset(value: string, room: number) {
  if (value === "left" || value === "top") return 0;
  if (value === "right" || value === "bottom") return room;
  return cssLength(value, room) ?? room / 2;
}

function readFraming(layer: HTMLElement, image: HTMLImageElement): Framing | null {
  const { naturalWidth, naturalHeight } = image;
  const viewport = layer.getBoundingClientRect();
  if (!(naturalWidth && naturalHeight && viewport.width && viewport.height)) return null;

  const css = getComputedStyle(layer);
  const [horizontal, vertical = "auto"] = css.backgroundSize.match(/calc\([^)]*\)|\S+/g) ?? ["auto"];
  let width = cssLength(horizontal, viewport.width);
  let height = cssLength(vertical, viewport.height);
  if (horizontal === "cover" || horizontal === "contain") {
    const fit = horizontal === "cover" ? Math.max : Math.min;
    const ratio = fit(viewport.width / naturalWidth, viewport.height / naturalHeight);
    width = naturalWidth * ratio;
    height = naturalHeight * ratio;
  } else {
    width ??= height === undefined ? naturalWidth : height * naturalWidth / naturalHeight;
    height ??= width * naturalHeight / naturalWidth;
  }
  if (!(width > 0 && height > 0)) return null;

  return {
    size: { width, height },
    viewport,
    scale: 1,
    offset: {
      x: positionOffset(css.backgroundPositionX, viewport.width - width),
      y: positionOffset(css.backgroundPositionY, viewport.height - height),
    },
  };
}

function limitOffset(value: number, room: number) {
  return Math.min(Math.max(0, room), Math.max(Math.min(0, room), value));
}

export function useWallpaperFraming(image: string, alignment: string, open: boolean) {
  const surface = useRef<HTMLDivElement>(null);
  const background = useRef<HTMLElement | null>(null);
  const photo = useRef<HTMLImageElement | null>(null);
  const framing = useRef<Framing | null>(null);
  const nextPaint = useRef<number | null>(null);
  const pointers = useRef(new Map<number, Point>());

  const reset = useCallback(() => {
    if (nextPaint.current !== null) {
      cancelAnimationFrame(nextPaint.current);
      nextPaint.current = null;
    }
    framing.current = null;
    const layer = background.current;
    layer?.removeAttribute("data-wallpaper-adjusted");
    layer?.style.removeProperty("--wallpaper-view-size");
    layer?.style.removeProperty("--wallpaper-view-position");
  }, []);

  useLayoutEffect(() => {
    const layer = document.getElementById("image-background");
    if (!layer || !image) return;
    background.current = layer;
    const wallpaper = new Image();
    wallpaper.src = image;
    photo.current = wallpaper;

    const observer = new ResizeObserver(([entry]) => {
      const current = framing.current;
      if (current && (entry.contentRect.width !== current.viewport.width ||
          entry.contentRect.height !== current.viewport.height)) {
        reset();
      }
    });
    observer.observe(layer);

    return () => {
      observer.disconnect();
      reset();
      photo.current = null;
      background.current = null;
    };
  }, [image, reset]);

  useLayoutEffect(() => {
    reset();
  }, [alignment, reset]);

  const adjust = useCallback((factor: number, from?: Point, to?: Point) => {
    const layer = background.current;
    if (!layer || !photo.current) return;
    const current = framing.current ?? readFraming(layer, photo.current);
    if (!current) return;

    const { viewport, size } = current;
    const center = {
      x: viewport.left + viewport.width / 2,
      y: viewport.top + viewport.height / 2,
    };
    const anchor = from ?? center;
    const target = to ?? anchor;
    const minimum = Math.min(1, viewport.width / size.width, viewport.height / size.height) * 0.8;
    const scale = Math.max(minimum, Math.min(5, current.scale * factor));
    const ratio = scale / current.scale;
    const width = size.width * scale;
    const height = size.height * scale;
    const offset = {
      x: limitOffset(
        target.x - viewport.left - (anchor.x - viewport.left - current.offset.x) * ratio,
        viewport.width - width,
      ),
      y: limitOffset(
        target.y - viewport.top - (anchor.y - viewport.top - current.offset.y) * ratio,
        viewport.height - height,
      ),
    };
    if (scale === current.scale && offset.x === current.offset.x && offset.y === current.offset.y) return;

    framing.current = { ...current, scale, offset };
    if (nextPaint.current !== null) return;
    nextPaint.current = requestAnimationFrame(() => {
      nextPaint.current = null;
      const next = framing.current;
      if (!next) return;
      layer.style.setProperty(
        "--wallpaper-view-size", `${next.size.width * next.scale}px ${next.size.height * next.scale}px`,
      );
      layer.style.setProperty(
        "--wallpaper-view-position", `${next.offset.x}px ${next.offset.y}px`,
      );
      layer.setAttribute("data-wallpaper-adjusted", "");
    });
  }, []);

  useEffect(() => {
    const area = surface.current;
    if (!area || !open) return;

    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16
        : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? area.clientHeight : 1;
      const delta = Math.max(-250, Math.min(250, event.deltaY * unit));
      adjust(Math.exp(-delta / 440), { x: event.clientX, y: event.clientY });
    };

    const pressed = pointers.current;
    area.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      area.removeEventListener("wheel", onWheel);
      for (const id of pressed.keys()) {
        if (area.hasPointerCapture(id)) area.releasePointerCapture(id);
      }
      pressed.clear();
    };
  }, [adjust, open]);

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    const pressed = pointers.current;
    if (event.button !== 0 || pressed.size >= 2) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    pressed.set(event.pointerId, { x: event.clientX, y: event.clientY });
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const pressed = pointers.current;
    const from = pressed.get(event.pointerId);
    if (!from) return;
    const to = { x: event.clientX, y: event.clientY };
    pressed.set(event.pointerId, to);

    if (pressed.size === 1) {
      adjust(1, from, to);
      return;
    }

    const [first, second] = pressed.values();
    const other = first === to ? second : first;
    const distance = Math.hypot(from.x - other.x, from.y - other.y);
    const nextDistance = Math.hypot(to.x - other.x, to.y - other.y);
    adjust(
      distance > 0 ? nextDistance / distance : 1,
      { x: (from.x + other.x) / 2, y: (from.y + other.y) / 2 },
      { x: (to.x + other.x) / 2, y: (to.y + other.y) / 2 },
    );
  }

  function onPointerEnd(event: PointerEvent<HTMLDivElement>) {
    pointers.current.delete(event.pointerId);
  }

  return { surface, adjust, reset, onPointerDown, onPointerMove, onPointerEnd };
}
