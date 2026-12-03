import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Anmol Sandesh — अनमोल संदेश",
    short_name: "Anmol Sandesh",
    description:
      "Anmol Sandesh is a mobile-first Indian digital newspaper and news publishing platform.",
    start_url: "/",
    display: "standalone",
    background_color: "#faf8f5",
    theme_color: "#8b1e1e",
    orientation: "portrait-primary",
    lang: "hi",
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
        purpose: "maskable",
      },
    ],
  };
}
