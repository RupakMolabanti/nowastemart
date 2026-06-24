"use client";

import { useRef, useState } from "react";
import { apiFetch, formatApiError } from "../../lib/api";

type MappingResult = {
  updated?: number;
  Updated?: number;
  notFound?: number;
  NotFound?: number;
  skipped?: number;
  Skipped?: number;
  errors?: string[];
  Errors?: string[];
};

type Props = {
  storeId: string;
  onMapped?: (message: string) => void;
};

function parseMappingText(text: string) {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !/^stock\s*code/i.test(line))
    .map((line) => {
      const tab = line.split("\t");
      if (tab.length >= 2) {
        return { stockCode: tab[0].trim(), productName: tab.slice(1).join("\t").trim() };
      }
      const comma = line.split(",");
      if (comma.length >= 2) {
        return { stockCode: comma[0].trim(), productName: comma.slice(1).join(",").trim() };
      }
      const pipe = line.split("|");
      if (pipe.length >= 2) {
        return { stockCode: pipe[0].trim(), productName: pipe.slice(1).join("|").trim() };
      }
      const parts = line.split(/\s{2,}/);
      if (parts.length >= 2) {
        return { stockCode: parts[0].trim(), productName: parts.slice(1).join(" ").trim() };
      }
      return null;
    })
    .filter((row): row is { stockCode: string; productName: string } => !!row && row.stockCode.length > 0 && row.productName.length > 0);
}

export function StockCodeMappingPanel({ storeId, onMapped }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  async function uploadCsv(file: File) {
    if (!storeId) return;
    const lower = file.name.toLowerCase();
    if (lower.endsWith(".xls") || lower.endsWith(".xlsx")) {
      setUploading(true);
      setStatus(null);
      try {
        const form = new FormData();
        form.append("file", file);
        const res = await apiFetch(`/api/products/stores/${storeId}/stock-code-mapping/import`, {
          method: "POST",
          body: form,
        });
        const body = (await res.json().catch(() => ({}))) as MappingResult & Record<string, unknown>;
        if (!res.ok) {
          setStatus(formatApiError(body, "Stock code import failed."));
          return;
        }
        const updated = body.updated ?? body.Updated ?? 0;
        const notFound = body.notFound ?? body.NotFound ?? 0;
        const skipped = body.skipped ?? body.Skipped ?? 0;
        const errors = body.errors ?? body.Errors ?? [];
        const message =
          `Imported from ${file.name}: mapped ${updated} product(s).` +
          (notFound > 0 ? ` ${notFound} not matched.` : "") +
          (skipped > 0 ? ` ${skipped} skipped.` : "") +
          (Array.isArray(errors) && errors.length > 0 ? ` ${errors.slice(0, 3).join(" ")}` : "");
        setStatus(message);
        onMapped?.(message);
      } finally {
        setUploading(false);
      }
      return;
    }

    const raw = await file.text();
    setText(raw);
  }

  async function applyMapping() {
    if (!storeId) return;
    const lines = parseMappingText(text);
    if (lines.length === 0) {
      setStatus("Add at least one row with stock code and product name.");
      return;
    }

    setUploading(true);
    setStatus(null);
    try {
      const res = await apiFetch(`/api/products/stores/${storeId}/stock-code-mapping`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(lines),
      });
      const body = (await res.json().catch(() => ({}))) as MappingResult & Record<string, unknown>;
      if (!res.ok) {
        setStatus(formatApiError(body, "Stock code mapping failed."));
        return;
      }

      const updated = body.updated ?? body.Updated ?? 0;
      const notFound = body.notFound ?? body.NotFound ?? 0;
      const skipped = body.skipped ?? body.Skipped ?? 0;
      const errors = body.errors ?? body.Errors ?? [];
      const message =
        `Mapped ${updated} product(s).` +
        (notFound > 0 ? ` ${notFound} name(s) not found.` : "") +
        (skipped > 0 ? ` ${skipped} skipped.` : "") +
        (Array.isArray(errors) && errors.length > 0 ? ` ${errors.slice(0, 3).join(" ")}` : "");
      setStatus(message);
      onMapped?.(message);
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="card wide">
      <h3 style={{ marginTop: 0 }}>Map POS stock codes</h3>
      <p className="muted" style={{ marginTop: 0 }}>
        Paste or upload an Idealpos <strong>Stock Items Listing</strong> (.xls), CSV, or text with{" "}
        <strong>Stock code</strong> and <strong>Product name</strong> pairs. Names are matched to your catalog
      </p>
      <textarea
        className="input"
        rows={8}
        placeholder={"Stock code, Product name\n112, Full Cream Milk 2L\n205, White Bread Loaf"}
        value={text}
        onChange={(e) => setText(e.target.value)}
        style={{ maxWidth: 720, fontFamily: "inherit" }}
      />
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center", marginTop: 12 }}>
        <input
          ref={inputRef}
          className="input"
          type="file"
          accept=".csv,.txt,.xls,.xlsx,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void uploadCsv(file);
          }}
          style={{ maxWidth: 320 }}
        />
        <button className="btn" type="button" disabled={!storeId || uploading || !text.trim()} onClick={() => void applyMapping()}>
          {uploading ? "Mapping…" : "Apply mapping"}
        </button>
      </div>
      {status ? (
        <p className={status.includes("failed") || status.includes("not found") ? "error" : "success"} style={{ marginTop: 12, marginBottom: 0 }}>
          {status}
        </p>
      ) : null}
    </div>
  );
}
