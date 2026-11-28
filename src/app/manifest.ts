import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Maximo Sales",
    short_name: "Maximo Sales",
    description: "Record once — update everything.",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#3f3e3e",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}
