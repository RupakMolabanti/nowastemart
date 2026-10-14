/** Card and detail sizes WordPress already generates next to the original upload. */
const WORDPRESS_SIZE = { card: "300x300", detail: "600x600" } as const;

/**
 * Shop photos are often the original multi‑megabyte file. WordPress keeps a
 * smaller copy beside it (`name-300x300.jpg`). Other hosts are left unchanged.
 */
export function displayImageUrl(
  url: string | undefined,
  preset: keyof typeof WORDPRESS_SIZE = "card"
): string | undefined {
  if (!url) return undefined;
  if (!/\/wp-content\/uploads\//i.test(url)) return url;
  if (/-\d+x\d+\.[a-z0-9]+(\?.*)?$/i.test(url)) return url;
  const size = WORDPRESS_SIZE[preset];
  return url.replace(/(\.[a-z0-9]+)(\?.*)?$/i, (_, ext: string, query: string | undefined) => `-${size}${ext}${query ?? ""}`);
}
