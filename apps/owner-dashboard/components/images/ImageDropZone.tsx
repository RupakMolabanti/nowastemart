"use client";

import { useRef, useState, type DragEvent, type ReactNode } from "react";
import { resolveDroppedImage } from "../../lib/images/resolveDroppedImage";

type ImageDropZoneProps = {
  onFile: (file: File) => void | Promise<void>;
  onError?: (message: string) => void;
  disabled?: boolean;
  busy?: boolean;
  accept?: string;
  className?: string;
  label?: string;
  hint?: string;
  children?: ReactNode;
  /** Compact overlay mode for product cards */
  variant?: "panel" | "overlay";
};

export function ImageDropZone({
  onFile,
  onError,
  disabled = false,
  busy = false,
  accept = "image/jpeg,image/png,image/webp,image/gif,.jpg,.jpeg,.png,.webp,.gif",
  className = "",
  label = "Drop photo here",
  hint = "or click to browse — local files and images from the web",
  children,
  variant = "panel",
}: ImageDropZoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [resolving, setResolving] = useState(false);
  const blocked = disabled || busy || resolving;

  async function handleFile(file: File | null) {
    if (!file || blocked) return;
    if (!file.type.startsWith("image/") && !/\.(jpe?g|png|webp|gif)$/i.test(file.name)) {
      onError?.("Please choose an image file (JPG, PNG, WebP, or GIF).");
      return;
    }
    await onFile(file);
  }

  async function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    setDragging(false);
    if (blocked) return;

    setResolving(true);
    try {
      const file = await resolveDroppedImage(e.dataTransfer);
      if (!file) {
        onError?.("Could not read that drop. Try a local image file or drag an image from a webpage.");
        return;
      }
      await handleFile(file);
    } catch (err) {
      onError?.(err instanceof Error ? err.message : "Could not use that image.");
    } finally {
      setResolving(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  function onDragOver(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    if (!blocked) setDragging(true);
  }

  function onDragLeave(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    setDragging(false);
  }

  if (variant === "overlay") {
    return (
      <div
        className={`image-drop-overlay${dragging ? " dragging" : ""}${className ? ` ${className}` : ""}`}
        onDragOver={onDragOver}
        onDragEnter={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={(e) => void handleDrop(e)}
      >
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          hidden
          disabled={blocked}
          onChange={(e) => void handleFile(e.target.files?.[0] ?? null)}
        />
        {children}
        {dragging ? (
          <div className="image-drop-overlay-hint">Drop photo</div>
        ) : null}
        {resolving ? <div className="image-drop-overlay-hint">Reading…</div> : null}
      </div>
    );
  }

  return (
    <div
      className={`image-drop-zone${dragging ? " dragging" : ""}${blocked ? " disabled" : ""}${className ? ` ${className}` : ""}`}
      onDragOver={onDragOver}
      onDragEnter={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={(e) => void handleDrop(e)}
      onClick={() => {
        if (!blocked) inputRef.current?.click();
      }}
      role="button"
      tabIndex={blocked ? -1 : 0}
      onKeyDown={(e) => {
        if (blocked) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          inputRef.current?.click();
        }
      }}
    >
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        hidden
        disabled={blocked}
        onChange={(e) => void handleFile(e.target.files?.[0] ?? null)}
      />
      {children ?? (
        <>
          <strong>{busy || resolving ? "Working…" : label}</strong>
          <span className="muted">{hint}</span>
        </>
      )}
    </div>
  );
}
