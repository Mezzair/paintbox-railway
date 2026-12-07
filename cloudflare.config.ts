import type { CloudflareConfig } from "cf/config";

export default {
  worker: {
    name: "trainyard",
    compatibilityDate: "2026-11-27",
    domains: ["trainyard.appoly.io"],
    observability: {
      enabled: true,
    },
    assets: {
      notFoundHandling: "single-page-application",
    },
  },
} satisfies CloudflareConfig;
