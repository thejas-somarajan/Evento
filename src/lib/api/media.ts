import { UserInputError } from "../errors";
import { ApiError, assertRequestAccess, request } from "./client";
import type { Response, Schema } from "./types";
export type SelectedImage = {
  file: File;
  preview: string;
  intentKey: string;
  completeKey: string;
  intent?: Schema<"CreateUploadResponse">["data"];
  photoId?: string;
  binaryUploaded?: boolean;
  contextKey?: string;
};
export const MAX_IMAGE_SIZE = 10 * 1024 * 1024;
export function validateImage(file: Pick<File, "size" | "type">) {
  if (file.size > MAX_IMAGE_SIZE)
    throw new UserInputError(
      "This photo is too large. Choose a photo up to 10 MB.",
    );
  if (
    !["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file.type)
  )
    throw new UserInputError("Choose a JPEG, PNG, WebP, or GIF photo.");
  if (!file.size)
    throw new UserInputError(
      "This photo couldn’t be opened. Choose another photo.",
    );
}
export async function uploadImage(
  image: SelectedImage,
  context: Pick<
    Schema<"CreateUploadRequest">,
    "purpose" | "bookingId" | "stockItemId" | "tempExpenseId"
  >,
): Promise<string> {
  assertRequestAccess("POST", "/uploads", context);
  const contextKey = JSON.stringify(context);
  if (image.contextKey && image.contextKey !== contextKey) {
    image.intent = undefined;
    image.photoId = undefined;
    image.binaryUploaded = false;
    image.intentKey = crypto.randomUUID();
    image.completeKey = crypto.randomUUID();
  }
  image.contextKey = contextKey;
  if (image.photoId) return image.photoId;
  validateImage(image.file);
  if (image.intent && Date.parse(image.intent.expiresAt) <= Date.now()) {
    image.intent = undefined;
    image.binaryUploaded = false;
    image.intentKey = crypto.randomUUID();
    image.completeKey = crypto.randomUUID();
  }
  if (!image.intent)
    image.intent = (
      await request<Schema<"CreateUploadResponse">>("/uploads", {
        method: "POST",
        idempotencyKey: image.intentKey,
        body: {
          ...context,
          fileName: image.file.name,
          contentType: image.file.type,
          byteSize: image.file.size,
        },
      })
    ).data;
  if (!image.binaryUploaded) {
    try {
      await request<void>(image.intent.uploadUrl, {
        method: "PUT",
        headers: image.intent.headers,
        binary: image.file,
      });
    } catch (error) {
      // A lost PUT acknowledgement may leave bytes already uploaded. Completion
      // verifies the intent before any photo can be attached.
      if (!(error instanceof ApiError) || error.status !== 409) throw error;
    }
    image.binaryUploaded = true;
  }
  assertRequestAccess("POST", "/uploads", context);
  image.photoId = (
    await request<Response<Schema<"CompleteUploadResponse">["data"]>>(
      `/uploads/${image.intent.uploadId}/complete`,
      { method: "POST", idempotencyKey: image.completeKey },
    )
  ).data.photoId;
  return image.photoId;
}
export const uploadImages = (
  images: SelectedImage[],
  context: Parameters<typeof uploadImage>[1],
) => Promise.all(images.map((i) => uploadImage(i, context)));
