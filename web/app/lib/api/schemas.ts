import { z } from "zod";

/*
 * Public API response shapes, copied from the backend contract:
 * .claude/skills/bezaleel-api/references/public-api.md (§2 shared shapes,
 * §3 endpoints). Field names are the serializer's, in snake_case, never
 * renamed here. Once /api/schema/ is live, check these against it.
 * Unknown fields are dropped, so the backend can add fields safely.
 */

const text = z.string().nullable().optional();

export const imageSchema = z.object({
  id: z.number(),
  /** "" only for decorative images. */
  alt: z.string(),
  width: z.number(),
  height: z.number(),
  focal_point: z.object({ x: z.number(), y: z.number() }).nullable(),
  /** Ascending by width; only widths up to the original. */
  renditions: z.array(z.object({ width: z.number(), url: z.string() })).min(1),
  placeholder: text,
  caption: text,
  credit: text,
});
export type Image = z.infer<typeof imageSchema>;

export const videoSchema = z.object({
  id: z.number(),
  title: z.string(),
  provider: z.enum(["youtube", "vimeo", "file"]),
  url: z.string(),
  embed_url: z.string(),
  poster: imageSchema.nullable(),
  duration_seconds: z.number().nullable().optional(),
});
export type Video = z.infer<typeof videoSchema>;

/** Site defaults are already applied by the backend. */
export const seoSchema = z.object({
  title: text,
  description: text,
  share_image: imageSchema.nullable().optional(),
});
export type Seo = z.infer<typeof seoSchema>;

export const ctaSchema = z.object({ label: z.string(), href: z.string() });
export type Cta = z.infer<typeof ctaSchema>;

export type MenuItem = {
  label: string;
  href: string;
  open_in_new_tab: boolean;
  children: MenuItem[];
};
export const menuItemSchema: z.ZodType<MenuItem> = z.lazy(() =>
  z.object({
    label: z.string(),
    href: z.string(),
    open_in_new_tab: z.boolean().default(false),
    children: z.array(menuItemSchema).default([]),
  }),
);

export const SOCIAL_PLATFORMS = ["instagram", "youtube", "facebook", "x", "tiktok", "linkedin", "vimeo"] as const;

export const siteSchema = z.object({
  site_name: z.string(),
  tagline: text,
  logo: imageSchema.nullable().optional(),
  logo_dark: imageSchema.nullable().optional(),
  favicon: imageSchema.nullable().optional(),
  menus: z.object({
    main: z.array(menuItemSchema),
    footer: z.array(menuItemSchema),
  }),
  contact: z.object({
    email: text,
    phone: text,
    whatsapp: text,
    address: text,
    map_url: text,
  }),
  social: z.object(Object.fromEntries(SOCIAL_PLATFORMS.map((p) => [p, text])) as Record<(typeof SOCIAL_PLATFORMS)[number], typeof text>),
  seo: seoSchema,
});
export type Site = z.infer<typeof siteSchema>;

export const serviceRefSchema = z.object({ slug: z.string(), title: z.string() });
export const clientRefSchema = z.object({ name: z.string(), logo: imageSchema.nullable() });

export const serviceCardSchema = z.object({
  /** Not in the public API yet; analytics counts cards by it once it is. */
  id: z.number().int().positive().optional(),
  slug: z.string(),
  title: z.string(),
  summary: z.string(),
  cover: imageSchema.nullable(),
});
export type ServiceCard = z.infer<typeof serviceCardSchema>;

export const projectCardSchema = z.object({
  /** Not in the public API yet; analytics counts cards by it once it is. */
  id: z.number().int().positive().optional(),
  slug: z.string(),
  title: z.string(),
  client: clientRefSchema.nullable(),
  client_name: text,
  services: z.array(serviceRefSchema),
  medium: z.string(),
  year: z.number().nullable().optional(),
  location: text,
  cover: imageSchema.nullable(),
  is_featured: z.boolean(),
  is_demo: z.boolean(),
});
export type ProjectCard = z.infer<typeof projectCardSchema>;

export const clientSchema = z.object({
  name: z.string(),
  logo: imageSchema.nullable(),
  sector: text,
  website: text,
  is_demo: z.boolean(),
});
export type Client = z.infer<typeof clientSchema>;

export const testimonialSchema = z.object({
  /** Not in the public API yet; analytics counts cards by it once it is. */
  id: z.number().int().positive().optional(),
  quote: z.string(),
  author_name: z.string(),
  author_role: text,
  company: text,
  photo: imageSchema.nullable(),
  project_slug: text,
  is_demo: z.boolean(),
});
export type Testimonial = z.infer<typeof testimonialSchema>;

export const postCardSchema = z.object({
  /** Not in the public API yet; analytics counts cards by it once it is. */
  id: z.number().int().positive().optional(),
  slug: z.string(),
  title: z.string(),
  excerpt: z.string(),
  cover: imageSchema.nullable(),
  published_at: z.string(),
  author_name: text,
  // The backend's card names the byline `author`; the mock uses author_name.
  author: text,
  reading_minutes: z.number().nullable().optional(),
  is_demo: z.boolean(),
});
export type PostCard = z.infer<typeof postCardSchema>;

export const homeSchema = z.object({
  hero: z.object({
    heading: z.string(),
    subheading: text,
    video: videoSchema.nullable(),
    poster: imageSchema.nullable(),
    cta: ctaSchema.nullable(),
    secondary_cta: ctaSchema.nullable(),
  }),
  headings: z.object({
    services: text,
    services_intro: text,
    work: text,
    work_intro: text,
    clients: text,
    testimonials: text,
    journal: text,
    booking_cta: text,
    booking_cta_text: text,
  }),
  featured_projects: z.array(projectCardSchema),
  featured_services: z.array(serviceCardSchema),
  clients: z.array(clientSchema),
  testimonials: z.array(testimonialSchema),
  latest_posts: z.array(postCardSchema),
  seo: seoSchema,
});
export type Home = z.infer<typeof homeSchema>;

/* ---------- Block bodies (models.md §4, public column) ---------- */

const creditSchema = z.object({ role: z.string(), name: z.string() });
export type Credit = z.infer<typeof creditSchema>;

const knownBlockSchema = z.discriminatedUnion("type", [
  z.object({ id: z.string(), type: z.literal("heading"), value: z.object({ text: z.string(), level: z.number().int().min(2).max(4) }) }),
  z.object({ id: z.string(), type: z.literal("rich_text"), value: z.string() }),
  z.object({ id: z.string(), type: z.literal("image"), value: z.object({ image: imageSchema, caption: text }) }),
  z.object({ id: z.string(), type: z.literal("gallery"), value: z.object({ images: z.array(imageSchema) }) }),
  z.object({ id: z.string(), type: z.literal("video"), value: videoSchema }),
  z.object({ id: z.string(), type: z.literal("quote"), value: z.object({ text: z.string(), attribution: text }) }),
  z.object({ id: z.string(), type: z.literal("credits"), value: z.array(creditSchema) }),
]);
export type Block = z.infer<typeof knownBlockSchema>;

/** New block types from the backend are skipped, never a failed page. */
export const blocksSchema = z
  .array(z.unknown())
  .transform((items) => items.flatMap((item) => {
    const parsed = knownBlockSchema.safeParse(item);
    return parsed.success ? [parsed.data] : [];
  }));

/* ---------- Page endpoints (public-api.md §3) ---------- */

export function paginated<T extends z.ZodType>(item: T) {
  return z.object({
    count: z.number(),
    next: z.string().nullable(),
    previous: z.string().nullable(),
    results: z.array(item),
  });
}

export const cmsPageSchema = z.object({
  title: z.string(),
  path: z.string(),
  intro: text,
  body: blocksSchema,
  seo: seoSchema,
});
export type CmsPage = z.infer<typeof cmsPageSchema>;

export const servicesSchema = z.array(serviceCardSchema);

export const serviceDetailSchema = serviceCardSchema.extend({
  body: blocksSchema,
  projects: z.array(projectCardSchema),
  testimonials: z.array(testimonialSchema),
  seo: seoSchema,
});
export type ServiceDetail = z.infer<typeof serviceDetailSchema>;

export const projectsPageSchema = paginated(projectCardSchema);

export const projectDetailSchema = projectCardSchema.extend({
  summary: text,
  body: blocksSchema,
  gallery: z.array(imageSchema),
  videos: z.array(videoSchema),
  credits: z.array(creditSchema),
  testimonial: testimonialSchema.nullable(),
  related: z.array(projectCardSchema),
  seo: seoSchema,
});
export type ProjectDetail = z.infer<typeof projectDetailSchema>;

export const showreelSchema = z.array(videoSchema);

export const clientsPageSchema = z.object({
  clients: z.array(clientSchema),
  testimonials: z.array(testimonialSchema),
});

export const postsPageSchema = paginated(postCardSchema);

export const postDetailSchema = postCardSchema.extend({ body: blocksSchema, seo: seoSchema });
export type PostDetail = z.infer<typeof postDetailSchema>;

export const enquiryOptionsSchema = z.object({
  services: z.array(serviceRefSchema),
  budget_ranges: z.array(z.object({ id: z.number(), label: z.string() })),
  booking_intro: text,
});
export type EnquiryOptions = z.infer<typeof enquiryOptionsSchema>;

/** The project mediums the portfolio filters on. */
export const MEDIUMS = [
  { value: "video", label: "Film" },
  { value: "photo", label: "Photography" },
  { value: "mixed", label: "Film and photo" },
] as const;
