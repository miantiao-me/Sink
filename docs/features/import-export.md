---
title: Import and Export
description: Move links between Sink instances with JSON pages, including expired records and protected passwords.
---

# Import and Export

Use the authenticated JSON import/export APIs to move links between compatible Sink instances. This is different from [storage migration](/storage/kv-to-d1) and [R2 backups](./backups).

## Export

Export downloads links from the database in pages (each response is one page; keep requesting with the returned cursor until `list_complete` is true). Page size is controlled by `NUXT_PUBLIC_KV_BATCH_LIMIT`.

Each record includes short code, URLs, times, routing, tags, social preview fields, flags, and a **protected** password form — not the plaintext password.

## Import

Each request accepts at most half the export page size. Sink checks the whole request format first, then reports success / skip / fail per item.

- Expired records are allowed
- Active short-code conflicts are skipped (not overwritten)
- Short codes follow the destination site’s case setting
- Protected passwords from a Sink export can be imported without knowing the plaintext
- Masked password placeholders from the dashboard UI are **not** valid passwords

### Minimal JSON format (migrating from other shorteners)

Sink accepts either its full export wrapper (`{ "links": [...] }`, where `version` is optional) or a plain JSON array of link objects. Each item only requires **`url`** and **`slug`** — `id`, `createdAt`, `updatedAt`, and all other fields are optional and filled automatically:

```json
[
  { "url": "https://example.com/docs", "slug": "docs" },
  {
    "url": "https://example.com/launch",
    "slug": "launch",
    "comment": "Product launch campaign",
    "tags": ["marketing", "2026"]
  }
]
```

Common optional fields per item: `comment`, `tags` (string array, up to 10), `title`, `description`, `expiration` (Unix seconds), `createdAt` (Unix seconds), `updatedAt` (Unix seconds), `cloaking`, `redirectWithQuery`, `unsafe`, `apple`, `google`, `geo`.

To migrate from Shlink, Bitly, YOURLS, or any CSV/JSON export, paste your export into an AI assistant with a prompt like:

> Convert this export into a JSON array for Sink import. Output only valid JSON: an array of objects where each object has required `url` (valid http/https URL) and `slug` (lowercase letters, digits, and single hyphens only, matching `^[a-z0-9]+(?:-[a-z0-9]+)*$`). Map optional notes/titles to `comment` or `title`, split tags into a lowercase string array `tags` (max 10), and convert timestamps to Unix seconds in `createdAt` / `expiration`. Omit any empty fields.

::: tip Not a full restore
Import does not rebuild the whole database. It does not recreate delete markers, migration history, or the storage-ready flag.
:::
