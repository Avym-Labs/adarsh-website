import "server-only";
import { io } from "next/cache";
import { getLocale } from "next-intl/server";
import { cache } from "react";
import { z } from "zod";
import { activities as fallbackActivities } from "@/data/activities";
import { classTree as fallbackClassTree } from "@/data/classes";
import { notices as fallbackNotices } from "@/data/notices";
import { people as fallbackPeople } from "@/data/people";
import { posts as fallbackPosts } from "@/data/posts";
import { testimonials as fallbackTestimonials } from "@/data/testimonials";
import { createPublicSupabaseClient } from "@/lib/supabase/public";
import { translatedJson, translatedText, type ContentLocale } from "@/lib/i18n/content";
import { addStaffMetrics, teachingCategories } from "@/lib/staff";
import type {
  Activity,
  ClassNode,
  ImageAsset,
  Notice,
  Post,
  StaffProfile,
  Testimonial,
  TimelineItem,
} from "@/types";
import type { Database, Json } from "@/types/database";
import type { SupabaseClient } from "@supabase/supabase-js";

export type LiveData<T> = {
  data: T;
  source: "supabase" | "fixtures";
};

export type SiteSettings = Database["public"]["Tables"]["site_settings"]["Row"];

export type BlogCategory = {
  id: string;
  name: string;
  slug: string;
};

export type BlogPostSummary = Omit<Post, "content_json"> & {
  category_id: string | null;
  category_slug: string;
};

export type BlogPost = BlogPostSummary & {
  content_json: Json;
};

export type BlogData = {
  posts: BlogPostSummary[];
  categories: BlogCategory[];
};

type QueryResult<T> = {
  data: T | null;
  error: { code?: string; message: string } | null;
};

type PublicQuery<T> = (
  client: SupabaseClient<Database>,
  locale: ContentLocale,
) => PromiseLike<QueryResult<T>>;

function contentLocale(locale: string): ContentLocale {
  return locale === "gu" || locale === "hi" ? locale : "en";
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

const fallbackBlogCategories: BlogCategory[] = Array.from(
  new Map(fallbackPosts.map((post) => [slugify(post.category), post.category])).entries(),
).map(([slug, name]) => ({ id: slug, name, slug }));

const fallbackBlogData: BlogData = {
  categories: fallbackBlogCategories,
  posts: fallbackPosts.map((post) => {
    const categorySlug = slugify(post.category);
    return {
      ...post,
      category_id: categorySlug,
      category_slug: categorySlug,
    };
  }),
};

function excerptContent(excerpt: string) {
  return {
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text: excerpt }] }],
  };
}

function mapBlogPost(
  row: Database["public"]["Tables"]["posts"]["Row"],
  category?: BlogCategory,
  locale: ContentLocale = "en",
): BlogPost {
  return {
    id: row.id,
    title: translatedText(row.translations, locale, "title", row.title),
    slug: row.slug,
    cover_url: row.cover_url,
    excerpt: translatedText(row.translations, locale, "excerpt", row.excerpt),
    category: category?.name ?? "Uncategorized",
    category_id: row.category_id,
    category_slug: category?.slug ?? "uncategorized",
    author: row.author_name?.trim() || "Adarsh School",
    published_at: row.published_at ?? row.created_at,
    content_json: translatedJson(row.translations, locale, "content_json", row.content_json),
  };
}

async function readPublicData<T>(
  name: string,
  fallback: T,
  query: PublicQuery<T>,
): Promise<LiveData<T>> {
  const client = createPublicSupabaseClient();
  if (!client) return { data: fallback, source: "fixtures" };

  const locale = contentLocale(await getLocale());
  await io();

  let result: QueryResult<T>;
  try {
    result = await query(client, locale as ContentLocale);
  } catch (error) {
    console.error(`[public-data] Failed to load ${name}`, error);
    throw new Error(`Failed to load ${name} from Supabase`, { cause: error });
  }

  if (result.error) {
    console.error(`[public-data] Failed to load ${name} (${result.error.code ?? "unknown"})`);
    throw new Error(`Failed to load ${name} from Supabase: ${result.error.message}`);
  }

  return {
    data: result.data ?? fallback,
    source: result.data === null ? "fixtures" : "supabase",
  };
}

export const getBlogData = cache(async () =>
  readPublicData<BlogData>("published blog posts", fallbackBlogData, async (client, locale) => {
    const postResult = await client
      .from("posts")
      .select(
        "id, title, slug, cover_url, excerpt, category_id, author_name, published_at, created_at, translations",
      )
      .eq("status", "published")
      .not("published_at", "is", null)
      .lte("published_at", new Date().toISOString())
      .order("published_at", { ascending: false });

    if (postResult.error) return { data: null, error: postResult.error };

    const postRows = postResult.data ?? [];
    const categoryIds = Array.from(
      new Set(postRows.flatMap((post) => (post.category_id ? [post.category_id] : []))),
    );
    let categoryRows: Array<{
      id: string;
      name: string;
      slug: string;
      translations: Json;
    }> = [];
    if (categoryIds.length > 0) {
      const categoryResult = await client
        .from("categories")
        .select("id, name, slug, translations")
        .eq("is_active", true)
        .in("id", categoryIds)
        .order("display_order", { ascending: true });
      if (categoryResult.error) return { data: null, error: categoryResult.error };
      categoryRows = categoryResult.data ?? [];
    }

    const categories = categoryRows.map((row) => ({
      id: row.id,
      name: translatedText(row.translations, locale, "name", row.name),
      slug: row.slug,
    }));
    const categoryById = new Map(categories.map((category) => [category.id, category]));
    const posts: BlogPostSummary[] = postRows.map((row) => {
      const category = row.category_id ? categoryById.get(row.category_id) : undefined;
      return {
        id: row.id,
        title: translatedText(row.translations, locale, "title", row.title),
        slug: row.slug,
        cover_url: row.cover_url,
        excerpt: translatedText(row.translations, locale, "excerpt", row.excerpt),
        category: category?.name ?? "Uncategorized",
        category_id: row.category_id,
        category_slug: category?.slug ?? "uncategorized",
        author: row.author_name?.trim() || "Adarsh School",
        published_at: row.published_at ?? row.created_at,
      };
    });

    return { data: { posts, categories }, error: null };
  }),
);

export const getBlogPost = cache(async (slug: string): Promise<BlogPost | null> => {
  const client = createPublicSupabaseClient();
  if (!client) {
    const fallbackSummary = fallbackBlogData.posts.find((post) => post.slug === slug);
    const fallbackPost = fallbackPosts.find((post) => post.slug === slug);
    return fallbackSummary && fallbackPost
      ? { ...fallbackSummary, content_json: excerptContent(fallbackPost.excerpt) }
      : null;
  }

  await io();
  const locale = contentLocale(await getLocale());
  const { data, error } = await client
    .from("posts")
    .select("*")
    .eq("slug", slug)
    .eq("status", "published")
    .not("published_at", "is", null)
    .lte("published_at", new Date().toISOString())
    .maybeSingle();

  if (error) {
    console.error(`[public-data] Failed to load blog post (${error.code})`);
    throw new Error(`Failed to load blog post from Supabase: ${error.message}`);
  }
  if (!data) return null;

  let category: BlogCategory | undefined;
  if (data.category_id) {
    const categoryResult = await client
      .from("categories")
      .select("id, name, slug, translations")
      .eq("id", data.category_id)
      .eq("is_active", true)
      .maybeSingle();
    if (categoryResult.error) {
      console.error(
        `[public-data] Failed to load category for blog post (${categoryResult.error.code})`,
      );
      throw new Error(`Failed to load category for blog post: ${categoryResult.error.message}`);
    }
    if (categoryResult.data) {
      category = {
        ...categoryResult.data,
        name: translatedText(
          categoryResult.data.translations,
          locale,
          "name",
          categoryResult.data.name,
        ),
      };
    }
  }
  return mapBlogPost(data, category, locale);
});

export const getPeople = cache(async (fallback: StaffProfile[] = fallbackPeople) => {
  await io();
  const [staffResult, settingsResult] = await Promise.all([
    readPublicData<StaffProfile[]>("staff", fallback, async (client, locale) => {
      const baseColumns =
        "id, name, category, subject, qualification, joining_year, photo_url, bio, display_order, is_active, translations";
      let result: {
        data: Array<
          Omit<Database["public"]["Tables"]["staff"]["Row"], "previous_experience" | "is_demo" | "created_at" | "updated_at"> & {
            previous_experience?: number;
          }
        > | null;
        error: { code?: string; message: string } | null;
      } = await client
        .from("staff")
        .select(`${baseColumns}, previous_experience`)
        .eq("is_active", true)
        .order("display_order", { ascending: true });

      if (result.error?.code === "42703") {
        result = await client
          .from("staff")
          .select(baseColumns)
          .eq("is_active", true)
          .order("display_order", { ascending: true });
      }

      return {
        data:
          result.data?.map((row) => ({
            id: row.id,
            name: translatedText(row.translations, locale, "name", row.name),
            category: row.category,
            subject: row.subject
              ? translatedText(row.translations, locale, "subject", row.subject)
              : undefined,
            qualification: translatedText(
              row.translations,
              locale,
              "qualification",
              row.qualification,
            ),
            joining_year: row.joining_year,
            previous_experience: row.previous_experience ?? 0,
            photo_url: row.photo_url,
            bio: translatedText(row.translations, locale, "bio", row.bio),
            display_order: row.display_order,
            is_active: row.is_active,
          })) ?? null,
        error: result.error,
      };
    }),
    getSiteSettings(),
  ]);
  const now = new Date();
  const average = settingsResult.data?.avg_students_per_year ?? 150;
  const teaching = settingsResult.data?.teaching_categories ?? teachingCategories;

  return {
    ...staffResult,
    data: staffResult.data.map((person) => addStaffMetrics(person, average, now, teaching)),
  };
});

export function getNotices(fallback: Notice[] = fallbackNotices) {
  return readPublicData<Notice[]>("notices", fallback, async (client, locale) => {
    const result = await client
      .from("notices")
      .select("*")
      .eq("is_published", true)
      .order("is_pinned", { ascending: false })
      .order("date", { ascending: false });

    return {
      data:
        result.data?.map((row) => ({
          id: row.id,
          title: translatedText(row.translations, locale, "title", row.title),
          file_url: row.file_url ?? undefined,
          date: row.date,
          is_pinned: row.is_pinned,
        })) ?? null,
      error: result.error,
    };
  });
}

export function getActivities(fallback: Activity[] = fallbackActivities) {
  return readPublicData<Activity[]>("events and activities", fallback, async (client, locale) => {
    const result = await client
      .from("events")
      .select("*")
      .eq("is_published", true)
      .eq("kind", "activity")
      .order("display_order", { ascending: true })
      .order("date", { ascending: false });

    return {
      data:
        result.data?.map((row) => ({
          id: row.id,
          title: translatedText(row.translations, locale, "title", row.title),
          date: row.date.slice(0, 10),
          description: translatedText(row.translations, locale, "description", row.description),
          cover_url: row.cover_url,
          category: translatedText(row.translations, locale, "category", row.category),
        })) ?? null,
      error: result.error,
    };
  });
}

export function getTestimonials(fallback: Testimonial[] = fallbackTestimonials) {
  return readPublicData<Testimonial[]>("testimonials", fallback, async (client, locale) => {
    const result = await client
      .from("testimonials")
      .select("*")
      .eq("is_visible", true)
      .order("display_order", { ascending: true });

    return {
      data:
        result.data?.map((row) => ({
          id: row.id,
          name: row.name,
          role: translatedText(row.translations, locale, "role", row.role),
          batch_year: row.batch_year ?? undefined,
          text: translatedText(row.translations, locale, "text", row.text),
          photo_url: row.photo_url,
          type: row.type,
          is_visible: row.is_visible,
        })) ?? null,
      error: result.error,
    };
  });
}

export type Alumni = {
  id: string;
  name: string;
  batch: number | null;
  achievement: string;
  photo_url: string;
  display_order: number;
};

export function getAlumni(fallback: Alumni[] = []) {
  return readPublicData<Alumni[]>("alumni", fallback, async (client, locale) => {
    const result = await client
      .from("alumni")
      .select("*")
      .eq("is_visible", true)
      .order("display_order", { ascending: true });

    return {
      data:
        result.data?.map((row) => ({
          id: row.id,
          name: row.name,
          batch: row.batch,
          achievement: translatedText(row.translations, locale, "achievement", row.achievement),
          photo_url: row.photo_url,
          display_order: row.display_order,
        })) ?? null,
      error: result.error,
    };
  });
}

export function getGalleryImages(fallback: ImageAsset[] = []) {
  return readPublicData<ImageAsset[]>("gallery", fallback, async (client, locale) => {
    const albumResult = await client
      .from("gallery_albums")
      .select("id, title, cover_url, display_order, translations")
      .eq("is_published", true)
      .order("display_order", { ascending: true });

    if (albumResult.error) return { data: null, error: albumResult.error };
    const albums = albumResult.data ?? [];
    if (albums.length === 0) return { data: [], error: null };

    const albumIds = albums.map((album) => album.id);
    const imageResult = await client
      .from("gallery_images")
      .select("id, album_id, image_url, alt_text, display_order, translations")
      .in("album_id", albumIds)
      .order("display_order", { ascending: true });

    if (imageResult.error) return { data: null, error: imageResult.error };

    const albumTitles = new Map(
      albums.map((album) => [
        album.id,
        translatedText(album.translations, locale, "title", album.title),
      ]),
    );
    const albumOrder = new Map(albums.map((album, index) => [album.id, index]));
    const images = (imageResult.data ?? []).slice().sort((left, right) => {
      const leftAlbum = albumOrder.get(left.album_id) ?? 0;
      const rightAlbum = albumOrder.get(right.album_id) ?? 0;
      return leftAlbum - rightAlbum || left.display_order - right.display_order;
    });
    const albumIdsWithImages = new Set(images.map((image) => image.album_id));
    const items: ImageAsset[] = [];

    for (const album of albums) {
      const albumTitle = albumTitles.get(album.id) || "School gallery image";
      const albumImages = images.filter((image) => image.album_id === album.id);
      if (albumImages.length > 0) {
        for (const image of albumImages) {
          items.push({
            src: image.image_url,
            alt: translatedText(
              image.translations,
              locale,
              "alt_text",
              image.alt_text || albumTitle,
            ),
          });
        }
      } else if (!albumIdsWithImages.has(album.id) && album.cover_url?.trim()) {
        items.push({
          src: album.cover_url,
          alt: albumTitle,
        });
      }
    }

    return {
      data: items,
      error: null,
    };
  });
}

export function getClassTree(fallback: ClassNode[] = fallbackClassTree) {
  return readPublicData<ClassNode[]>("classes", fallback, async (client, locale) => {
    const [classResult, streamResult, subjectResult] = await Promise.all([
      client
        .from("classes")
        .select("*")
        .eq("is_active", true)
        .eq("kind", "grade")
        .order("display_order", { ascending: true }),
      client
        .from("streams")
        .select("*")
        .eq("is_active", true)
        .order("display_order", { ascending: true }),
      client
        .from("subjects")
        .select("*")
        .eq("is_active", true)
        .order("display_order", { ascending: true }),
    ]);

    const error = classResult.error ?? streamResult.error ?? subjectResult.error;
    if (error) return { data: null, error };

    const grades = new Map<string, ClassNode>();
    for (const row of classResult.data ?? []) {
      grades.set(row.id, {
        id: row.id,
        title: translatedText(row.translations, locale, "name", row.name),
        kind: "grade",
        grade_level: row.grade_level ?? undefined,
        description:
          translatedText(row.translations, locale, "description", row.description) || undefined,
        children: [],
      });
    }

    const streams = new Map<string, ClassNode>();
    for (const row of streamResult.data ?? []) {
      streams.set(row.id, {
        id: row.id,
        title: translatedText(row.translations, locale, "name", row.name),
        kind: "stream",
        children: [],
      });
    }

    const subjects = new Map<string, ClassNode>();
    for (const row of subjectResult.data ?? []) {
      subjects.set(row.id, {
        id: row.id,
        title: translatedText(row.translations, locale, "name", row.name),
        kind: "subject",
        syllabus_url: row.syllabus_url ?? undefined,
      });
    }

    for (const row of streamResult.data ?? []) {
      const node = streams.get(row.id);
      if (!node) continue;
      const parent = row.parent_id ? streams.get(row.parent_id) : grades.get(row.class_id ?? "");
      parent?.children?.push(node);
    }

    for (const row of subjectResult.data ?? []) {
      const node = subjects.get(row.id);
      if (!node) continue;
      const parent = row.parent_id
        ? subjects.get(row.parent_id)
        : row.stream_id
          ? streams.get(row.stream_id)
          : grades.get(row.class_id ?? "");
      parent?.children?.push(node);
    }

    return { data: [...grades.values()], error: null };
  });
}

export const getSiteSettings = cache(async () => {
  return readPublicData<SiteSettings | null>("site settings", null, async (client, locale) => {
    const result = await client.from("site_settings").select("*").eq("id", true).maybeSingle();
    return {
      data: result.data
        ? {
            ...result.data,
            motto: translatedText(result.data.translations, locale, "motto", result.data.motto),
            vision: translatedText(result.data.translations, locale, "vision", result.data.vision),
            mission: translatedText(
              result.data.translations,
              locale,
              "mission",
              result.data.mission,
            ),
            trust_name: translatedText(
              result.data.translations,
              locale,
              "trust_name",
              result.data.trust_name,
            ),
            trust_quote: translatedText(
              result.data.translations,
              locale,
              "trust_quote",
              result.data.trust_quote,
            ),
            stats: translatedJson(result.data.translations, locale, "stats", result.data.stats),
            contact_info: translatedJson(
              result.data.translations,
              locale,
              "contact_info",
              result.data.contact_info,
            ),
            timeline_items: translatedJson(
              result.data.translations,
              locale,
              "timeline_items",
              result.data.timeline_items,
            ),
          }
        : null,
      error: result.error,
    };
  });
});

const statSchema = z.object({
  id: z.enum(["students", "teachers", "years", "results"]),
  value: z.number().int().nonnegative(),
  suffix: z.string(),
});

const timelineSchema = z.array(
  z.object({
    id: z.string(),
    date: z.string(),
    title: z.string(),
    description: z.string(),
  }),
);
const statsSchema = z.array(statSchema);

function parseSetting<T>(value: unknown, schema: z.ZodType<T>, settingName: string): T {
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    console.error(`[public-data] Invalid site_settings.${settingName}`, parsed.error.issues);
    throw new Error(`Invalid site_settings.${settingName}`);
  }
  return parsed.data;
}

export function getSiteStats(
  settings: SiteSettings | null,
  fallback: readonly z.infer<typeof statSchema>[],
) {
  if (!settings) return fallback;
  if (!Array.isArray(settings.stats)) return parseSetting(settings.stats, statsSchema, "stats");
  if (settings.stats.length === 0) return settings.is_demo ? fallback : [];
  return parseSetting(settings.stats, statsSchema, "stats");
}

export function getTimelineItems(
  settings: SiteSettings | null,
  fallback: readonly TimelineItem[],
): TimelineItem[] {
  if (!settings) return [...fallback];
  if (!Array.isArray(settings.timeline_items)) {
    return parseSetting(settings.timeline_items, timelineSchema, "timeline_items");
  }
  if (settings.timeline_items.length === 0) return settings.is_demo ? [...fallback] : [];
  return parseSetting(settings.timeline_items, timelineSchema, "timeline_items");
}

export function getContactSetting(
  settings: SiteSettings | null,
  key: "address" | "phone" | "email" | "office_hours" | "map_url",
): string | undefined {
  if (!settings) return undefined;
  if (
    typeof settings.contact_info !== "object" ||
    settings.contact_info === null ||
    Array.isArray(settings.contact_info)
  ) {
    console.error("[public-data] Invalid site_settings.contact_info");
    throw new Error("Invalid site_settings.contact_info");
  }

  const value = settings.contact_info[key];
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value !== "string") {
    console.error(`[public-data] Invalid site_settings.contact_info.${key}`);
    throw new Error(`Invalid site_settings.contact_info.${key}`);
  }
  return value;
}

export function getSocialLinks<T extends { key: string; href: string }>(
  settings: SiteSettings | null,
  fallback: readonly T[],
): Array<{ key: T["key"]; href: string }> {
  if (!settings) return fallback.map(({ key, href }) => ({ key, href }));
  const socialLinks = settings.social_links;
  if (typeof socialLinks !== "object" || socialLinks === null || Array.isArray(socialLinks)) {
    console.error("[public-data] Invalid site_settings.social_links");
    throw new Error("Invalid site_settings.social_links");
  }

  return fallback.map(({ key, href }) => {
    const value = socialLinks[key];
    if (value === undefined || value === null || (typeof value === "string" && !value.trim())) {
      return { key, href };
    }
    if (typeof value !== "string") {
      console.error(`[public-data] Invalid site_settings.social_links.${key}`);
      throw new Error(`Invalid site_settings.social_links.${key}`);
    }

    const parsedUrl = z
      .string()
      .url()
      .refine((url) => ["http:", "https:"].includes(new URL(url).protocol))
      .safeParse(value.trim());
    if (!parsedUrl.success) {
      console.error(`[public-data] Invalid site_settings.social_links.${key}`);
      throw new Error(`Invalid site_settings.social_links.${key}`);
    }
    return { key, href: parsedUrl.data };
  });
}
