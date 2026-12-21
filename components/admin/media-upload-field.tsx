"use client";

import { useEffect, useId, useState } from "react";
import { useActionFormContext } from "@/components/admin/action-form";
import { Button } from "@/components/ui/button";
import { createBrowserSupabaseClient } from "@/lib/supabase/browser";

type MediaKind = "image" | "pdf";
type MediaFolder = "staff" | "gallery" | "notices" | "site";

const imageTypes = ["image/jpeg", "image/png", "image/webp", "image/avif"];

export function MediaUploadField({
  label,
  name,
  value,
  folder,
  kind,
  required = false,
}: {
  label: string;
  name: string;
  value: string;
  folder: MediaFolder;
  kind: MediaKind;
  required?: boolean;
}) {
  const inputId = useId();
  const formContext = useActionFormContext();
  const registerUploadState = formContext?.registerUploadState;
  const resetSignal = formContext?.resetSignal ?? 0;
  const [url, setUrl] = useState(value);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [prevResetSignal, setPrevResetSignal] = useState(resetSignal);

  if (resetSignal !== prevResetSignal) {
    setPrevResetSignal(resetSignal);
    setUrl(value);
    setError("");
  }

  useEffect(() => {
    if (!registerUploadState) return;
    registerUploadState(inputId, uploading);
    return () => {
      registerUploadState(inputId, false);
    };
  }, [inputId, registerUploadState, uploading]);

  async function uploadFile(file: File | undefined) {
    setError("");
    if (!file) return;

    let upload: Blob | File = file;
    let extension = "pdf";
    let contentType = "application/pdf";

    if (kind === "image") {
      if (!imageTypes.includes(file.type)) {
        setError("Choose a JPEG, PNG, WebP, or AVIF image.");
        return;
      }
      if (file.size > 10 * 1024 * 1024) {
        setError("Image must be 10 MB or smaller.");
        return;
      }

      setUploading(true);
      try {
        const bitmap = await createImageBitmap(file);
        const scale = Math.min(1, 1920 / Math.max(bitmap.width, bitmap.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(bitmap.width * scale);
        canvas.height = Math.round(bitmap.height * scale);
        const context = canvas.getContext("2d");
        if (!context) throw new Error("Image compression is unavailable in this browser.");
        context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        bitmap.close();

        upload = await new Promise<Blob>((resolve, reject) => {
          canvas.toBlob(
            (blob) => (blob ? resolve(blob) : reject(new Error("Could not compress the image."))),
            "image/webp",
            0.82,
          );
        });
        if (upload.size > 4 * 1024 * 1024) {
          throw new Error("Compressed image must be 4 MB or smaller.");
        }
        extension = "webp";
        contentType = "image/webp";
        await uploadToStorage(upload, extension, contentType);
      } catch (uploadError) {
        setError(
          uploadError instanceof Error ? uploadError.message : "The image could not be uploaded.",
        );
      } finally {
        setUploading(false);
      }
      return;
    }

    if (!file.name.toLowerCase().endsWith(".pdf") || (file.type && file.type !== contentType)) {
      setError("Choose a PDF file.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError("PDF must be 10 MB or smaller.");
      return;
    }

    setUploading(true);
    try {
      await uploadToStorage(upload, extension, contentType);
    } catch (uploadError) {
      setError(
        uploadError instanceof Error ? uploadError.message : "The file could not be uploaded.",
      );
    } finally {
      setUploading(false);
    }
  }

  async function uploadToStorage(file: Blob | File, extension: string, contentType: string) {
    const supabase = createBrowserSupabaseClient();
    const path = `${folder}/${crypto.randomUUID()}.${extension}`;
    const { error: uploadError } = await supabase.storage
      .from("school-media")
      .upload(path, file, { contentType, cacheControl: "3600" });
    if (uploadError) throw new Error(uploadError.message);
    setUrl(supabase.storage.from("school-media").getPublicUrl(path).data.publicUrl);
  }

  return (
    <div
      className="space-y-2"
      aria-busy={uploading || undefined}
      data-uploading={uploading ? "true" : "false"}
    >
      <label htmlFor={inputId} className="block text-sm font-medium">
        {label}
      </label>
      <input type="hidden" name={name} value={url} />
      <input type="hidden" name="media_uploading" value={uploading ? "true" : "false"} />
      <input
        id={inputId}
        type="file"
        accept={
          kind === "image" ? "image/jpeg,image/png,image/webp,image/avif" : "application/pdf,.pdf"
        }
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          void uploadFile(file);
        }}
        className="block max-w-full text-sm file:mr-3 file:min-h-10 file:rounded-lg file:border-0 file:bg-muted file:px-3 file:font-medium"
      />
      {uploading && (
        <p role="status" className="text-sm text-muted-foreground">
          {kind === "image" ? "Compressing and uploading image..." : "Uploading PDF..."}
        </p>
      )}
      <label htmlFor={`${inputId}-url`} className="block text-xs text-muted-foreground">
        Or paste an existing URL
      </label>
      <input
        id={`${inputId}-url`}
        type="url"
        value={url}
        onChange={(event) => setUrl(event.currentTarget.value)}
        maxLength={2000}
        pattern="https?://.+"
        required={required}
        placeholder="https://..."
        className="min-h-10 w-full rounded-lg border border-input bg-background px-3"
      />
      {url && kind === "image" && (
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt={`${label} preview`} className="size-16 rounded-lg object-cover" />
          <Button type="button" variant="outline" size="sm" onClick={() => setUrl("")}>
            Remove image
          </Button>
        </div>
      )}
      {url && kind === "pdf" && (
        <div className="flex items-center gap-3">
          <a href={url} target="_blank" rel="noreferrer" className="text-sm text-secondary underline">
            View attached PDF
          </a>
          <Button type="button" variant="outline" size="sm" onClick={() => setUrl("")}>
            Remove PDF
          </Button>
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
