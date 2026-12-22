---
name: FSD Architecture
description: Use when choosing where frontend code belongs, adding/moving slices or segments, importing across slices, or reviewing Feature-Sliced Design compliance. Applies FSD 2.1 rules (layers, slices, segments, public APIs, cross-imports) using the local official FSD documentation.
---

# FSD Architecture (2.1)

## When to use

Adding new modules, deciding layer/slice/segment placement, extracting shared
logic, or reviewing imports and public APIs in `front/`.

## Non-negotiable rules

- Follow **FSD 2.1** with the pages-first mental model: start in the page,
  extract to lower layers only when reuse actually appears.
- Do not preemptively create entities/features/widgets. Do not create an entity
  for every domain noun or a slice for one-off code.
- Respect the layer import rule: a module may import only from layers strictly
  below. Slices on the same layer must not import each other.
- Every slice (and every segment on `app`/`shared`) exposes a public API
  (`index.ts`) with explicit named exports. Never `export *`.
- Within one slice use relative imports; across slices use public API/alias
  imports. Never deep-import into another slice's internals.
- `@x` cross-imports are an Entities-only, last-resort mechanism, not a general
  sharing tool.
- Keep UI, API, model, and business logic separated by segment responsibility.
- Pages are **not** a dumping ground: page-specific UI may stay in the page, but
  reusable business logic, API clients, and cross-page UI belong in the proper
  lower layer/slice.
- Do not add speculative abstractions. Extract only when there is real reuse or
  a clear responsibility boundary.
- Before implementing, inspect the existing `front/src` structure and read the
  affected `docs/features/*.md`.

## Current project layout

`front/src` has `app/`, `pages/`, `entities/`, `features/`, `widgets/`, and
`shared/`. Routes are in `app/routes/index.ts`; UI primitives are in
`shared/ui/<component>/` with per-component `index.ts` barrels; shared HTTP
client, endpoints, and DTOs are in `shared/api/`; business-agnostic helpers are
in `shared/lib/`. Page slices split into `ui`, `model`, and `api` segments:
`ui` only composes and positions components, while `model`/`api` own page logic
and requests. Reusable dumb presentational components live in `entities/<name>/ui`
(for example tracks and artists) or `shared/ui`; cross-page interactions such as
music search live in `features/`.

## Workflow

1. Read [`front/AGENTS.md`](../../../front/AGENTS.md) and the affected feature doc.
2. Check which layers/slices already exist before proposing a new one.
3. Decide placement with the FSD 2.1 pages-first rule, then verify import
   direction and public API usage.
4. Update feature documentation if files/architecture/behavior change.
5. Verify with `npm run build` from `front/`.

## Local FSD documentation

Base path: `docs/references/fsd/`. Upstream snapshot details and license:
[`docs/references/fsd/README.md`](../../../docs/references/fsd/README.md).
These files are `.mdx` with Astro frontmatter/components; read prose and code
blocks, ignore the component markup and site-absolute links.

| Topic | Local document |
| --- | --- |
| Core concepts: layers, slices, segments | [`get-started/overview.mdx`](../../../docs/references/fsd/get-started/overview.mdx) |
| Guided tutorial | [`get-started/tutorial.mdx`](../../../docs/references/fsd/get-started/tutorial.mdx) |
| FAQ | [`get-started/faq.mdx`](../../../docs/references/fsd/get-started/faq.mdx) |
| Layers, import rule, layer definitions, widgets caution, pages | [`reference/layers.mdx`](../../../docs/references/fsd/reference/layers.mdx) |
| Slices, segments, zero coupling, public API rule | [`reference/slices-segments.mdx`](../../../docs/references/fsd/reference/slices-segments.mdx) |
| Public API, `@x` cross-imports, barrel caveats | [`reference/public-api.mdx`](../../../docs/references/fsd/reference/public-api.mdx) |
| Slice groups | [`reference/slice-groups.mdx`](../../../docs/references/fsd/reference/slice-groups.mdx) |
| FSD 2.1 pages-first model (migration from 2.0) | [`guides/migration/from-v2-0.mdx`](../../../docs/references/fsd/guides/migration/from-v2-0.mdx) |
| Avoiding excessive/premature entities | [`guides/issues/excessive-entities.mdx`](../../../docs/references/fsd/guides/issues/excessive-entities.mdx) |
| Cross-imports and strategies (incl. Vue slots) | [`guides/issues/cross-imports.mdx`](../../../docs/references/fsd/guides/issues/cross-imports.mdx) |
| Desegmented slices | [`guides/issues/desegmented.mdx`](../../../docs/references/fsd/guides/issues/desegmented.mdx) |
| Page layouts and where to place them | [`guides/examples/page-layout.mdx`](../../../docs/references/fsd/guides/examples/page-layout.mdx) |
| API requests placement (`shared/api` vs slice `api`) | [`guides/examples/api-requests.mdx`](../../../docs/references/fsd/guides/examples/api-requests.mdx) |
| Types and validation | [`guides/examples/types.mdx`](../../../docs/references/fsd/guides/examples/types.mdx) |
| Authentication example | [`guides/examples/auth.mdx`](../../../docs/references/fsd/guides/examples/auth.mdx) |
| Migration from a custom architecture | [`guides/migration/from-custom.mdx`](../../../docs/references/fsd/guides/migration/from-custom.mdx) |
| Motivation, mission, alternatives, naming | [`about/`](../../../docs/references/fsd/about/) |

## Review checklist

- [ ] New code is on the lowest layer that makes sense; pages stay compositional.
- [ ] No same-layer cross-slice imports (unless `entities/*/@x/*` is justified).
- [ ] Imports cross slice boundaries only through `index.ts` public APIs.
- [ ] Segments match responsibility (`ui`, `api`, `model`, `lib`, `config`).
- [ ] No new entity/slice/abstraction without demonstrated reuse.
