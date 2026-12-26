import type { MetadataRoute } from "next";

/**
 * Search engines may index only the public pages: the sign-in page (where
 * shared links land), the sample cellar and the legal pages. Everything else needs a sign-in,
 * and a view link is private (it also says noindex itself).
 * The home page ("/$" is exactly "/", "/?" is it with a parameter) and the
 * preview picture are open too: Reddit or Facebook may ask here before they
 * draw a link's preview. Signed out, the home page only leads to sign-in.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: ["/$", "/?", "/login", "/demo", "/privacy", "/terms", "/opengraph-image"], disallow: "/" },
  };
}
