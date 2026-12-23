import crypto from "node:crypto";
import { z } from "zod";
import { resolveSupabaseStorageConfig } from "../config/env";
import { AppError } from "./errors";

export const uploadImageSchema = z.object({
  fileName: z.string().trim().min(1).max(200),
  contentType: z.enum([
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
    "image/gif",
  ]),
  dataUrl: z.string().min(20, "Image payload is required"),
});

export type UploadImageInput = z.infer<typeof uploadImageSchema>;

const MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

function decodeImageBuffer(dataUrlOrBase64: string): Buffer {
  const commaIdx = dataUrlOrBase64.indexOf(",");
  const base64 =
    dataUrlOrBase64.startsWith("data:") && commaIdx !== -1
      ? dataUrlOrBase64.slice(commaIdx + 1)
      : dataUrlOrBase64;

  const buffer = Buffer.from(base64, "base64");
  if (buffer.length === 0) {
    throw new AppError("Uploaded image file is empty", 400, "INVALID_IMAGE");
  }
  if (buffer.length > MAX_IMAGE_BYTES) {
    throw new AppError(
      "Uploaded image exceeds 5 MB maximum size",
      400,
      "IMAGE_TOO_LARGE"
    );
  }
  return buffer;
}

function encodeStoragePath(path: string): string {
  return path
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
}

async function ensurePublicBucket(
  supabaseUrl: string,
  bucket: string,
  serviceRoleKey: string
): Promise<void> {
  await fetch(`${supabaseUrl}/storage/v1/bucket`, {
    method: "POST",
    headers: {
      apikey: serviceRoleKey,
      Authorization: `Bearer ${serviceRoleKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      id: bucket,
      name: bucket,
      public: true,
    }),
  });
}

export async function uploadImageToSupabase(params: {
  folderPath: string;
  fileName: string;
  contentType: string;
  dataUrl: string;
  fallbackBase?: string;
}): Promise<{ url: string; path: string }> {
  const { url, bucket, serviceRoleKey } = resolveSupabaseStorageConfig();

  if (!url || !serviceRoleKey) {
    throw new AppError(
      "Supabase Storage credentials (SUPABASE_SERVICE_ROLE_KEY) are not configured",
      500,
      "STORAGE_NOT_CONFIGURED"
    );
  }

  const normalizedMime = params.contentType.toLowerCase();
  const ext = MIME_TO_EXT[normalizedMime];
  if (!ext) {
    throw new AppError(
      "Unsupported image format. Upload JPG, PNG, WebP, or GIF.",
      400,
      "UNSUPPORTED_IMAGE_TYPE"
    );
  }

  const buffer = decodeImageBuffer(params.dataUrl);
  const safeBase =
    params.fileName
      .replace(/\.[^.]+$/, "")
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) ||
    params.fallbackBase ||
    "image";

  const cleanFolder = params.folderPath.replace(/^\/+|\/+$/g, "");
  const objectPath = `${cleanFolder}/${Date.now()}-${safeBase}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
  const encodedBucket = encodeURIComponent(bucket);
  const encodedPath = encodeStoragePath(objectPath);
  const uploadUrl = `${url}/storage/v1/object/${encodedBucket}/${encodedPath}`;

  const uploadHeaders = {
    apikey: serviceRoleKey,
    Authorization: `Bearer ${serviceRoleKey}`,
    "Content-Type": normalizedMime === "image/jpg" ? "image/jpeg" : normalizedMime,
    "x-upsert": "true",
    "Cache-Control": "public, max-age=31536000, immutable",
  };

  let response = await fetch(uploadUrl, {
    method: "POST",
    headers: uploadHeaders,
    body: new Uint8Array(buffer),
  });

  if (!response.ok) {
    const errText = await response.text();
    if (errText.toLowerCase().includes("bucket") && response.status < 500) {
      await ensurePublicBucket(url, bucket, serviceRoleKey);
      response = await fetch(uploadUrl, {
        method: "POST",
        headers: uploadHeaders,
        body: new Uint8Array(buffer),
      });
    } else {
      throw new AppError(
        `Image upload failed: ${errText || response.statusText}`,
        502,
        "STORAGE_UPLOAD_FAILED"
      );
    }
  }

  if (!response.ok) {
    const retryErr = await response.text();
    throw new AppError(
      `Image upload failed: ${retryErr || response.statusText}`,
      502,
      "STORAGE_UPLOAD_FAILED"
    );
  }

  const publicUrl = `${url}/storage/v1/object/public/${encodedBucket}/${encodedPath}`;
  return {
    url: publicUrl,
    path: objectPath,
  };
}

export async function uploadPlayerPhotoToSupabase(params: {
  leagueId: string;
  fileName: string;
  contentType: string;
  dataUrl: string;
}): Promise<{ url: string; path: string }> {
  return uploadImageToSupabase({
    folderPath: `leagues/${params.leagueId}/players`,
    fileName: params.fileName,
    contentType: params.contentType,
    dataUrl: params.dataUrl,
    fallbackBase: "player",
  });
}
