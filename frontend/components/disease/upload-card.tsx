"use client";

import * as React from "react";
import { ImagePlus, Loader2, ScanSearch, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { InlineError } from "@/components/data-states";
import { useLabels } from "@/lib/use-labels";
import { cn, formatNumber } from "@/lib/utils";
import type { Crop } from "@/lib/types";
import { diseaseLabels } from "./labels";

const MAX_BYTES = 5 * 1024 * 1024;
const ACCEPTED_TYPES = [
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/bmp",
  "image/x-ms-bmp",
];
const ACCEPT_ATTR = "image/jpeg,image/png,image/webp,image/bmp,.jpg,.jpeg,.png,.webp,.bmp";

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Client-side validation before anything is sent: media type, size, and — the
 * strictest check — that the bytes actually decode as an image.
 */
function validateImage(file: File): Promise<string | null> {
  return new Promise((resolve) => {
    if (!ACCEPTED_TYPES.includes(file.type)) {
      resolve(
        `Unsupported file type${file.type ? ` (${file.type})` : ""}. Use JPEG, PNG, WebP or BMP.`,
      );
      return;
    }
    if (file.size > MAX_BYTES) {
      resolve(`Image is ${formatBytes(file.size)}. The maximum allowed size is 5 MB.`);
      return;
    }
    const probe = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(probe);
      resolve(null);
    };
    image.onerror = () => {
      URL.revokeObjectURL(probe);
      resolve("This file could not be decoded as an image — it may be corrupted.");
    };
    image.src = probe;
  });
}

export function UploadCard({
  disabled,
  running,
  runError,
  crops,
  cropsLoading,
  onRun,
}: {
  /** True when the backend has no trained model — upload stays disabled. */
  disabled: boolean;
  running: boolean;
  runError?: string | null;
  crops: Crop[];
  cropsLoading: boolean;
  onRun: (file: File, cropId?: number) => void;
}) {
  const L = useLabels(diseaseLabels);
  const [file, setFile] = React.useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = React.useState<string | null>(null);
  const [fileError, setFileError] = React.useState<string | null>(null);
  const [cropId, setCropId] = React.useState("");
  const [dragging, setDragging] = React.useState(false);
  const urlRef = React.useRef<string | null>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);

  const setPreview = React.useCallback((next: string | null) => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = next;
    setPreviewUrl(next);
  }, []);

  React.useEffect(
    () => () => {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    },
    [],
  );

  const acceptFile = React.useCallback(
    async (candidate: File) => {
      setFileError(null);
      const problem = await validateImage(candidate);
      if (problem) {
        setFile(null);
        setPreview(null);
        setFileError(problem);
        return;
      }
      setFile(candidate);
      setPreview(URL.createObjectURL(candidate));
    },
    [setPreview],
  );

  const clear = React.useCallback(() => {
    setFile(null);
    setPreview(null);
    setFileError(null);
    if (inputRef.current) inputRef.current.value = "";
  }, [setPreview]);

  const activeCrops = crops.filter((crop) => crop.status === "active");
  const cropOptions = activeCrops.map((crop) => ({
    value: String(crop.id),
    label: crop.variety ? `${crop.name} · ${crop.variety}` : crop.name,
  }));

  return (
    <div className="space-y-4">
      <div
        onDragOver={(event) => {
          if (disabled) return;
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          if (disabled) return;
          const dropped = event.dataTransfer.files?.[0];
          if (dropped) void acceptFile(dropped);
        }}
        className={cn(
          "rounded-xl border-2 border-dashed border-border bg-muted/20 px-4 py-6 text-center transition-colors",
          dragging && !disabled && "border-primary bg-primary/5",
          disabled && "cursor-not-allowed opacity-60",
        )}
      >
        {previewUrl && file ? (
          <div className="flex flex-col items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewUrl}
              alt={file.name}
              className="max-h-48 rounded-lg border border-border object-contain shadow-sm"
            />
            <div className="flex flex-wrap items-center justify-center gap-2">
              <span className="max-w-[16rem] truncate text-xs text-muted-foreground">
                {file.name} · {formatBytes(file.size)}
              </span>
              <Button type="button" variant="outline" size="sm" onClick={clear}>
                <X /> {L.removeImage}
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2">
            <ImagePlus className="size-7 text-muted-foreground" />
            <p className="text-sm font-medium">{L.uploadTitle}</p>
            <p className="max-w-sm text-xs text-muted-foreground">{L.uploadHint}</p>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={disabled}
              onClick={() => inputRef.current?.click()}
            >
              {L.browse}
            </Button>
          </div>
        )}

        <input
          ref={inputRef}
          type="file"
          accept={ACCEPT_ATTR}
          disabled={disabled}
          aria-label={L.uploadTitle}
          className="sr-only"
          onChange={(event) => {
            const picked = event.target.files?.[0];
            if (picked) void acceptFile(picked);
          }}
        />
      </div>

      {fileError ? <InlineError message={fileError} /> : null}

      <div className="space-y-1.5">
        <Label htmlFor="disease-crop">{L.cropLabel}</Label>
        <Select
          id="disease-crop"
          value={cropId}
          disabled={disabled || cropsLoading}
          onChange={(event) => setCropId(event.target.value)}
          placeholder={cropsLoading ? "Loading crops…" : L.cropPlaceholder}
          options={cropOptions}
        />
      </div>

      <Button
        type="button"
        className="w-full"
        disabled={disabled || running || !file}
        onClick={() => onRun(file!, cropId ? Number(cropId) : undefined)}
      >
        {running ? <Loader2 className="animate-spin" /> : <ScanSearch />}
        {running ? L.running : L.run}
      </Button>

      {running ? (
        <p className="text-center text-xs text-muted-foreground" aria-live="polite">
          {L.runningHint}
        </p>
      ) : null}
      {runError ? <InlineError message={runError} /> : null}
    </div>
  );
}
