"""Create -card.webp / -detail.webp beside existing Azure blob product images."""
from __future__ import annotations

import io
import os
import sys
from urllib.parse import urlparse

import psycopg
from azure.storage.blob import BlobServiceClient, ContentSettings
from PIL import Image

CARD_MAX = 300
DETAIL_MAX = 600
CONTAINER_DEFAULT = "product-images"


def parse_cs(raw: str) -> dict[str, str]:
    parts: dict[str, str] = {}
    for chunk in raw.split(";"):
        chunk = chunk.strip()
        if not chunk or "=" not in chunk:
            continue
        k, v = chunk.split("=", 1)
        parts[k.strip().lower()] = v.strip()
    return parts


def pg_conninfo(raw: str) -> str:
    p = parse_cs(raw)
    host = p.get("host") or p.get("server")
    db = p.get("database") or p.get("initial catalog")
    user = p.get("username") or p.get("user id") or p.get("userid")
    password = p.get("password")
    port = p.get("port") or "5432"
    return f"host={host} port={port} dbname={db} user={user} password={password} sslmode=require connect_timeout=60"


def is_azure_blob(url: str) -> bool:
    return ".blob.core.windows.net/" in url.lower()


def is_variant(url: str) -> bool:
    path = urlparse(url).path.lower()
    return path.endswith("-card.webp") or path.endswith("-detail.webp") or "-card." in path or "-detail." in path


def blob_name_from_url(url: str, container: str) -> str | None:
    path = urlparse(url).path.lstrip("/")
    prefix = container.strip("/") + "/"
    if path.lower().startswith(prefix.lower()):
        return path[len(prefix) :]
    slash = path.find("/")
    if slash > 0:
        return path[slash + 1 :]
    return None


def variant_name(blob_name: str, kind: str) -> str:
    stem, _, _ext = blob_name.rpartition(".")
    if not stem:
        stem = blob_name
    return f"{stem}-{kind}.webp"


def encode_variant(source: bytes, max_edge: int) -> bytes:
    with Image.open(io.BytesIO(source)) as im:
        im = im.convert("RGB")
        w, h = im.size
        longest = max(w, h)
        if longest > max_edge:
            scale = max_edge / float(longest)
            im = im.resize((max(1, round(w * scale)), max(1, round(h * scale))), Image.Resampling.LANCZOS)
        out = io.BytesIO()
        im.save(out, format="WEBP", quality=80, method=4)
        return out.getvalue()


def main() -> int:
    dry_run = (os.environ.get("DRY_RUN") or "1").strip() not in ("0", "false", "False")
    limit = int(os.environ.get("LIMIT") or "500")
    pg_raw = os.environ.get("ConnectionStrings__DefaultConnection") or ""
    az_raw = os.environ.get("AzureStorage__ConnectionString") or os.environ.get("AzureStorage:ConnectionString") or ""
    container = (os.environ.get("AzureStorage__ProductImagesContainer") or CONTAINER_DEFAULT).strip()

    if not pg_raw or not az_raw:
        print("Missing DB or AzureStorage connection string", file=sys.stderr)
        return 1

    blob_service = BlobServiceClient.from_connection_string(az_raw)
    cc = blob_service.get_container_client(container)

    with psycopg.connect(pg_conninfo(pg_raw)) as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT DISTINCT p."ImageUrl"
                FROM "Products" p
                WHERE p."ImageUrl" IS NOT NULL
                  AND p."ImageUrl" <> ''
                  AND p."ImageUrl" ILIKE '%%.blob.core.windows.net/%%'
                ORDER BY p."ImageUrl"
                LIMIT %s
                """,
                (limit,),
            )
            urls = [r[0] for r in cur.fetchall() if r[0]]

    print(f"Found {len(urls)} azure blob product image URL(s). dry_run={dry_run}")
    created = 0
    skipped = 0
    failed = 0

    for url in urls:
        if is_variant(url) or not is_azure_blob(url):
            skipped += 1
            continue
        name = blob_name_from_url(url, container)
        if not name:
            skipped += 1
            continue

        card = variant_name(name, "card")
        detail = variant_name(name, "detail")
        card_blob = cc.get_blob_client(card)
        detail_blob = cc.get_blob_client(detail)
        need_card = not card_blob.exists()
        need_detail = not detail_blob.exists()
        if not need_card and not need_detail:
            skipped += 1
            continue

        print(f"{'WOULD CREATE' if dry_run else 'CREATE'} variants for {name}")
        if dry_run:
            created += 1
            continue

        try:
            source = cc.get_blob_client(name).download_blob().readall()
            settings = ContentSettings(content_type="image/webp", cache_control="public, max-age=31536000, immutable")
            if need_card:
                card_blob.upload_blob(encode_variant(source, CARD_MAX), overwrite=True, content_settings=settings)
            if need_detail:
                detail_blob.upload_blob(encode_variant(source, DETAIL_MAX), overwrite=True, content_settings=settings)
            created += 1
        except Exception as ex:
            failed += 1
            print(f"ERR {name}: {ex}", file=sys.stderr)

    print(f"Done. created={created} skipped={skipped} failed={failed}")
    return 0 if failed == 0 else 2


if __name__ == "__main__":
    raise SystemExit(main())
