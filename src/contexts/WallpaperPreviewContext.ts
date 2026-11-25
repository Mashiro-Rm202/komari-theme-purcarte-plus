import { createContext } from "react";

type WallpaperPreviewControl = {
  open: () => void;
  status: "loading" | "ready" | "unavailable";
};

export const WallpaperPreviewContext = createContext<WallpaperPreviewControl | null>(null);
