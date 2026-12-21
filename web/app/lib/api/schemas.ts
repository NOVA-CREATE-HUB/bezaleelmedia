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
  slug: z.string(),
  title: z.string(),
  summary: z.string(),
  cover: imageSchema.nullable(),
});
export type ServiceCard = z.infer<typeof serviceCardSchema>;

export const projectCardSchema = z.object({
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
  slug: z.string(),
  title: z.string(),
  excerpt: z.string(),
  cover: imageSchema.nullable(),
  published_at: z.string(),
  author_name: text,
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
