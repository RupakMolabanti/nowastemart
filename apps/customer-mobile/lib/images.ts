/** Card and detail sizes WordPress already generates next to the original upload. */
const WORDPRESS_SIZE = { card: "300x300", detail: "600x600" } as const;

/** Azure blob variants written beside the original at upload/backfill time. */
const AZURE_VARIANT = { card: "-card.webp", detail: "-detail.webp" } as const;

function isAzureBlobUrl(url: string): boolean {
  return /\.blob\.core\.windows\.net\//i.test(url);
}

function isAzureVariant(url: string): boolean {
  return /-(card|detail)\.[a-z0-9]+(\?.*)?$/i.test(url);
}

/**
 * Shop photos are often the original multi‑megabyte file.
 * - WordPress: prefer `name-300x300.jpg` beside the upload.
 * - Azure Blob: prefer `{guid}-card.webp` / `{guid}-detail.webp` beside the original.
 */
export function displayImageUrl(
  url: string | undefined,
  preset: keyof typeof WORDPRESS_SIZE = "card"
): string | undefined {
  if (!url) return undefined;

  if (isAzureBlobUrl(url)) {
    if (isAzureVariant(url)) return url;
    const qIndex = url.indexOf("?");
    const path = qIndex >= 0 ? url.slice(0, qIndex) : url;
    const query = qIndex >= 0 ? url.slice(qIndex) : "";
    const dot = path.lastIndexOf(".");
    const slash = path.lastIndexOf("/");
    if (dot <= slash) return url;
    return `${path.slice(0, dot)}${AZURE_VARIANT[preset]}${query}`;
  }

  if (!/\/wp-content\/uploads\//i.test(url)) return url;
  if (/-\d+x\d+\.[a-z0-9]+(\?.*)?$/i.test(url)) return url;
  const size = WORDPRESS_SIZE[preset];
  return url.replace(/(\.[a-z0-9]+)(\?.*)?$/i, (_, ext: string, query: string | undefined) => `-${size}${ext}${query ?? ""}`);
}
