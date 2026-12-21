// Each screen area answers its own mock endpoints (see server.mjs).
import analytics from "./analytics.mjs";
import content from "./content.mjs";
import media from "./media.mjs";
import portal from "./portal.mjs";
import site from "./site.mjs";
import tracking from "./tracking.mjs";

export const AREAS = [portal, content, media, site, analytics];
// Answered before sign-in checks: the analytics collector and its test hook.
export const PUBLIC_AREAS = [tracking];
