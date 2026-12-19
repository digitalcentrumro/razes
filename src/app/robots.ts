import type { MetadataRoute } from "next";

/** A Răzeș installation holds a commons' private register: nothing in it is for search engines. */
export default function robots(): MetadataRoute.Robots {
  return { rules: [{ userAgent: "*", disallow: "/" }] };
}
