import { connection } from "next/server";
import {
  deleteAlbumAction,
  deleteGalleryImageAction,
  saveAlbumAction,
  saveGalleryImageAction,
} from "@/app/admin/gallery/actions";
import { DeleteRecordButton } from "@/components/admin/delete-record-button";
import { MediaUploadField } from "@/components/admin/media-upload-field";
import { TranslationTabs } from "@/components/admin/translation-tabs";
import { Button } from "@/components/ui/button";
import { requireAdminRole } from "@/lib/admin/auth";
import type { Json } from "@/types/database";

type Album = {
  id: string;
  title: string;
  slug: string;
  description: string;
  cover_url: string | null;
  is_published: boolean;
  display_order: number;
  translations: Json;
};
type GalleryImage = {
  id: string;
  album_id: string;
  image_url: string;
  alt_text: string;
  display_order: number;
  translations: Json;
};

function AlbumFields({ album }: { album?: Album }) {
  return (
    <>
      {album && <input type="hidden" name="id" value={album.id} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <TranslationTabs
          fields={[
            { key: "title", label: "Title", required: true, maxLength: 160 },
            { key: "description", label: "Description", multiline: true, maxLength: 2000 },
          ]}
          englishValues={{ title: album?.title ?? "", description: album?.description ?? "" }}
          translations={album?.translations}
        />
        <label className="text-sm font-medium">
          Slug
          <input
            required
            pattern="[a-z0-9]+(-[a-z0-9]+)*"
            maxLength={160}
            name="slug"
            defaultValue={album?.slug}
            className="mt-1 min-h-10 w-full rounded-lg border border-input bg-background px-3"
          />
        </label>
        <MediaUploadField
          label="Album cover"
          name="cover_url"
          value={album?.cover_url ?? ""}
          folder="gallery"
          kind="image"
        />
        <label className="text-sm font-medium">
          Display order
          <input
            type="number"
            min={0}
            name="display_order"
            defaultValue={album?.display_order ?? 0}
            className="mt-1 min-h-10 w-full rounded-lg border border-input bg-background px-3"
          />
        </label>
        <label className="flex items-center gap-2 text-sm font-medium">
          <input
            type="checkbox"
            name="is_published"
            value="true"
            defaultChecked={album?.is_published ?? false}
          />
          Published
          <input type="hidden" name="is_published" value="false" />
        </label>
      </div>
      <Button type="submit">Save album</Button>
    </>
  );
}

function ImageFields({ albumId, image }: { albumId: string; image?: GalleryImage }) {
  return (
    <>
      {image && <input type="hidden" name="id" value={image.id} />}
      <input type="hidden" name="album_id" value={albumId} />
      <MediaUploadField
        label="Gallery image"
        name="image_url"
        value={image?.image_url ?? ""}
        folder="gallery"
        kind="image"
        required
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <TranslationTabs
          fields={[{ key: "alt_text", label: "Alt text", maxLength: 300 }]}
          englishValues={{ alt_text: image?.alt_text ?? "" }}
          translations={image?.translations}
        />
        <label className="text-sm font-medium">
          Display order
          <input
            type="number"
            min={0}
            name="display_order"
            defaultValue={image?.display_order ?? 0}
            className="mt-1 min-h-10 w-full rounded-lg border border-input bg-background px-3"
          />
        </label>
      </div>
      <Button type="submit" size="sm" variant="outline">
        Save image
      </Button>
    </>
  );
}

export const instant = false;

export default async function AdminGalleryPage() {
  await connection();
  const { supabase } = await requireAdminRole(["admin", "editor"]);
  const [albumResult, imageResult] = await Promise.all([
    supabase
      .from("gallery_albums")
      .select("id, title, slug, description, cover_url, is_published, display_order, translations")
      .order("display_order"),
    supabase
      .from("gallery_images")
      .select("id, album_id, image_url, alt_text, display_order, translations")
      .order("display_order"),
  ]);
  if (albumResult.error || imageResult.error) {
    console.error("Could not load gallery records.", albumResult.error ?? imageResult.error);
    throw new Error("Could not load gallery records.");
  }
  const albums = albumResult.data ?? [];
  const images = imageResult.data ?? [];

  return (
    <div className="mx-auto max-w-6xl">
      <h1 className="text-3xl font-bold tracking-tight text-primary">Gallery</h1>
      <p className="mt-2 text-muted-foreground">Manage photo albums and their images.</p>
      <details className="mt-6 rounded-2xl border border-border bg-card p-5 shadow-soft-sm">
        <summary className="cursor-pointer font-semibold">Add album</summary>
        <form action={saveAlbumAction} className="mt-5 space-y-4">
          <AlbumFields />
        </form>
      </details>
      <div className="mt-6 space-y-4">
        {albums.map((album) => {
          const albumImages = images.filter((image) => image.album_id === album.id);
          return (
            <details
              key={album.id}
              className="rounded-2xl border border-border bg-card p-5 shadow-soft-sm"
            >
              <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-3 font-semibold">
                <span>
                  {album.title}
                  <span className="ml-2 text-xs font-normal text-muted-foreground">
                    ({albumImages.length} images)
                  </span>
                </span>
                <span className="text-xs font-normal text-muted-foreground">
                  {album.is_published ? "Published" : "Draft"}
                </span>
              </summary>
              <div className="mt-5 space-y-5">
                <form action={saveAlbumAction} className="space-y-4">
                  <AlbumFields album={album} />
                </form>
                <form action={deleteAlbumAction}>
                  <input type="hidden" name="id" value={album.id} />
                  <DeleteRecordButton label={`album ${album.title}`} />
                </form>
                <div className="border-t border-border pt-5">
                  <h2 className="font-semibold">Images</h2>
                  <form
                    action={saveGalleryImageAction}
                    className="mt-4 space-y-3 rounded-xl bg-muted/40 p-4"
                  >
                    <ImageFields albumId={album.id} />
                  </form>
                  <div className="mt-4 space-y-3">
                    {albumImages.map((image) => (
                      <div
                        key={image.id}
                        className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-border p-4"
                      >
                        <form
                          action={saveGalleryImageAction}
                          className="grid flex-1 gap-3 sm:grid-cols-[minmax(0,1fr)_auto]"
                        >
                          <ImageFields albumId={album.id} image={image} />
                        </form>
                        <form action={deleteGalleryImageAction}>
                          <input type="hidden" name="id" value={image.id} />
                          <DeleteRecordButton label="gallery image" />
                        </form>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </details>
          );
        })}
        {!albums.length && (
          <p className="rounded-xl border border-dashed border-border p-8 text-center text-muted-foreground">
            No albums yet.
          </p>
        )}
      </div>
    </div>
  );
}
