import type { MetadataRoute } from "next";
import { OWNER_APP_DESCRIPTION, OWNER_APP_NAME, OWNER_APP_SHORT_NAME } from "../lib/brand";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: OWNER_APP_NAME,
    short_name: OWNER_APP_SHORT_NAME,
    description: OWNER_APP_DESCRIPTION,    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#F4F6F9",
    theme_color: "#2563EB",
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
