import { useState, type ReactNode } from "react";
import { Camera, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/Input";
import { api, ApiError } from "@/services/api";

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Failed to read image file"));
    reader.readAsDataURL(file);
  });
}

async function prepareImagePayload(file: File): Promise<{
  fileName: string;
  contentType: "image/jpeg" | "image/png" | "image/webp" | "image/gif";
  dataUrl: string;
}> {
  if (file.type === "image/gif" || file.size <= 250 * 1024) {
    const contentType =
      file.type === "image/png" ||
      file.type === "image/webp" ||
      file.type === "image/gif"
        ? file.type
        : "image/jpeg";
    return {
      fileName: file.name,
      contentType,
      dataUrl: await readFileAsDataUrl(file),
    };
  }

  const rawUrl = await readFileAsDataUrl(file);
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 900;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const width = Math.max(1, Math.round(img.width * scale));
      const height = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve({
          fileName: file.name,
          contentType: file.type === "image/png" ? "image/png" : "image/jpeg",
          dataUrl: rawUrl,
        });
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      const outputType = file.type === "image/png" ? "image/png" : "image/jpeg";
      const dataUrl = canvas.toDataURL(
        outputType,
        outputType === "image/jpeg" ? 0.85 : undefined
      );
      resolve({
        fileName: file.name,
        contentType: outputType,
        dataUrl,
      });
    };
    img.onerror = () => reject(new Error("Invalid image file"));
    img.src = rawUrl;
  });
}

interface ImageUploadFieldProps {
  label: string;
  value?: string | null;
  onChange: (nextUrl: string) => void;
  uploadPath: string;
  missingTargetMessage?: string;
  placeholder?: string;
  fallbackPreview?: ReactNode;
  error?: string;
  disabled?: boolean;
  onUploadingChange?: (uploading: boolean) => void;
  successMessage?: string;
}

export function ImageUploadField({
  label,
  value,
  onChange,
  uploadPath,
  missingTargetMessage = "Select a league before uploading",
  placeholder = "Or paste image URL (https://...)",
  fallbackPreview,
  error,
  disabled = false,
  onUploadingChange,
  successMessage = "Image uploaded",
}: ImageUploadFieldProps) {
  const [isUploading, setIsUploading] = useState(false);

  const setUploading = (next: boolean) => {
    setIsUploading(next);
    onUploadingChange?.(next);
  };

  const handleFile = async (file: File) => {
    if (!uploadPath) {
      toast.error(missingTargetMessage);
      return;
    }
    setUploading(true);
    try {
      const prepared = await prepareImagePayload(file);
      const res = await api.post<{ url: string; path: string }>(
        uploadPath,
        prepared
      );
      onChange(res.url);
      toast.success(successMessage);
    } catch (err) {
      toast.error(
        err instanceof ApiError
          ? err.message
          : err instanceof Error
          ? err.message
          : "Image upload failed"
      );
    } finally {
      setUploading(false);
    }
  };

  const currentUrl = value?.trim() ?? "";

  return (
    <div className="rounded-xl border border-kp-border bg-kp-surface-muted p-3.5">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-kp-text-secondary">
          {label}
        </span>
        {currentUrl && (
          <button
            type="button"
            disabled={disabled || isUploading}
            onClick={() => onChange("")}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-kp-red hover:underline disabled:opacity-50"
          >
            <X className="h-3 w-3" />
            Remove
          </button>
        )}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        {currentUrl ? (
          <img
            src={currentUrl}
            alt={label}
            className="h-16 w-16 shrink-0 rounded-xl border border-kp-border-strong bg-kp-surface object-cover"
          />
        ) : (
          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border border-dashed border-kp-border-strong bg-kp-surface text-xs font-bold text-kp-text-muted">
            {fallbackPreview ?? <Camera className="h-5 w-5" />}
          </div>
        )}

        <div className="flex-1 space-y-2">
          <label
            className={`inline-flex items-center gap-2 rounded-lg border border-kp-border-strong bg-kp-surface px-3 py-2 text-xs font-semibold text-kp-text transition-colors ${
              disabled || isUploading
                ? "cursor-not-allowed opacity-60"
                : "cursor-pointer hover:bg-kp-surface-hover"
            }`}
          >
            {isUploading ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Uploading...
              </>
            ) : (
              <>
                <Camera className="h-3.5 w-3.5" />
                {currentUrl ? "Change Image" : "Upload Image"}
              </>
            )}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              disabled={disabled || isUploading}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) void handleFile(file);
              }}
              className="hidden"
            />
          </label>
          <Input
            placeholder={placeholder}
            value={currentUrl}
            onChange={(e) => onChange(e.target.value)}
            disabled={disabled || isUploading}
            error={error}
          />
        </div>
      </div>
    </div>
  );
}
