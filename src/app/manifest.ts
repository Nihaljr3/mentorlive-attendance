import type { MetadataRoute } from "next";

// Makes the app installable ("Add to home screen"). No offline mode:
// check-in must reach the server.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "MENTORLIVE Attendance",
    short_name: "Attendance",
    description: "Attendance and leave for the MENTORLIVE team.",
    start_url: "/", // employees land on My attendance (check-in first); admins on Overview
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#ffffff",
    theme_color: "#512b81",
    // Long-press the app icon (Android) for these. Check-in still needs the server and GPS.
    shortcuts: [
      { name: "Check in / out", short_name: "Check in", url: "/me", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
      { name: "Leave & corrections", short_name: "Leave", url: "/me/requests", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
    ],
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
