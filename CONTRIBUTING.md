# Contributing to Town Lens

Thanks for helping. Town Lens is three parts that read the same data:

| Part | Folder | Run it | Check it |
|---|---|---|---|
| Website (residents, technical, map) | `web/` | `npm ci && npm run dev` | `npm run check` |
| Data pipeline (NISAR, OPERA, JRC, Sentinel-2) | `pipeline/` | `uv sync && uv run python run.py discover` | `uv run pytest -q && uv run ruff check . && uv run mypy` |
| iPhone app (SwiftUI) | `ios/` | see `ios/README.md` | `xcodebuild test` (see `ios/README.md`) |

Or everything at once: `docker compose up` (website on http://localhost:5173).

## Rules we keep

- **Say only what the data says.** Every number on screen carries its date and source. Radar never measures
  depth, the outlook is not a forecast, possible drainage needs checking on the ground.
- **Spanish first.** Every resident-facing string exists in Spanish and English.
- **Plain words for residents, the numbers one tap away** ("Ver detalles") for SINAC and researchers.
- **The design system** is in [`docs/design-system.md`](docs/design-system.md): one palette, Atkinson Hyperlegible,
  no decorative icon tiles.
- **No secrets in git.** Keys go in `web/.env.local` (git-ignored) or the host's environment variables.

## Branches and pull requests

Branch from `main`, open a pull request, and let CI (`.github/workflows/ci.yml`) pass: website lint, types,
tests and build; pipeline lint, types and tests; iPhone build and tests.
