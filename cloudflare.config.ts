import type { CloudflareConfig } from "cf/config";

export default {
  worker: {
    name: "trainyard",
    compatibilityDate: "2026-11-27",
    // trainyard.appoly.io stays attached so earlier links (and players' saved progress) keep working.
    domains: ["paintbox.appoly.io", "trainyard.appoly.io"],
    observability: {
      enabled: true,
    },
    assets: {
      notFoundHandling: "single-page-application",
    },
  },
} satisfies CloudflareConfig;
