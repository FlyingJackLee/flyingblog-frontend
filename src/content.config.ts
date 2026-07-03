import { defineCollection, z } from "astro:content";

const articleSchema = z.object({
  title: z.string(),
  summary: z.string().optional(),
  kind: z.enum(["post", "daily"]),
  category: z
    .object({
      name: z.string(),
      slug: z.string(),
    })
    .optional(),
  authors: z.array(z.string()).default([]),
  publishedAt: z.string().optional(),
  updatedAt: z.string().optional(),
  reportDate: z.string().optional(),
  seoDescription: z.string().optional(),
});

const posts = defineCollection({
  type: "content",
  schema: articleSchema,
});

const daily = defineCollection({
  type: "content",
  schema: articleSchema,
});

export const collections = { posts, daily };
