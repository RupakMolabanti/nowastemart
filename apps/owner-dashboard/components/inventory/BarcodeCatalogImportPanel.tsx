"use client";

import { useRef, useState } from "react";
import { apiFetch } from "../../lib/api";

type ImportResult = {
  parsedRows?: number;
  ParsedRows?: number;
  created?: number;
  Created?: number;
  updated?: number;
  Updated?: number;
  skipped?: number;
  Skipped?: number;
  errors?: string[];
  Errors?: string[];
  title?: string;
  message?: string;
};

type Props = {
  storeId: string;
  onImported?: (message: string) => void;
};

export function BarcodeCatalogImportPanel({ storeId, onImported }: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  async function uploadCatalog() {
    if (!storeId || !file) return;
    setUploading(true);
    setStatus(null);

    try {
      const form = new FormData();
      form.append("file", file);
      const res = await apiFetch(`/api/products/stores/${storeId}/barcode-catalog-import`, {
        method: "POST",
        body: form,
      });

      const body = (await res.json().catch(() => ({}))) as ImportResult;
      if (!res.ok) {
        setStatus(`Import failed (${res.status}): ${body.title ?? body.message ?? "See API logs."}`);
        return;
      }

      const parsed = body.parsedRows ?? body.ParsedRows ?? 0;
      const created = body.created ?? body.Created ?? 0;
      const updated = body.updated ?? body.Updated ?? 0;
      const skipped = body.skipped ?? body.Skipped ?? 0;
      const message =
        `Imported catalog: ${parsed} rows parsed — ${created} created, ${updated} updated, ${skipped} skipped.` +
        " Stock quantities are unchanged.";
      setStatus(message);
      onImported?.(message);
      setFile(null);
      if (inputRef.current) inputRef.current.value = "";
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="card wide">
      <h3 style={{ marginTop: 0 }}>Import barcode catalog</h3>
      <p className="muted" style={{ marginTop: 0 }}>
        Upload an Idealpos <strong>Stock Items Listing</strong> (.xls) or a CSV with only{" "}
        <code>Barcode</code>, <code>Name</code>, and <code>Price</code>. Existing products are matched by barcode
        (name/stock code updated; price left as-is); new barcodes are added with the file price and zero stock.
      </p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center" }}>
        <input
          ref={inputRef}
          className="input"
          type="file"
          accept=".csv,.xls,.xlsx,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        />
        <button className="btn" onClick={uploadCatalog} disabled={!storeId || !file || uploading}>
          {uploading ? "Importing..." : "Import file"}
        </button>
      </div>
      {status ? (
        <p className={status.includes("failed") ? "error" : "success"} style={{ marginTop: 12, marginBottom: 0 }}>
          {status}
        </p>
      ) : null}
    </div>
  );
}
