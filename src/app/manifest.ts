import type { MetadataRoute } from "next";

// The icon's letters keep inside the circle a maskable icon may be cut to.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Accords",
    short_name: "Accords",
    description: "Guitar chords and lyrics",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#fbf7ef",
    theme_color: "#fbf7ef",
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
