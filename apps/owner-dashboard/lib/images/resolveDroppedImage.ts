const IMAGE_EXT = /\.(jpe?g|png|webp|gif|bmp|svg)(\?|#|$)/i;

function looksLikeImageFile(file: File) {
  return file.type.startsWith("image/") || IMAGE_EXT.test(file.name);
}

function firstHttpUrl(text: string): string | null {
  const match = text.match(/https?:\/\/[^\s"'<>]+/i);
  return match?.[0] ?? null;
}

function extractImageUrlFromHtml(html: string): string | null {
  const imgSrc = html.match(/<img[^>]+src=["']([^"']+)["']/i)?.[1];
  if (imgSrc && /^https?:\/\//i.test(imgSrc)) return imgSrc;
  const meta = html.match(/content=["'](https?:\/\/[^"']+\.(?:jpe?g|png|webp|gif)[^"']*)["']/i)?.[1];
  return meta ?? null;
}

function fileNameFromUrl(url: string, contentType: string) {
  try {
    const path = new URL(url).pathname;
    const base = path.split("/").pop() || "";
    if (IMAGE_EXT.test(base)) return base.split("?")[0];
  } catch {
    // ignore
  }
  const ext = (contentType.split("/")[1] || "jpg").replace("jpeg", "jpg");
  return `dropped-image.${ext}`;
}

export async function fetchImageUrlAsFile(url: string): Promise<File> {
  const proxyUrl = `/api/image-proxy?url=${encodeURIComponent(url)}`;
  const res = await fetch(proxyUrl);
  if (!res.ok) {
    throw new Error("Could not download that image. Try saving it locally and uploading instead.");
  }
  const blob = await res.blob();
  const type = blob.type.startsWith("image/") ? blob.type : "image/jpeg";
  return new File([blob], fileNameFromUrl(url, type), { type });
}

/**
 * Resolve a File from a browser drag/drop payload.
 * Supports local files and images dragged from web pages (URL / HTML img).
 */
export async function resolveDroppedImage(dataTransfer: DataTransfer): Promise<File | null> {
  if (dataTransfer.files?.length) {
    const file = Array.from(dataTransfer.files).find(looksLikeImageFile);
    if (file) return file;
  }

  for (const item of Array.from(dataTransfer.items ?? [])) {
    if (item.kind === "file") {
      const file = item.getAsFile();
      if (file && looksLikeImageFile(file)) return file;
    }
  }

  const html = dataTransfer.getData("text/html");
  const uriList = dataTransfer.getData("text/uri-list");
  const plain = dataTransfer.getData("text/plain");

  const url =
    (html ? extractImageUrlFromHtml(html) : null) ||
    firstHttpUrl(uriList || "") ||
    firstHttpUrl(plain || "");

  if (!url) return null;
  if (!IMAGE_EXT.test(url) && !url.includes("googleusercontent") && !url.includes("ggpht")) {
    // Still try — many CDNs omit extensions; proxy will fail if not an image.
  }
  return fetchImageUrlAsFile(url);
}
