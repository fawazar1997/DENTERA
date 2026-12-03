import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/seo";

// Keep the control panel and the internal staff pages out of search
// engines (they're also marked noindex on the pages themselves).
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/admin",
        "/en/admin",
        "/directory/",
        "/en/directory/",
        "/bookings/",
        "/en/bookings/",
        "/prices/",
        "/en/prices/",
        "/forms/",
        "/en/forms/",
        "/supervisor/",
        "/en/supervisor/",
        "/systems/",
        "/en/systems/",
        "/finance/",
        "/en/finance/",
        "/doctor-days/",
        "/en/doctor-days/",
        "/doctor/",
        "/en/doctor/",
        "/coordinators/",
        "/en/coordinators/",
      ],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
