# Local reference documentation

This directory contains **verbatim snapshots of official upstream documentation**
used as reference material for agents and developers. It is not project
documentation and it is not edited by hand.

- Project behavior lives in [../features/README.md](../features/README.md).
- Architecture and workflow rules live in [../../AGENTS.md](../../AGENTS.md) and
  [../../front/AGENTS.md](../../front/AGENTS.md).

## Sources

| Reference | Local path | Upstream | Snapshot commit | Retrieved | License |
| --- | --- | --- | --- | --- | --- |
| Vue 3 documentation | [`vue/`](./vue/README.md) | <https://github.com/vuejs/docs> | `f66b5825d64a722ea6abc6eaae9974aa09c0c109` | 2026-12-22 | CC BY 4.0 (text), images excluded |
| Feature-Sliced Design documentation | [`fsd/`](./fsd/README.md) | <https://github.com/feature-sliced/documentation> | `c944721bcf96857b04ba94856841b6c696d7ec91` | 2026-12-22 | MIT |

Full license texts are stored next to each snapshot as `LICENSE`.

## What is included

- Vue: English Markdown sources from `src/` (guide, API reference, style guide,
  tutorial, examples, glossary, error reference, about pages).
- FSD: English `.mdx` sources from `src/content/docs/docs/` (FSD 2.1).

## What is intentionally excluded

- Site infrastructure: `package.json`, lockfiles, Astro/Vite/Vitepress config,
  `netlify.toml`, `vercel.json`, CI files, scripts, static assets.
- Translations (`vue/src/translations`, `fsd/src/content/docs/{ru,ja,...}`).
- Images and other binary assets. Image links inside the copied pages therefore
  do not resolve locally; read them on the upstream site when needed.
- Vue marketing pages: `partners/`, `sponsor/`.

## Rules for agents

1. Treat this tree as **read-only**. Do not edit, reformat, or "fix" upstream
   text, links, or frontmatter.
2. Cite the local file path when a decision is based on these docs.
3. These are upstream snapshots, not project rules. When they conflict with
   `docs/features/` or the `AGENTS.md` files, the project documents win.
4. `.mdx` pages contain Astro imports/components and YAML frontmatter. Read the
   prose and code blocks; ignore the Astro component markup.

## Updating a snapshot

Re-run the sync from the repository root and keep the recorded commit in this
file and in each snapshot README up to date:

```bash
tmp="$(mktemp -d)"
git clone --depth 1 https://github.com/vuejs/docs.git "$tmp/vue"
git clone --depth 1 https://github.com/feature-sliced/documentation.git "$tmp/fsd"

# Vue: Markdown only, English sources
for d in about api ecosystem error-reference examples glossary guide style-guide tutorial; do
  rsync -a --include='*/' --include='*.md' --exclude='*' "$tmp/vue/src/$d" docs/references/vue/
done
cp "$tmp/vue/src/index.md" docs/references/vue/index.md
cp "$tmp/vue/LICENSE" docs/references/vue/LICENSE

# FSD: English .mdx sources
rsync -a "$tmp/fsd/src/content/docs/docs/" docs/references/fsd/
cp "$tmp/fsd/LICENSE" docs/references/fsd/LICENSE

git -C "$tmp/vue" log -1 --format='%H'
git -C "$tmp/fsd" log -1 --format='%H'
```

Then update the commit hashes above and in the two snapshot READMEs, and review
the diff for removed or renamed pages before committing.
