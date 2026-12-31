# Postgres

Language-agnostic PostgreSQL schema design, IDs, queries, search, and migration rules. ORM-specific patterns live in your stack's ORM doc.

## 1. Schemas, tables & columns

Each domain owns a dedicated Postgres schema (`users`, `catalog`, `orders`, `projects`, `billing`). Inside a schema, tables use clean singular `snake_case` names (no 2-letter table prefixes):

| Postgres schema | Example tables |
| --- | --- |
| `users` | `user`, `session`, `account`, `verification` |
| `catalog` | `category`, `item` |
| `orders` | `order`, `order_item` |
| `projects` | `project`, `task`, `member` |
| `billing` | `invoice`, `payment` |

- **IDs:** internal primary key is a serial integer `id` (never sent on the wire). Entities exposed to clients also carry a unique `public_id` (`varchar(21)`, nanoid) or `slug`.
- **Columns & timestamps:** `snake_case` everywhere; `created_at` / `updated_at` use millisecond precision (`timestamp(3)`) with `NOT NULL DEFAULT now()`.
- **Constraints over pre-checks:** enforce uniqueness with database constraints and translate unique violations instead of running a racy pre-`SELECT`.

## 2. Queries & search

- **Push work into SQL:** push filtering (`WHERE`), deduplication (`DISTINCT ON`), aggregation, ordering (`ORDER BY`), and `LIMIT` into SQL rather than fetching unbounded rows into application memory. Only fall back to in-memory processing when SQL cannot express the rule cleanly or the dataset is strictly bounded by a small domain cap.
- **Accent-insensitive user search:** enable `CREATE EXTENSION IF NOT EXISTS unaccent` and compare with `unaccent` instead of bare `ILIKE`.

## 3. Migrations

- **One migration until the first production deploy:** schema changes go into the single initial migration file rather than accumulating throwaway dev migrations. Dump fixtures worth keeping into the project's seed folder before a reset.
