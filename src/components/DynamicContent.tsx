import { type ReactNode, useCallback, useMemo, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { useAppConfig } from "@/config/hooks";
import { WallpaperPreviewContext } from "@/contexts/WallpaperPreviewContext";
import { useIsMobile } from "@/hooks/useMobile";
import { useTheme } from "@/hooks/useTheme";
import { WallpaperPreview } from "./WallpaperPreview";

function getLibraryKind(value: string): "pc" | "pe" | null {
  if (!value) return null;
  try {
    const url = new URL(value, window.location.href);
    if (url.hostname !== "pic.ollamafrp.dpdns.org" || url.search) return null;
    if (["/pc", "/pc.php"].includes(url.pathname)) return "pc";
    if (["/pe", "/pe.php"].includes(url.pathname)) return "pe";
  } catch {
    return null;
  }
  return null;
}

const hashString = (value: string) => {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
};

const getPseudoRandomUrl = (urls: string[], cacheKey: string) => {
  if (urls.length <= 1) return urls[0] || "";

  const shuffledUrls = urls
    .map((url, index) => ({
      url,
      index,
      weight: hashString(`${cacheKey}|${url}|${index}`),
    }))
    .sort((a, b) => a.weight - b.weight || a.index - b.index)
    .map((item) => item.url);
  const storageKey = `purcarte-bg-cycle:${hashString(cacheKey).toString(36)}`;

  try {
    const storedIndex = Number(localStorage.getItem(storageKey));
    const currentIndex =
      Number.isInteger(storedIndex) && storedIndex >= 0
        ? storedIndex % shuffledUrls.length
        : 0;
    localStorage.setItem(
      storageKey,
      String((currentIndex + 1) % shuffledUrls.length)
    );
    return shuffledUrls[currentIndex];
  } catch {
    return shuffledUrls[0];
  }
};

export function DynamicContent({ children }: { children: ReactNode }) {
  const config = useAppConfig();
  const isMobile = useIsMobile();
  const { appearance } = useTheme();
  const { pathname } = useLocation();
  const [resolvedWallpaper, setResolvedWallpaper] = useState<{ source: string; url: string }>();
  const [preview, setPreview] = useState({ image: "", open: false });
  const returnFocus = useRef<HTMLElement | null>(null);

  // 缓存随机选择的背景 URL，避免每次父组件重渲染时重新随机导致背景闪烁
  const cachedUrlsRef = useRef<Record<string, string>>({});

  const getUrlFromConfig = useCallback(
    (urls: string) => {
      if (!urls) return "";

      // 使用 urls + appearance 作为缓存 key，只有配置值真正变化时才重新随机
      const cacheKey = `${urls}|${appearance}`;
      if (cacheKey in cachedUrlsRef.current) {
        return cachedUrlsRef.current[cacheKey];
      }

      const themes = urls.split("|").map((theme) => theme.trim());
      const themeIndex = appearance === "dark" ? 1 : 0;
      const selectedTheme =
        themes.length > themeIndex ? themes[themeIndex] : themes[0] || "";
      const themeUrls = selectedTheme
        .split(",")
        .map((u) => u.trim())
        .filter(Boolean);
      const result = getPseudoRandomUrl(themeUrls, cacheKey);
      cachedUrlsRef.current[cacheKey] = result;
      return result;
    },
    [appearance]
  );

  const backgroundMode = config.backgroundMode || "image";

  // 使用具体的原始值作为依赖，而非整个 config 对象，避免无关配置变化触发重计算
  const bgImage = config.backgroundImage;
  const bgImageMobile = config.backgroundImageMobile;
  const videoBgUrl = config.videoBackgroundUrl;
  const videoBgUrlMobile = config.videoBackgroundUrlMobile;
  const solidColorBg = config.solidColorBackground;
  const mainWidth = config.mainWidth;
  const enableBlur = config.enableBlur;
  const blurValue = config.blurValue;
  const blurBackgroundColor = config.blurBackgroundColor;
  const bgAlignment = config.backgroundAlignment;

  const imageUrl = useMemo(() => {
    if (backgroundMode !== "image") return "";
    return isMobile && bgImageMobile
      ? getUrlFromConfig(bgImageMobile)
      : getUrlFromConfig(bgImage);
  }, [bgImage, bgImageMobile, isMobile, getUrlFromConfig, backgroundMode]);

  const libraryKind = getLibraryKind(imageUrl);
  useEffect(() => {
    if (!libraryKind) return;
    const request = new AbortController();
    const resolveWallpaper = async () => {
      try {
        const response = await fetch(`/wallpaper-api/v1/random?kind=${libraryKind}`, {
          method: "HEAD",
          cache: "no-store",
          signal: request.signal,
        });
        const url = new URL(response.url);
        if (!response.ok || url.origin !== window.location.origin ||
            !url.pathname.startsWith(`/wallpaper-api/v1/files/${libraryKind}/`) ||
            !response.headers.get("content-type")?.startsWith("image/")) {
          throw new Error("Wallpaper picker did not return an image");
        }
        if (!request.signal.aborted) setResolvedWallpaper({ source: imageUrl, url: url.href });
      } catch {
        if (!request.signal.aborted) setResolvedWallpaper({ source: imageUrl, url: "" });
      }
    };
    void resolveWallpaper();
    return () => request.abort();
  }, [libraryKind, imageUrl]);

  const matchingWallpaper = resolvedWallpaper?.source === imageUrl ? resolvedWallpaper : undefined;
  const displayImage = libraryKind ? (matchingWallpaper ? matchingWallpaper.url || imageUrl : "") : imageUrl;
  const previewImage = libraryKind ? matchingWallpaper?.url : imageUrl;
  const previewOpen = pathname === "/" && preview.open;
  const backgroundImage = previewOpen ? preview.image : displayImage;

  const showPreview = useCallback(() => {
    if (!previewImage) return;
    try {
      const url = new URL(previewImage, window.location.href);
      if (!["http:", "https:"].includes(url.protocol)) return;
      returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setPreview({ image: previewImage, open: true });
    } catch {
      return;
    }
  }, [previewImage]);

  const closePreview = useCallback(() => {
    setPreview((current) => current.open ? { ...current, open: false } : current);
  }, []);

  useEffect(() => {
    if (pathname !== "/") closePreview();
  }, [pathname, closePreview]);

  useEffect(() => {
    if (!previewOpen && returnFocus.current) {
      returnFocus.current.focus({ preventScroll: true });
      returnFocus.current = null;
    }
  }, [previewOpen]);

  const videoUrl = useMemo(() => {
    if (backgroundMode !== "video") return "";
    return isMobile && videoBgUrlMobile
      ? getUrlFromConfig(videoBgUrlMobile)
      : getUrlFromConfig(videoBgUrl);
  }, [videoBgUrl, videoBgUrlMobile, isMobile, getUrlFromConfig, backgroundMode]);

  const solidColor = useMemo(() => {
    if (backgroundMode !== "solidColor") return "";
    return solidColorBg || "";
  }, [solidColorBg, backgroundMode]);

  const dynamicStyles = useMemo(() => {
    const styles: string[] = [];

    styles.push(`--main-width: ${mainWidth}vw;`);
    styles.push(`--body-background-url: url(${JSON.stringify(backgroundImage)});`);
    styles.push(`--purcarte-blur: ${enableBlur ? blurValue : 0}px;`);

    const colors = blurBackgroundColor.split("|").map((color) => color.trim());
    if (colors.length >= 2) {
      styles.push(`--card-light: ${colors[0]};`);
      styles.push(`--card-dark: ${colors[1]};`);
    } else if (colors.length === 1) {
      styles.push(`--card-light: ${colors[0]};`);
      styles.push(`--card-dark: ${colors[0]};`);
    }

    return `:root { ${styles.join(" ")} }`;
  }, [mainWidth, enableBlur, blurValue, blurBackgroundColor, backgroundImage]);

  useEffect(() => {
    const imageBackground = document.getElementById("image-background");
    const videoBackground = document.getElementById(
      "video-background"
    ) as HTMLVideoElement;
    const [size, position] = bgAlignment
      .split(",")
      .map((s) => s.trim());

    if (imageBackground) {
      if (backgroundMode === "solidColor" && solidColor) {
        imageBackground.style.backgroundImage = "none";
        imageBackground.style.backgroundColor = solidColor;
      } else if (backgroundMode === "image" && backgroundImage) {
        imageBackground.style.backgroundColor = "";
        imageBackground.style.backgroundImage = `url(${JSON.stringify(backgroundImage)})`;
        imageBackground.style.backgroundSize = size;
        imageBackground.style.backgroundPosition = position;
      } else {
        imageBackground.style.backgroundImage = "none";
        imageBackground.style.backgroundColor = "";
      }
    }

    if (videoBackground) {
      if (backgroundMode === "video" && videoUrl) {
        videoBackground.src = videoUrl;
        videoBackground.style.objectFit = size;
        videoBackground.style.objectPosition = position;
        videoBackground.style.display = "block";
      } else {
        videoBackground.src = "";
        videoBackground.style.display = "none";
      }
    }
  }, [
    backgroundImage,
    videoUrl,
    solidColor,
    backgroundMode,
    bgAlignment,
  ]);

  return (
    <WallpaperPreviewContext.Provider
      value={pathname === "/" && imageUrl ? {
        open: showPreview,
        status: previewImage ? "ready" : matchingWallpaper ? "unavailable" : "loading",
      } : null}>
      <style>{dynamicStyles}</style>
      <div className="wallpaper-preview-content" data-preview={previewOpen} inert={previewOpen}>
        <div className="fade-in">{children}</div>
      </div>
      {preview.image && (
        <WallpaperPreview
          image={preview.image}
          backgroundImage={backgroundImage}
          alignment={bgAlignment}
          open={previewOpen}
          onClose={closePreview}
        />
      )}
    </WallpaperPreviewContext.Provider>
  );
}
