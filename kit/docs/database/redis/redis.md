# Redis

Language-agnostic Redis conventions for rate limiting and caching. Stack-specific clients, helpers, and ORM cache wiring live in your stack's Redis doc.

## Core rules

- **Fail open (graceful degradation):** if Redis is unconfigured or errors, reads fall through to the primary database, rate checks allow the request, and mutations never fail. Redis may speed up reads or throttle abuse, never break correctness or availability.
- **Never cache user-private data under a shared key:** only cache responses identical for all callers, or scope the key/tag explicitly by user identifier / slug and split user-specific fields out.
- **Deploy-versioned keys and tags:** prefix keys/tags with the deploy SHA (falling back to `"dev"` locally) so payload shape changes never read stale entries from a previous build.
- **Pattern deletion via `SCAN`:** iterate keys with cursor-based `SCAN` (e.g. `COUNT 200`), never blocking `KEYS` (and `HSCAN`, never `HKEYS`, on large hashes).
