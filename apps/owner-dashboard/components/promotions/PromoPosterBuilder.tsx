"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { apiFetch, formatApiError } from "../../lib/api";
import { formatAud } from "../../lib/currency";
import { ImageDropZone } from "../images/ImageDropZone";
import { CLEARANCE_OFFER_TYPE, getOfferMeta, PROMO_OFFER_TYPES } from "../../lib/promotions/offerTypes";
import {
  formatStoreAddress,
  formatValidUntil,
  formatValidUntilDisplay,
  parseOptionalPrice,
  productId,
  productPosterName,
  storeId,
  suggestedSalePrice,
} from "../../lib/promotions/productHelpers";
import { discountPercentFromPrices } from "../../lib/promotions/discountPercent";
import { fetchAiPoster } from "../../lib/promotions/fetchAiPoster";
import {
  buildWhatsAppCaption,
  downloadPosterBlob,
  sharePosterOnWhatsApp,
} from "../../lib/promotions/sharePoster";
import type { OfferType, ProductRow, StoreRow } from "../../lib/promotions/types";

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

export function PromoPosterBuilder({
  token,
  variant = "promo",
}: {
  token: string;
  variant?: "promo" | "clearance";
}) {
  const router = useRouter();
  const [stores, setStores] = useState<StoreRow[]>([]);
  const [selectedStoreId, setSelectedStoreId] = useState("");
  const [search, setSearch] = useState("");
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [selectedProductId, setSelectedProductId] = useState("");

  const [productName, setProductName] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [originalPrice, setOriginalPrice] = useState("");
  const [salePrice, setSalePrice] = useState("");
  const [discountPercentInput, setDiscountPercentInput] = useState("20");
  const [priceMode, setPriceMode] = useState<"percent" | "price">("percent");
  const [validUntil, setValidUntil] = useState("");
  const isClearance = variant === "clearance";
  const offerTypes = isClearance ? [CLEARANCE_OFFER_TYPE] : PROMO_OFFER_TYPES;

  const [offerType, setOfferType] = useState<OfferType>(
    isClearance ? "damaged_product" : "special_offer"
  );
  const [showDiscountPercent, setShowDiscountPercent] = useState(true);
  const [issueDescription, setIssueDescription] = useState("");
  const [customMessage, setCustomMessage] = useState("");
  const [uploadedImageUrl, setUploadedImageUrl] = useState<string | null>(null);
  const [uploadedImageBlob, setUploadedImageBlob] = useState<Blob | null>(null);
  const [photoPickerOpen, setPhotoPickerOpen] = useState(false);

  const [posterUrl, setPosterUrl] = useState<string | null>(null);
  const [posterBlob, setPosterBlob] = useState<Blob | null>(null);
  const [alsoAppPoster, setAlsoAppPoster] = useState(true);
  const [appPosterUrl, setAppPosterUrl] = useState<string | null>(null);
  const [appPosterBlob, setAppPosterBlob] = useState<Blob | null>(null);
  const [generatedPosterId, setGeneratedPosterId] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const [generating, setGenerating] = useState(false);
  const [publishingDeal, setPublishingDeal] = useState(false);
  const [dealPublished, setDealPublished] = useState(false);
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [posterUsage, setPosterUsage] = useState<{ used: number; limit: number; remaining: number } | null>(
    null
  );

  const currentStore = useMemo(
    () => stores.find((s) => storeId(s) === selectedStoreId) ?? null,
    [stores, selectedStoreId]
  );

  const loadPosterUsage = useCallback(async (sid: string) => {
    if (!sid) {
      setPosterUsage(null);
      return;
    }
    try {
      const res = await apiFetch(`/api/posters/usage?storeId=${encodeURIComponent(sid)}`);
      if (!res.ok) return;
      const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      const used = Number(body.used ?? body.Used ?? 0);
      const limit = Number(body.limit ?? body.Limit ?? 90);
      const remaining = Number(body.remaining ?? body.Remaining ?? Math.max(0, limit - used));
      setPosterUsage({ used, limit, remaining });
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    apiFetch("/api/stores").then(async (res) => {
      if (!res.ok) return;
      const json = (await res.json()) as StoreRow[];
      setStores(json);
      const first = json[0] ? storeId(json[0]) : "";
      if (first) setSelectedStoreId(first);
    });
  }, [token]);

  useEffect(() => {
    if (!selectedStoreId) {
      setPosterUsage(null);
      return;
    }
    void loadPosterUsage(selectedStoreId);
  }, [selectedStoreId, loadPosterUsage]);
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

  function applyProduct(p: ProductRow) {
    const id = productId(p);
    setSelectedProductId(id);
    setProductName(productPosterName(p));
    setImageUrl(p.imageUrl ?? p.ImageUrl ?? "");
    const unit = p.unitPrice ?? p.UnitPrice ?? 0;
    setOriginalPrice(unit > 0 ? String(unit) : "");
    const discount = p.maxDiscountPercent ?? p.MaxDiscountPercent ?? 0;
    if (isClearance) {
      const pct = discount > 0 ? discount : 20;
      setDiscountPercentInput(String(pct));
      setPriceMode("percent");
      const suggested = suggestedSalePrice(unit, pct);
      setSalePrice(suggested !== null ? String(suggested) : "");
    } else {
      const suggested = suggestedSalePrice(unit, discount);
      setSalePrice(suggested !== null ? String(suggested) : "");
    }
    setValidUntil(formatValidUntil(p.nearestExpiry ?? p.NearestExpiry));
    setIssueDescription("");
    clearUploadedImage();
    setPosterUrl(null);
    setPosterBlob(null);
    setDealPublished(false);
    setStatus("");
  }

  function clearancePreviewSale(original: number): number | null {
    if (priceMode === "percent") {
      const pct = Number(discountPercentInput);
      if (!Number.isFinite(pct) || pct < 0 || pct > 95) return null;
      if (pct === 0) return original;
      return Math.round(original * (1 - pct / 100) * 100) / 100;
    }
    return parseOptionalPrice(salePrice);
  }

  function clearUploadedImage() {
    if (uploadedImageUrl) URL.revokeObjectURL(uploadedImageUrl);
    setUploadedImageUrl(null);
    setUploadedImageBlob(null);
    setPhotoPickerOpen(false);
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
    setPosterUrl(null);
    setPosterBlob(null);
    setPhotoPickerOpen(false);
    setStatus("");
  }

  async function publishDealFromPoster(saleOverride?: number | null): Promise<boolean> {
    if (!selectedProductId) {
      setStatus("Select a product first so the deal can be linked to it.");
      return false;
    }
    const original = Number(originalPrice);
    if (!Number.isFinite(original) || original <= 0) {
      setStatus("Enter a valid original price before publishing a deal.");
      return false;
    }
    const sale =
      saleOverride !== undefined
        ? saleOverride
        : isClearance
          ? clearancePreviewSale(original)
          : parseOptionalPrice(salePrice);
    if (sale === null || !Number.isFinite(sale) || sale < 0 || sale >= original) {
      setStatus("Enter a selling price lower than the original to publish a deal.");
      return false;
    }

    setPublishingDeal(true);
    try {
      const res = await apiFetch("/api/inventory/set-deal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId: selectedProductId, salePrice: sale }),
      });
      const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        setStatus(formatApiError(body, `Could not publish deal (${res.status})`));
        return false;
      }
      const name = String(body.productName ?? body.ProductName ?? productName.trim());
      const pct = Number(body.discountPercent ?? body.DiscountPercent ?? discountPercentFromPrices(original, sale));
      const liveSale = Number(body.salePrice ?? body.SalePrice ?? sale);
      setDealPublished(true);
      setStatus(
        `Deal live for ${name}: ${pct}% off → ${formatAud(liveSale)} (shows in the customer app Deals).`
      );
      return true;
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Could not publish deal.");
      return false;
    } finally {
      setPublishingDeal(false);
    }
  }

  function offerPublishDealPrompt(sale: number, original: number) {
    const pct = discountPercentFromPrices(original, sale);
    return window.confirm(
      `Publish this offer as a deal in the customer app?\n\n${productName.trim()}\nWas ${formatAud(original)} → now ${formatAud(sale)} (${pct}% off)\n\nYou can skip and still download or share the poster.`
    );
  }

  async function generatePoster(regenerate = false, mode: "social" | "app" | "both" = "social") {
    if (!currentStore || !productName.trim()) {
      setStatus("Select a product and enter a name.");
      return;
    }

    const original = Number(originalPrice);
    if (!Number.isFinite(original) || original <= 0) {
      setStatus("Enter a valid original price.");
      return;
    }

    if (!isClearance && offerType === "custom_message" && !customMessage.trim()) {
      setStatus("Enter your custom promotional message.");
      return;
    }

    const previewSale = isClearance ? clearancePreviewSale(original) : parseOptionalPrice(salePrice);
    if (isClearance && previewSale === null) {
      setStatus(
        priceMode === "percent"
          ? "Enter a discount percent between 0 and 95."
          : "Enter a valid selling price."
      );
      return;
    }
    if (isClearance && previewSale !== null && previewSale > original) {
      setStatus("Selling price cannot be higher than the original price.");
      return;
    }
    const discount =
      previewSale !== null && previewSale < original
        ? discountPercentFromPrices(original, previewSale)
        : 0;

    const wantsSocial = mode !== "app";
    const wantsApp = mode === "app" || mode === "both";
    const needed = (wantsSocial ? 1 : 0) + (wantsApp ? 1 : 0);
    if ((posterUsage?.remaining ?? needed) < needed) {
      setStatus(`This needs ${needed} poster credit${needed === 1 ? "" : "s"}, and ${posterUsage?.remaining ?? 0} remain this month.`);
      return;
    }

    setGenerating(true);
    setStatus(regenerate ? "AI is creating a new poster design…" : "AI is designing your poster…");
    if (wantsSocial) {
      setPosterUrl(null);
      setPosterBlob(null);
    }
    if (wantsApp) {
      setAppPosterUrl(null);
      setAppPosterBlob(null);
      setGeneratedPosterId(null);
    }
    setDealPublished(false);

    const posterInput = {
      storeId: selectedStoreId,
      productName: productName.trim(),
      originalPrice: original,
      salePrice: previewSale,
      offerType,
      storeName: currentStore.name ?? currentStore.Name ?? "Our Store",
      storeAddress: formatStoreAddress(currentStore),
      validUntil: formatValidUntilDisplay(validUntil.trim()) || null,
      issueDescription: isClearance ? issueDescription.trim() || null : null,
      customMessage: !isClearance ? customMessage.trim() || null : null,
      showDiscountPercent,
      discountPercent: discount,
      regenerate,
      productImageBlob: uploadedImageBlob,
    };
    const catalogImage = uploadedImageBlob ? null : imageUrl.trim() || null;

    try {
      let lastUsage: { used: number; limit: number; remaining: number } | null = null;
      const rememberUsage = (result: { postersRemaining?: number | null; postersLimit?: number | null; postersUsed?: number | null }) => {
        if (result.postersRemaining != null && result.postersLimit != null && result.postersUsed != null) {
          lastUsage = {
            used: result.postersUsed,
            limit: result.postersLimit,
            remaining: result.postersRemaining,
          };
          setPosterUsage(lastUsage);
        }
      };

      if (wantsSocial) {
        const result = await fetchAiPoster({ ...posterInput, format: "social" }, catalogImage);
        rememberUsage(result);
        if (!result.blob) {
          setStatus(result.message ?? "Failed to generate poster.");
          return;
        }
        const url = URL.createObjectURL(result.blob);
        setPosterUrl(url);
        setPosterBlob(result.blob);
      }

      if (wantsApp) {
        setStatus("AI is designing the 1:1 app banner poster…");
        const appResult = await fetchAiPoster({ ...posterInput, format: "app" }, catalogImage);
        rememberUsage(appResult);
        if (!appResult.blob || !appResult.generatedPosterId) {
          setStatus(appResult.message ?? "The social poster is ready, but the 1:1 app poster could not be generated.");
          if (!wantsSocial) return;
        } else {
          const appUrl = URL.createObjectURL(appResult.blob);
          setAppPosterUrl(appUrl);
          setAppPosterBlob(appResult.blob);
          setGeneratedPosterId(appResult.generatedPosterId);
        }
      }

      if (!lastUsage) void loadPosterUsage(selectedStoreId);
      setStatus(
        wantsSocial && wantsApp
          ? "4:5 social poster and 1:1 app poster are ready."
          : wantsApp
            ? "1:1 app poster ready. It shows the discount, not the price."
            : "4:5 poster ready — download or share on WhatsApp."
      );

      const canOfferDeal =
        !!selectedProductId &&
        previewSale !== null &&
        previewSale < original;
      if (canOfferDeal && offerPublishDealPrompt(previewSale, original)) {
        await publishDealFromPoster(previewSale);
      }
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Failed to generate poster.");
    } finally {
      setGenerating(false);
    }
  }

  useEffect(() => {
    return () => {
      if (posterUrl) URL.revokeObjectURL(posterUrl);
      if (appPosterUrl) URL.revokeObjectURL(appPosterUrl);
      if (uploadedImageUrl) URL.revokeObjectURL(uploadedImageUrl);
    };
  }, [posterUrl, appPosterUrl, uploadedImageUrl]);

  async function onDownload() {
    const blob = posterBlob ?? appPosterBlob;
    if (!blob) return;
    downloadPosterBlob(blob, productName);
  }

  async function onWhatsApp() {
    const blob = posterBlob ?? appPosterBlob;
    if (!blob || !currentStore) return;
    const original = Number(originalPrice);
    const offerMeta = getOfferMeta(offerType);
    const offerHeadline =
      customMessage.trim() ||
      (offerType === "custom_message" ? null : offerMeta.badgeText);
    const caption = buildWhatsAppCaption(
      productName,
      original,
      isClearance ? clearancePreviewSale(original) : parseOptionalPrice(salePrice),
      currentStore.name ?? currentStore.Name ?? "Our store",
      isClearance ? issueDescription : null,
      isClearance ? null : offerHeadline
    );
    const result = await sharePosterOnWhatsApp(blob, caption);
    if (result === "download_fallback") {
      downloadPosterBlob(blob, productName);
      setStatus("WhatsApp opened — attach the downloaded poster image to your message.");
    }
  }

  async function onPromoteToBanner() {
    if (!generatedPosterId || !selectedStoreId) {
      setStatus("Generate the 1:1 app poster first. App banners can only use that poster.");
      return;
    }
    if (!selectedProductId) {
      setStatus("Select a product first so the banner can link to it.");
      return;
    }
    setGenerating(true);
    setStatus("");
    try {
      const form = new FormData();
      form.append("generatedPosterId", generatedPosterId);
      form.append("title", productName.trim() || "Promotion");
      form.append("sortOrder", "0");
      form.append("productIds", selectedProductId);
      const res = await apiFetch(`/api/stores/${selectedStoreId}/banners`, { method: "POST", body: form });
      const body = (await res.json().catch(() => ({}))) as { message?: string; title?: string; detail?: string };
      if (!res.ok) {
        const msg = body.message ?? body.detail ?? body.title ?? `Could not promote (${res.status})`;
        setStatus(
          msg.includes("5") || msg.toLowerCase().includes("banner")
            ? `${msg} Free a slot on the Banners page.`
            : msg
        );
        return;
      }
      router.push("/banners?promoted=1");
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Promote failed.");
    } finally {
      setGenerating(false);
    }
  }

  const previewOriginal = Number(originalPrice);
  const previewSale = isClearance
    ? Number.isFinite(previewOriginal) && previewOriginal > 0
      ? clearancePreviewSale(previewOriginal)
      : null
    : parseOptionalPrice(salePrice);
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
      <div className="panel promo-form-card">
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

          <div className="promo-label">
            Product photo
            {!photoPickerOpen ? (
              <button
                type="button"
                className="btn"
                style={{ width: "fit-content" }}
                onClick={() => setPhotoPickerOpen(true)}
              >
                {uploadedImageUrl ? "Change photo" : "Upload photo"}
              </button>
            ) : (
              <>
                <ImageDropZone
                  onFile={(file) => onImageFileSelected(file)}
                  onError={(message) => setStatus(message)}
                  label="Drop photo here"
                  hint="Browse or drag from your computer or a webpage"
                />
                <button
                  type="button"
                  className="btn"
                  style={{ width: "fit-content", marginTop: 8 }}
                  onClick={() => setPhotoPickerOpen(false)}
                >
                  Cancel
                </button>
              </>
            )}
            <span className="muted promo-hint">
              Optional — click Upload/Change photo, then browse or drop an image.
            </span>
          </div>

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

          {isClearance ? (
            <>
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
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button
                  type="button"
                  className={priceMode === "percent" ? "btn" : "btn-secondary"}
                  onClick={() => setPriceMode("percent")}
                >
                  Discount %
                </button>
                <button
                  type="button"
                  className={priceMode === "price" ? "btn" : "btn-secondary"}
                  onClick={() => setPriceMode("price")}
                >
                  Selling price
                </button>
              </div>
              {priceMode === "percent" ? (
                <label className="promo-label">
                  Discount percent
                  <input
                    className="input"
                    type="number"
                    min={0}
                    max={95}
                    step={1}
                    value={discountPercentInput}
                    onChange={(e) => {
                      setDiscountPercentInput(e.target.value);
                      const original = Number(originalPrice);
                      const pct = Number(e.target.value);
                      if (Number.isFinite(original) && original > 0 && Number.isFinite(pct) && pct >= 0 && pct <= 95) {
                        setSalePrice((Math.round(original * (1 - pct / 100) * 100) / 100).toFixed(2));
                      }
                    }}
                  />
                  <span className="muted promo-hint">Same as Deals tab — poster uses this % or the derived selling price.</span>
                </label>
              ) : (
                <label className="promo-label">
                  Selling price (AUD)
                  <input
                    className="input"
                    type="number"
                    min={0}
                    step={0.01}
                    value={salePrice}
                    onChange={(e) => setSalePrice(e.target.value)}
                  />
                  <span className="muted promo-hint">Must be at or below the original price.</span>
                </label>
              )}
              {showSuggestedHint && previewSale !== null ? (
                <p className="muted promo-hint" style={{ margin: 0 }}>
                  Customers see <strong>{formatAud(previewSale)}</strong>
                  {posterDiscountPercent > 0 ? (
                    <>
                      {" "}
                      (<strong>{posterDiscountPercent}% off</strong> was {formatAud(previewOriginal)})
                    </>
                  ) : null}
                  .
                </p>
              ) : (
                <span className="muted promo-hint">Enter a valid discount % or selling price for the poster.</span>
              )}
            </>
          ) : (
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
                  <span className="muted promo-hint">Suggested from current catalog discount.</span>
                ) : (
                  <span className="muted promo-hint">Empty = poster shows original price only.</span>
                )}
              </label>
            </div>
          )}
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
            <span className="muted promo-hint">
              {isClearance
                ? "Enter a discount % or selling price below the original to enable the discount badge."
                : "Add a sale price lower than original to enable the discount badge."}
            </span>
          ) : null}

          <label className="promo-label">
            Valid until
            <input
              className="input"
              type="date"
              value={validUntil}
              onChange={(e) => setValidUntil(e.target.value)}
              aria-label="Valid until date"
            />
          </label>
        </div>

        <h3>{isClearance ? "3. Poster style" : "3. Offer type"}</h3>
        <p className="muted" style={{ marginTop: 0 }}>
          AI gets the product photo plus name, prices, and offer details — then designs the whole poster. Each regenerate should look different.
        </p>
        {isClearance ? (
          <div className="promo-offer-card selected" style={{ maxWidth: 320 }}>
            <strong>{CLEARANCE_OFFER_TYPE.label}</strong>
            <span className="muted">{CLEARANCE_OFFER_TYPE.subtitle}</span>
          </div>
        ) : (
          <>
            <div className="promo-offer-grid">
              {offerTypes.map((o) => (
                <button
                  key={o.id}
                  type="button"
                  className={`promo-offer-card${offerType === o.id ? " selected" : ""}`}
                  onClick={() => setOfferType(o.id)}
                >
                  <strong>{o.label}</strong>
                  <span className="muted">{o.subtitle}</span>
                </button>
              ))}
            </div>
            <label className="promo-label" style={{ marginTop: "1rem", display: "block" }}>
              {offerType === "custom_message" ? "Custom promotional message" : "Custom message (optional)"}
              <textarea
                className="input"
                rows={3}
                value={customMessage}
                onChange={(e) => setCustomMessage(e.target.value)}
                placeholder={
                  offerType === "custom_message"
                    ? "e.g. Family pack weekend special — fill your trolley!"
                    : "Leave blank to use the default headline for this offer type"
                }
              />
              <span className="muted promo-hint">
                {offerType === "custom_message"
                  ? "Required. This text becomes the poster headline."
                  : "Optional. Overrides the default headline (e.g. Buy 1 Get 1 Free) with your own wording."}
              </span>
            </label>
          </>
        )}

        <p className="muted promo-hint" style={{ marginTop: 16 }}>
          Social posters are 4:5 and include the price. App banners use a separate 1:1 poster with the discount only, and no price.
          Upload or select a product photo for best results.
          {posterUsage
            ? ` ${posterUsage.remaining} of ${posterUsage.limit} AI posters left this month.`
            : ""}
        </p>

        <label className="promo-app-poster-option">
          <input
            type="checkbox"
            checked={alsoAppPoster}
            onChange={(e) => setAlsoAppPoster(e.target.checked)}
          />
          <span>
            <strong>Also create the 1:1 app banner poster</strong>
            <span className="promo-app-poster-option-hint">
              Square banner for the customer app. Shows the discount and leaves the price off.
              {alsoAppPoster ? " Uses one extra poster credit." : ""}
            </span>
          </span>
        </label>

        <div className="promo-generate-actions">
          <button
            type="button"
            className="btn promo-generate-btn"
            onClick={() => void generatePoster(false, alsoAppPoster ? "both" : "social")}
            disabled={generating || (posterUsage?.remaining ?? 1) <= 0}
          >
            {generating
              ? "Generating poster…"
              : alsoAppPoster
                ? "Generate 4:5 social poster and 1:1 app poster"
                : "Generate 4:5 social poster"}
          </button>
          <button
            type="button"
            className="btn-secondary promo-generate-app-btn"
            onClick={() => void generatePoster(false, "app")}
            disabled={generating || (posterUsage?.remaining ?? 1) <= 0}
          >
            Generate 1:1 app poster only
          </button>
        </div>

        {status ? (
          <p className={status.includes("Failed") || status.includes("Enter") || status.includes("failed") || status.includes("Could not") ? "error" : "success"}>
            {status}{" "}
            {(status.includes("slot") || status.toLowerCase().includes("banner")) && status.includes("Free") ? (
              <Link href="/banners">Open Banners</Link>
            ) : null}
            {status.toLowerCase().includes("deal live") ? (
              <Link href="/deals">Open Deals</Link>
            ) : null}
          </p>
        ) : null}
      </div>

      <div className="panel promo-preview-card">
        <h3 style={{ marginTop: 0 }}>Poster preview</h3>
        {posterUrl || appPosterUrl ? (
          <>
            {posterUrl ? (
              <img src={posterUrl} alt="Generated 4:5 social poster" className="promo-poster-preview" />
            ) : null}
            {appPosterUrl ? (
              <img src={appPosterUrl} alt="Generated 1:1 app poster" className="promo-poster-preview promo-poster-preview-app" />
            ) : null}
            <div className="promo-preview-actions">
              <button type="button" className="btn-secondary" onClick={onDownload}>
                Download PNG
              </button>
              <button type="button" className="btn" onClick={onWhatsApp}>
                Share on WhatsApp
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => void onPromoteToBanner()}
                disabled={generating || publishingDeal || !selectedProductId || !generatedPosterId}
              >
                Promote 1:1 poster to app banner
              </button>
              {showSuggestedHint && selectedProductId ? (
                <button
                  type="button"
                  className="btn"
                  onClick={() => void publishDealFromPoster()}
                  disabled={generating || publishingDeal || dealPublished}
                >
                  {dealPublished ? "Deal published" : publishingDeal ? "Publishing deal…" : "Publish as deal"}
                </button>
              ) : null}
            </div>

            <div className="promo-retry-section">
              <h4>Want a different design?</h4>
              <p className="muted">Ask AI to create a fresh layout and colour scheme with the same product details.</p>
              <div className="promo-retry-actions">
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={generating || (posterUsage?.remaining ?? 1) <= 0}
                  onClick={() => void generatePoster(true, posterBlob ? (alsoAppPoster ? "both" : "social") : "app")}
                >
                  Regenerate poster
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="promo-preview-empty muted">
            <p>Your poster preview appears here after you generate.</p>
            <p>Select a product, enter prices, then click Generate poster — AI designs everything.</p>
          </div>
        )}
      </div>
    </div>
  );
}
