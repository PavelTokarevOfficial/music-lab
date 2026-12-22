# Feature-Sliced Design documentation (local snapshot)

Official Feature-Sliced Design documentation, copied verbatim from the upstream
repository. This snapshot documents **FSD 2.1**.

| Field | Value |
| --- | --- |
| Source | <https://github.com/feature-sliced/documentation> |
| Snapshot commit | `c944721bcf96857b04ba94856841b6c696d7ec91` |
| Retrieved | 2026-12-22 |
| License | MIT |
| Copyright | © 2018-2026 Feature-Sliced Design core-team |

The full license text is in [`LICENSE`](./LICENSE).

## Contents

| Path | Topic |
| --- | --- |
| [`get-started/overview.mdx`](./get-started/overview.mdx) | Layers, slices, segments, core concepts |
| [`get-started/tutorial.mdx`](./get-started/tutorial.mdx) | Guided tutorial |
| [`get-started/faq.mdx`](./get-started/faq.mdx) | Frequently asked questions |
| [`reference/layers.mdx`](./reference/layers.mdx) | Seven layers, layer definitions, import rule |
| [`reference/slices-segments.mdx`](./reference/slices-segments.mdx) | Slices, segments, cohesion and coupling, public API rule |
| [`reference/public-api.mdx`](./reference/public-api.mdx) | Public API, `@x` cross-imports, index-file caveats |
| [`reference/slice-groups.mdx`](./reference/slice-groups.mdx) | Grouping related slices |
| [`guides/migration/from-v2-0.mdx`](./guides/migration/from-v2-0.mdx) | FSD 2.1 pages-first mental model |
| [`guides/issues/excessive-entities.mdx`](./guides/issues/excessive-entities.mdx) | Avoiding premature and excessive entities |
| [`guides/issues/cross-imports.mdx`](./guides/issues/cross-imports.mdx) | Cross-import strategies, including Vue slots |
| [`guides/issues/desegmented.mdx`](./guides/issues/desegmented.mdx) | When a slice loses its segments |
| [`guides/examples/api-requests.mdx`](./guides/examples/api-requests.mdx) | `shared/api` vs slice `api` segment |
| [`guides/examples/page-layout.mdx`](./guides/examples/page-layout.mdx) | Where layouts belong |
| [`guides/examples/types.mdx`](./guides/examples/types.mdx) | Types and validation |
| [`guides/examples/auth.mdx`](./guides/examples/auth.mdx) | Authentication example |
| [`guides/tech/`](./guides/tech/) | Framework-specific guides (Nuxt, Astro, SvelteKit, …) |
| [`about/`](./about/) | Motivation, mission, alternatives, naming |

## What is excluded

Astro site infrastructure (`astro.config.mjs`, `package.json`, lockfiles,
`scripts/`, `static/`, styles, pages), translations (`ru`, `ja`, `kr`, `tr`,
`uz`, `vi`, `zh`), and images.

## Notes

- Files keep their upstream `.mdx` extension and YAML frontmatter. They contain
  Astro imports (`@astrojs/starlight/components`, `StaticImage`) that do not
  render in plain Markdown viewers; read the prose and code blocks.
- Site-absolute links such as `/docs/reference/layers` are upstream URLs. The
  same content is available locally under this directory, for example
  [`reference/layers.mdx`](./reference/layers.mdx).
- FSD is a methodology, not this project's exact layout. See
  [`../../../AGENTS.md`](../../../AGENTS.md) and
  [`../../../front/AGENTS.md`](../../../front/AGENTS.md) for project rules.
