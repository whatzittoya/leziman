/**
 * Product branding — edit here to rebrand the whole app.
 * All user-facing app name / tagline references read from this file.
 */
export const BRANDING = {
    appName: "LEZIMAN",
    shortName: "LEZ",
    tagline: "Configurable indicator & document management platform",
    /** Used in the browser tab title and metadata description. */
    metaTitle: "LEZIMAN — Configurable Form Platform",
    metaDescription: "Build custom administrative forms with indicators, dynamic columns, and Google Drive file management.",
} as const;

export type BrandingConfig = typeof BRANDING;
