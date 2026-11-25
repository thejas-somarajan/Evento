"use client";
import { useEffect, useRef, useState } from "react";
import { Button, ErrorBox } from "@/components/ui";
import {
  errorText,
  apiUrl,
  refreshPermissionsOnDenial,
} from "@/lib/api/client";
import { useMe } from "@/lib/api/hooks";
import { validateImage, type SelectedImage } from "@/lib/api/media";
import { useFeedback } from "@/components/Feedback";
export function FilePicker({
  value,
  onChange,
  multiple = false,
  label = "Add image",
}: {
  value: SelectedImage[];
  onChange: (v: SelectedImage[]) => void;
  multiple?: boolean;
  label?: string;
}) {
  const [error, setError] = useState("");
  const notify = useFeedback();
  const previews = useRef(new Set<string>());
  useEffect(
    () => () => previews.current.forEach((url) => URL.revokeObjectURL(url)),
    [],
  );
  useEffect(() => {
    const current = new Set(value.map((image) => image.preview));
    for (const url of previews.current)
      if (!current.has(url)) {
        URL.revokeObjectURL(url);
        previews.current.delete(url);
      }
  }, [value]);
  return (
    <div className="space-y-2">
      <label className="inline-flex min-h-11 cursor-pointer items-center rounded-xl border border-line bg-white px-4 text-sm font-semibold">
        {label}
        <input
          aria-label={label}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          className="sr-only"
          multiple={multiple}
          onChange={(e) => {
            try {
              const files = Array.from(e.target.files || []);
              if (!files.length) return;
              files.forEach(validateImage);
              const selected = files.map((file) => {
                const preview = URL.createObjectURL(file);
                previews.current.add(preview);
                return {
                  file,
                  preview,
                  intentKey: crypto.randomUUID(),
                  completeKey: crypto.randomUUID(),
                };
              });
              onChange(multiple ? [...value, ...selected] : selected);
              setError("");
              notify(
                "success",
                files.length === 1
                  ? "Photo ready to upload."
                  : `${files.length} photos ready to upload.`,
              );
            } catch (error) {
              setError(errorText(error));
              notify("error", errorText(error));
            }
            e.target.value = "";
          }}
        />
      </label>
      <p className="text-xs text-muted">
        JPEG, PNG, WebP or GIF. Up to 10 MB per photo.
      </p>
      <ErrorBox>{error}</ErrorBox>
      <div className="flex flex-wrap gap-2">
        {value.map((image, i) => (
          <div key={image.preview}>
            <img
              src={image.preview}
              alt={`Selected image ${i + 1}`}
              className="size-20 rounded-lg object-cover"
            />
            <Button
              variant="ghost"
              aria-label={`Remove selected image ${i + 1}`}
              onClick={() => {
                URL.revokeObjectURL(image.preview);
                previews.current.delete(image.preview);
                onChange(value.filter((v) => v !== image));
                notify("success", "Photo removed from the selection.");
              }}
            >
              Remove
            </Button>
          </div>
        ))}
      </div>
    </div>
  );
}
export function PrivateImage({
  src,
  alt,
  className = "h-40 w-full rounded-xl object-cover",
}: {
  src: string;
  alt: string;
  className?: string;
}) {
  const user = useMe();
  const [url, setUrl] = useState("");
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    let objectUrl = "";
    setUrl("");
    setFailed(false);
    fetch(apiUrl(src), {
      credentials: "include",
      signal: controller.signal,
      cache: "no-store",
    })
      .then(async (r) => {
        if (!r.ok) {
          if (r.status === 403) {
            const value = await r.json().catch(() => null);
            refreshPermissionsOnDenial(r.status, value?.error?.code);
          }
          throw new Error("Image unavailable");
        }
        return r.blob();
      })
      .then((blob) => {
        if (controller.signal.aborted) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch((error) => {
        if (!controller.signal.aborted && error.name !== "AbortError") {
          setFailed(true);
        }
      });
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [
    src,
    user?.id,
    user?.accessControl?.revision,
    JSON.stringify(user?.accessControl?.effective),
  ]);
  return url && !failed ? (
    <img
      src={url}
      alt={alt}
      className={className}
      onError={() => setFailed(true)}
    />
  ) : (
    <div role="status" className="rounded-xl bg-paper p-5 text-xs text-muted">
      {failed
        ? "We couldn’t load this photo. Refresh the page to try again."
        : "Loading image…"}
    </div>
  );
}
