import type { MetadataRoute } from "next";

/** PWA manifest (Phase 5): installable on the home screen, opens standalone.
 *  background_color is the light --bg so the splash matches a light-theme
 *  launch; theme_color is the dark --bg, the pre-Phase-5 brand surface. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "NEC 2023 MasterPrep",
    short_name: "MasterPrep",
    description:
      "2023 NEC Electrical License Study System with SM-2 Spaced Repetition",
    start_url: "/",
    display: "standalone",
    background_color: "#f6f3ec",
    theme_color: "#171e2c",
    icons: [
      { src: "/icons/icon.svg", sizes: "any", type: "image/svg+xml" },
      {
        src: "/icons/icon-maskable.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "maskable",
      },
    ],
  };
}
