"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { apiFetch } from "../../lib/api";
import { formatAud } from "../../lib/currency";
import { CLEARANCE_OFFER_TYPE, PROMO_OFFER_TYPES, getOfferMeta } from "../../lib/promotions/offerTypes";
import {
  formatStoreAddress,
  formatValidUntil,
  parseOptionalPrice,
  productId,
  storeId,
  suggestedSalePrice,
} from "../../lib/promotions/productHelpers";
import { discountPercentFromPrices } from "../../lib/promotions/discountPercent";
import { fetchPosterBackground } from "../../lib/promotions/fetchPosterBackground";
import { prepareProductImageBlob, prepareProductImageFromUrl } from "../../lib/promotions/prepareProductImage";
import { POSTER_DESIGNS } from "../../lib/promotions/posterDesigns";
import { preloadBackgroundRemoval } from "../../lib/promotions/removeBackground";
import { renderPoster } from "../../lib/promotions/renderPoster";
import {
  buildWhatsAppCaption,
  downloadPosterBlob,
  sharePosterOnWhatsApp,
} from "../../lib/promotions/sharePoster";
import type { BgRemovalMode, OfferType, PosterDesignId, ProductRow, StoreRow } from "../../lib/promotions/types";
import { normalizeHexColor } from "../../lib/promotions/posterColors";

type ProductListResponse = {
  items?: ProductRow[];
  Items?: ProductRow[];
  totalCount?: number;
  TotalCount?: number;
};

const PLACEHOLDER =
  "data:image/svg+xml," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="240"><rect fill="#1f2937" width="320" height="240"/><text x="50%" y="50%" fill="#94a3b8" font-size="14" text-anchor="middle" dominant-baseline="middle">No image</text></svg>'
  );

const BG_MODE_LABELS: Record<BgRemovalMode, string> = {
  full: "Full background removal",
  smart: "Smart cleanup",
  none: "Original photo",
};

const BG_MODE_STATUS: Record<BgRemovalMode, string> = {
  full: "Removing background with OpenAI, then building poster…",
  smart: "Running OpenAI cutout with smart fallback, then building poster…",
  none: "Building poster with original product photo…",
};

export function PromoPosterBuilder({
  token,
  variant = "promo",
}: {
  token: string;
  variant?: "promo" | "clearance";
}) {
  const [stores, setStores] = useState<StoreRow[]>([]);
  const [selectedStoreId, setSelectedStoreId] = useState("");
  const [search, setSearch] = useState("");
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [selectedProductId, setSelectedProductId] = useState("");

  const [productName, setProductName] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [originalPrice, setOriginalPrice] = useState("");
  const [salePrice, setSalePrice] = useState("");
  const [validUntil, setValidUntil] = useState("");
  const isClearance = variant === "clearance";
  const offerTypes = isClearance ? [CLEARANCE_OFFER_TYPE] : PROMO_OFFER_TYPES;
  const defaultMeta = isClearance ? CLEARANCE_OFFER_TYPE : PROMO_OFFER_TYPES[0];

  const [offerType, setOfferType] = useState<OfferType>(
    isClearance ? "damaged_product" : "special_offer"
  );
  const [posterDesign, setPosterDesign] = useState<PosterDesignId>("premium");
  const [bgRemovalMode, setBgRemovalMode] = useState<BgRemovalMode>("full");
  const [useAiBackground, setUseAiBackground] = useState(true);
  const [regenerateAiBackground, setRegenerateAiBackground] = useState(false);
  const [showDiscountPercent, setShowDiscountPercent] = useState(true);
  const [issueDescription, setIssueDescription] = useState("");
  const [uploadedImageUrl, setUploadedImageUrl] = useState<string | null>(null);
  const [uploadedImageBlob, setUploadedImageBlob] = useState<Blob | null>(null);
  const [primaryColor, setPrimaryColor] = useState(defaultMeta.primary);
  const [secondaryColor, setSecondaryColor] = useState(defaultMeta.secondary);

  const [posterUrl, setPosterUrl] = useState<string | null>(null);
  const [posterBlob, setPosterBlob] = useState<Blob | null>(null);
  const [status, setStatus] = useState("");
  const [generating, setGenerating] = useState(false);
  const [loadingProducts, setLoadingProducts] = useState(false);

  const currentStore = useMemo(
    () => stores.find((s) => storeId(s) === selectedStoreId) ?? null,
    [stores, selectedStoreId]
  );

  useEffect(() => {
    apiFetch("/api/stores").then(async (res) => {
      if (!res.ok) return;
      const json = (await res.json()) as StoreRow[];
      setStores(json);
      const first = json[0] ? storeId(json[0]) : "";
      if (first) setSelectedStoreId(first);
    });
    void preloadBackgroundRemoval();
  }, [token]);

  const loadProducts = useCallback(async () => {
    if (!selectedStoreId) return;
    setLoadingProducts(true);
    try {
      const params = new URLSearchParams({
        storeId: selectedStoreId,
        page: "1",
        pageSize: search.trim() ? "80" : "40",
      });
      if (isClearance) params.set("clearanceOnly", "true");
      if (search.trim()) params.set("search", search.trim());
      const res = await apiFetch(`/api/products?${params}`);
      if (!res.ok) return;
      const json = (await res.json()) as ProductListResponse;
      setProducts(json.items ?? json.Items ?? []);
    } finally {
      setLoadingProducts(false);
    }
  }, [selectedStoreId, search, isClearance]);

  useEffect(() => {
    if (!selectedStoreId) return;
    const timer = setTimeout(loadProducts, 300);
    return () => clearTimeout(timer);
  }, [selectedStoreId, search, loadProducts]);

  useEffect(() => {
    const meta = getOfferMeta(offerType);
    setPrimaryColor(meta.primary);
    setSecondaryColor(meta.secondary);
  }, [offerType]);

  function applyTemplateColors() {
    const meta = getOfferMeta(offerType);
    setPrimaryColor(meta.primary);
    setSecondaryColor(meta.secondary);
  }

  const activeMeta = getOfferMeta(offerType);
  const resolvedPrimary = normalizeHexColor(primaryColor, activeMeta.primary);
  const resolvedSecondary = normalizeHexColor(secondaryColor, activeMeta.secondary);

  function applyProduct(p: ProductRow) {
    const id = productId(p);
    setSelectedProductId(id);
    setProductName(p.name ?? p.Name ?? "");
    setImageUrl(p.imageUrl ?? p.ImageUrl ?? "");
    const unit = p.unitPrice ?? p.UnitPrice ?? 0;
    setOriginalPrice(unit > 0 ? String(unit) : "");
    const discount = p.maxDiscountPercent ?? p.MaxDiscountPercent ?? 0;
    const suggested = suggestedSalePrice(unit, discount);
    setSalePrice(suggested !== null ? String(suggested) : "");
    setValidUntil(formatValidUntil(p.nearestExpiry ?? p.NearestExpiry));
    setIssueDescription("");
    clearUploadedImage();
    setBgRemovalMode("full");
    setPosterUrl(null);
    setPosterBlob(null);
    setStatus("");
  }

  function clearUploadedImage() {
    if (uploadedImageUrl) URL.revokeObjectURL(uploadedImageUrl);
    setUploadedImageUrl(null);
    setUploadedImageBlob(null);
  }

  function onImageFileSelected(file: File | null) {
    clearUploadedImage();
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setStatus("Please choose an image file.");
      return;
    }
    setUploadedImageBlob(file);
    setUploadedImageUrl(URL.createObjectURL(file));
    setImageUrl("");
    setBgRemovalMode("full");
    setPosterUrl(null);
    setPosterBlob(null);
    setStatus("");
  }

  async function generatePoster(overrideMode?: BgRemovalMode, forceNewAiBackground = false) {
    if (!currentStore || !productName.trim()) {
      setStatus("Select a product and enter a name.");
      return;
    }

    const original = Number(originalPrice);
    if (!Number.isFinite(original) || original <= 0) {
      setStatus("Enter a valid original price.");
      return;
    }

    const imageSourceUrl = uploadedImageBlob ? null : imageUrl.trim() || null;
    const mode = overrideMode ?? bgRemovalMode;
    const hasImage = !!(uploadedImageBlob || imageSourceUrl);
    const wantsAiBackground = useAiBackground || forceNewAiBackground;

    setGenerating(true);
    setStatus(
      wantsAiBackground
        ? "Generating AI scene and building poster…"
        : hasImage
          ? BG_MODE_STATUS[mode]
          : "Building poster…"
    );
    setPosterUrl(null);
    setPosterBlob(null);

    try {
      let processedImageBlob: Blob | null = null;

      if (hasImage) {
        processedImageBlob = uploadedImageBlob
          ? await prepareProductImageBlob(uploadedImageBlob, mode, productName.trim())
          : await prepareProductImageFromUrl(imageSourceUrl!, mode, productName.trim());
      }

      let backgroundImageUrl: string | null = null;
      let aiBackgroundMessage: string | null = null;

      if (wantsAiBackground) {
        const bg = await fetchPosterBackground({
          offerType,
          primaryColor: resolvedPrimary,
          secondaryColor: resolvedSecondary,
          storeName: currentStore.name ?? currentStore.Name ?? "Our Store",
          regenerate: forceNewAiBackground || regenerateAiBackground,
        });
        backgroundImageUrl = bg.backgroundUrl;
        aiBackgroundMessage = bg.message;
        if (forceNewAiBackground || regenerateAiBackground) {
          setRegenerateAiBackground(false);
        }
      }

      const blob = await renderPoster({
        productName: productName.trim(),
        productImageUrl: processedImageBlob ? null : imageSourceUrl,
        productImageBlob: processedImageBlob,
        originalPrice: original,
        salePrice: parseOptionalPrice(salePrice),
        offerType,
        designId: posterDesign,
        storeName: currentStore.name ?? currentStore.Name ?? "Our Store",
        storeAddress: formatStoreAddress(currentStore),
        storeLogoUrl: currentStore.logoUrl ?? currentStore.LogoUrl ?? null,
        validUntil: validUntil.trim() || null,
        issueDescription: isClearance ? issueDescription.trim() || null : null,
        primaryColor: resolvedPrimary,
        secondaryColor: resolvedSecondary,
        showDiscountPercent,
        useAiBackground: wantsAiBackground && !!backgroundImageUrl,
        backgroundImageUrl,
      });

      const url = URL.createObjectURL(blob);
      setPosterUrl(url);
      setPosterBlob(blob);
      setBgRemovalMode(mode);
      setStatus(
        aiBackgroundMessage
          ? `${aiBackgroundMessage} Poster ready — download or share on WhatsApp.`
          : wantsAiBackground && backgroundImageUrl
            ? "Poster ready with AI background — download or share on WhatsApp."
            : hasImage && mode === "full"
              ? "Poster ready — if the cutout looks wrong, try the image options below."
              : "Poster ready — download or share on WhatsApp."
      );
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Failed to generate poster.");
    } finally {
      setGenerating(false);
    }
  }

  useEffect(() => {
    return () => {
      if (posterUrl) URL.revokeObjectURL(posterUrl);
      if (uploadedImageUrl) URL.revokeObjectURL(uploadedImageUrl);
    };
  }, [posterUrl, uploadedImageUrl]);

  async function onDownload() {
    if (!posterBlob) return;
    downloadPosterBlob(posterBlob, productName);
  }

  async function onWhatsApp() {
    if (!posterBlob || !currentStore) return;
    const original = Number(originalPrice);
    const caption = buildWhatsAppCaption(
      productName,
      original,
      parseOptionalPrice(salePrice),
      currentStore.name ?? currentStore.Name ?? "Our store",
      isClearance ? issueDescription : null
    );
    const result = await sharePosterOnWhatsApp(posterBlob, caption);
    if (result === "download_fallback") {
      downloadPosterBlob(posterBlob, productName);
      setStatus("WhatsApp opened — attach the downloaded poster image to your message.");
    }
  }

  const previewOriginal = Number(originalPrice);
  const previewSale = parseOptionalPrice(salePrice);
  const showSuggestedHint =
    previewSale !== null &&
    Number.isFinite(previewOriginal) &&
    previewSale < previewOriginal;
  const posterDiscountPercent =
    showSuggestedHint && previewSale !== null
      ? discountPercentFromPrices(previewOriginal, previewSale)
      : 0;

  return (
    <div className="promo-builder-grid">
      <div className="card promo-form-card">
        <h3 style={{ marginTop: 0 }}>1. Select product</h3>
        <div className="promo-form-stack">
          <select
            className="input"
            value={selectedStoreId}
            onChange={(e) => {
              setSelectedStoreId(e.target.value);
              setSelectedProductId("");
            }}
          >
            <option value="">Select store</option>
            {stores.map((s) => {
              const id = storeId(s);
              return (
                <option key={id} value={id}>
                  {s.name ?? s.Name}
                </option>
              );
            })}
          </select>

          <input
            className="input"
            placeholder={
              isClearance
                ? "Search by partial name or SKU (e.g. “a” finds a1, a2, a3)"
                : "Search products by name or SKU"
            }
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />

          <div className="promo-product-pick">
            {loadingProducts ? (
              <p className="muted">Loading products…</p>
            ) : products.length === 0 ? (
              <p className="muted">
                {isClearance
                  ? "No imperfect-sale stock found. Mark items in Inventory first."
                  : "No products found. Sync WooCommerce catalog first."}
              </p>
            ) : (
              products.map((p) => {
                const id = productId(p);
                const selected = id === selectedProductId;
                return (
                  <button
                    key={id}
                    type="button"
                    className={`promo-product-option${selected ? " selected" : ""}`}
                    onClick={() => applyProduct(p)}
                  >
                    <img
                      src={p.imageUrl ?? p.ImageUrl ?? PLACEHOLDER}
                      alt=""
                      className="promo-product-thumb"
                    />
                    <span>
                      <strong>{p.name ?? p.Name}</strong>
                      <span className="muted promo-product-meta">
                        {p.barcode ?? p.Barcode ?? p.sku ?? p.Sku ?? "—"} · {formatAud(p.unitPrice ?? p.UnitPrice ?? 0)}
                      </span>
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>

        <h3>2. Edit details</h3>
        <div className="promo-form-stack">
          <label className="promo-label">
            Product name
            <input className="input" value={productName} onChange={(e) => setProductName(e.target.value)} />
          </label>

          <label className="promo-label">
            Product image URL
            <input className="input" value={imageUrl} onChange={(e) => {
              setImageUrl(e.target.value);
              if (e.target.value.trim()) clearUploadedImage();
            }} />
            <span className="muted promo-hint">From WooCommerce catalog — or upload your own photo below.</span>
          </label>

          <label className="promo-label">
            Upload product photo
            <input
              className="input"
              type="file"
              accept="image/*"
              onChange={(e) => onImageFileSelected(e.target.files?.[0] ?? null)}
            />
          </label>

          {uploadedImageUrl ? (
            <img src={uploadedImageUrl} alt="" className="promo-image-preview" />
          ) : imageUrl ? (
            <img src={imageUrl} alt="" className="promo-image-preview" onError={(e) => {
              (e.target as HTMLImageElement).src = PLACEHOLDER;
            }} />
          ) : null}

          {isClearance ? (
            <label className="promo-label">
              Issue description
              <textarea
                className="input"
                rows={3}
                value={issueDescription}
                onChange={(e) => setIssueDescription(e.target.value)}
                placeholder="e.g. Damaged during transport, seal intact"
              />
              <span className="muted promo-hint">Shown on the poster and WhatsApp caption so customers know what is imperfect.</span>
            </label>
          ) : null}

          <div className="promo-price-row">
            <label className="promo-label">
              Original price ($)
              <input
                className="input"
                type="number"
                min="0"
                step="0.01"
                value={originalPrice}
                onChange={(e) => setOriginalPrice(e.target.value)}
              />
            </label>
            <label className="promo-label">
              Sale price ($)
              <input
                className="input"
                type="number"
                min="0"
                step="0.01"
                placeholder="Leave empty for original only"
                value={salePrice}
                onChange={(e) => setSalePrice(e.target.value)}
              />
              {showSuggestedHint ? (
                <span className="muted promo-hint">Suggested from expiry discount rules.</span>
              ) : (
                <span className="muted promo-hint">Empty = poster shows original price only.</span>
              )}
            </label>
          </div>
          {posterDiscountPercent > 0 && showDiscountPercent ? (
            <p className="muted promo-hint" style={{ margin: "-0.25rem 0 0" }}>
              Poster discount badge: <strong>-{posterDiscountPercent}%</strong> (from was/now prices)
            </p>
          ) : null}

          <label className="promo-checkbox">
            <input
              type="checkbox"
              checked={showDiscountPercent}
              onChange={(e) => setShowDiscountPercent(e.target.checked)}
              disabled={!showSuggestedHint}
            />
            Show discount percentage on poster
          </label>
          {!showSuggestedHint ? (
            <span className="muted promo-hint">Add a sale price lower than original to enable the discount badge.</span>
          ) : null}

          <label className="promo-label">
            Valid until
            <input className="input" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} placeholder="e.g. 26/06/2026" />
          </label>
        </div>

        <h3>{isClearance ? "3. Poster style" : "3. Offer type"}</h3>
        {isClearance ? (
          <div className="promo-offer-card selected" style={{ maxWidth: 320 }}>
            <span
              className="promo-offer-swatch"
              style={{
                background: `linear-gradient(135deg, ${resolvedPrimary}, ${resolvedSecondary})`,
              }}
            />
            <strong>{CLEARANCE_OFFER_TYPE.label}</strong>
            <span className="muted">{CLEARANCE_OFFER_TYPE.subtitle}</span>
          </div>
        ) : (
          <div className="promo-offer-grid">
            {offerTypes.map((o) => (
              <button
                key={o.id}
                type="button"
                className={`promo-offer-card${offerType === o.id ? " selected" : ""}`}
                onClick={() => setOfferType(o.id)}
              >
                <span
                  className="promo-offer-swatch"
                  style={{ background: `linear-gradient(135deg, ${o.primary}, ${o.secondary})` }}
                />
                <strong>{o.label}</strong>
                <span className="muted">{o.subtitle}</span>
              </button>
            ))}
          </div>
        )}

        <h3>4. Poster design</h3>
        <p className="muted" style={{ marginTop: 0 }}>
          Pick a layout — all designs use your offer type copy and brand colours.
        </p>
        <div className="promo-design-grid">
          {POSTER_DESIGNS.map((design) => (
            <button
              key={design.id}
              type="button"
              className={`promo-design-card${posterDesign === design.id ? " selected" : ""}`}
              onClick={() => {
                setPosterDesign(design.id);
                setPosterUrl(null);
                setPosterBlob(null);
              }}
            >
              <span
                className={`promo-design-preview promo-design-preview-${design.id}`}
                style={{
                  background: `linear-gradient(135deg, ${resolvedPrimary}, ${resolvedSecondary})`,
                }}
                aria-hidden
              />
              <strong>{design.label}</strong>
              <span className="muted">{design.subtitle}</span>
            </button>
          ))}
        </div>

        <h3>5. Poster colours</h3>
        <p className="muted" style={{ marginTop: 0 }}>
          Choose your brand colours — they drive the background, badges, price accents, and footer.
        </p>
        <div
          className="promo-color-preview"
          style={{
            background: `linear-gradient(135deg, ${resolvedPrimary}, ${resolvedSecondary})`,
          }}
          aria-hidden
        />
        <div className="promo-color-grid">
          <label className="promo-label">
            Primary colour
            <div className="promo-color-input-row">
              <input
                type="color"
                value={resolvedPrimary}
                onChange={(e) => setPrimaryColor(e.target.value)}
                aria-label="Primary colour"
              />
              <input
                className="input"
                value={primaryColor}
                onChange={(e) => setPrimaryColor(e.target.value)}
                placeholder="#b8943f"
              />
            </div>
          </label>
          <label className="promo-label">
            Secondary colour
            <div className="promo-color-input-row">
              <input
                type="color"
                value={resolvedSecondary}
                onChange={(e) => setSecondaryColor(e.target.value)}
                aria-label="Secondary colour"
              />
              <input
                className="input"
                value={secondaryColor}
                onChange={(e) => setSecondaryColor(e.target.value)}
                placeholder="#f0d78c"
              />
            </div>
          </label>
        </div>
        <button type="button" className="btn-secondary" onClick={applyTemplateColors}>
          Reset to template colours
        </button>

        <label className="promo-checkbox">
          <input type="checkbox" checked={useAiBackground} onChange={(e) => setUseAiBackground(e.target.checked)} />
          Use AI-generated background scene
        </label>

        <p className="muted promo-hint" style={{ marginTop: -8 }}>
          Product photo, prices, and store details stay exact. OpenAI paints the optional backdrop (gpt-image-2).
          Product cutouts use OpenAI first (gpt-image-1.5), with browser fallback if needed.
        </p>

        <p className="muted promo-hint" style={{ marginTop: 16 }}>
          Product photos use OpenAI background removal first. If the cutout looks wrong after generating, try smart
          cleanup or the original photo below.
        </p>

        <button type="button" className="btn promo-generate-btn" onClick={() => generatePoster()} disabled={generating}>
          {generating ? "Generating poster…" : "Generate poster"}
        </button>

        {status ? <p className={status.includes("Failed") || status.includes("Enter") ? "error" : "success"}>{status}</p> : null}
      </div>

      <div className="card promo-preview-card">
        <h3 style={{ marginTop: 0 }}>Poster preview</h3>
        {posterUrl ? (
          <>
            <p className="muted promo-bg-mode-label">
              Image mode: <strong>{BG_MODE_LABELS[bgRemovalMode]}</strong>
            </p>
            <img src={posterUrl} alt="Generated promotion poster" className="promo-poster-preview" />
            <div className="promo-preview-actions">
              <button type="button" className="btn-secondary" onClick={onDownload}>
                Download PNG
              </button>
              <button type="button" className="btn" onClick={onWhatsApp}>
                Share on WhatsApp
              </button>
            </div>

            {useAiBackground ? (
              <div className="promo-retry-section">
                <h4>Want a different AI scene?</h4>
                <p className="muted">
                  Regenerate only the backdrop. Product photo, prices, and text stay the same.
                </p>
                <div className="promo-retry-actions">
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={generating}
                    onClick={() => void generatePoster(undefined, true)}
                  >
                    Regenerate AI background
                  </button>
                </div>
              </div>
            ) : null}

            {(uploadedImageBlob || imageUrl.trim()) ? (
              <div className="promo-retry-section">
                <h4>Not happy with the product image?</h4>
                <p className="muted">
                  We start with OpenAI product cutout. If the cutout looks faulty, try smart cleanup — it
                  falls back to browser removal or the full catalog pack shot when needed. If that still looks
                  wrong, use the original photo.
                </p>
                <div className="promo-retry-actions">
                  {bgRemovalMode !== "full" ? (
                    <button
                      type="button"
                      className="btn-secondary"
                      disabled={generating}
                      onClick={() => void generatePoster("full")}
                    >
                      Try full background removal
                    </button>
                  ) : null}
                  {bgRemovalMode !== "smart" ? (
                    <button
                      type="button"
                      className="btn-secondary"
                      disabled={generating}
                      onClick={() => void generatePoster("smart")}
                    >
                      Try smart cleanup (full pack shot)
                    </button>
                  ) : null}
                  {bgRemovalMode !== "none" ? (
                    <button
                      type="button"
                      className="btn-secondary"
                      disabled={generating}
                      onClick={() => void generatePoster("none")}
                    >
                      Use original photo (no removal)
                    </button>
                  ) : null}
                </div>
              </div>
            ) : null}
          </>
        ) : (
          <div className="promo-preview-empty muted">
            <p>Your poster preview appears here after you generate.</p>
            <p>Select a product, choose a template, then click Generate poster.</p>
          </div>
        )}
      </div>
    </div>
  );
}
