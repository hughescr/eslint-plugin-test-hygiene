# CLAUDE.md — @hughescr/eslint-plugin-test-hygiene

## Project Overview

`@hughescr/eslint-plugin-test-hygiene` is an ESLint plugin providing four test-hygiene rules. It is published to npm under the `@hughescr` scope with public access. Licensed under BSD-3-Clause.

The source is in `src/**/*.ts`. It is compiled to `dist/` on `prepublishOnly` via `tsc`. **The dist directory is not committed to git** — it is built on demand.

---

## Key Commands

```bash
bun test          # Run rule tests (RuleTester + direct unit tests)
bun run typecheck # TypeScript type checking (tsc --noEmit)
bun run lint      # ESLint check (clean before PR)
bun run build     # Build dist/ from src/
bun run mutate    # Mutation testing (requires 100% score)
```

---

## Quality Gates

Before any PR or commit:
- [ ] All tests pass (`bun test`)
- [ ] Zero TypeScript errors (`bun run typecheck`)
- [ ] Zero lint warnings (`bun run lint`)
- [ ] Mutation score = 100% for changed files (`bun run mutate`)

### Stryker Mutation Testing
Run mutation testing to verify test quality:
```bash
bun run mutate
```
Target: 100% mutation score (break threshold in `stryker.conf.mjs`).

**Sandbox Note**: `reports/stryker-incremental.json` is protected by `denyWrite` in project sandbox settings. Run mutation testing with `dangerouslyDisableSandbox: true` so Stryker can update its incremental cache.

---

## Architecture

### Rule sources

Each rule lives in `src/rules/<name>.ts` and uses `ESLintUtils.RuleCreator` from `@typescript-eslint/utils` for typed `messageId` support and proper rule metadata.

### Plugin entry

`src/index.ts` exports the plugin object with the self-referential `recommended` config using the `@hughescr/test-hygiene` namespace. It imports `package.json` for `meta.name` and `meta.version`.

### Tests

Tests are in `tests/rules/<name>.test.ts`. They use `RuleTester` from the `eslint` package. Import the rule directly: `import rule from '../../src/rules/<name>.js'` (`.js` extension required for ESM resolution).

### Build

`tsconfig.build.json` compiles only `src/**/*.ts` to `dist/` with declarations. `tsconfig.json` covers everything for dev/test typecheck.

---

## Build Flow

Source: `src/**/*.ts` (TypeScript, compiled)
Distribution: `dist/**/*.js` + `dist/**/*.d.ts` (built on `prepublishOnly`)

Do NOT commit the `dist/` directory. It is built during publish.

---

## Version Bumping

**Craig — not Claude — handles version bumps and publishing.**

The current version is `0.9.0`. To bump:
```bash
bun pm version --no-git-tag-version patch   # or minor, major
```

The `postversion` script automates the git-flow release cycle: creates a release branch, finishes it, and merges to both `main` and `develop`.

Claude must NOT edit the `version` field in `package.json`.

---

## Git Workflow

- **Git-flow model**: `develop` is the active working branch; `main` holds releases
- **PRs should target `develop`**, not `main`
- **Commit message style**: `"feat: add X"`, `"fix: correct Y"`, etc.

---

## Important Notes

- The `eslint` package is a `peerDependency` (not a direct dep). Consumers install it.
- `@typescript-eslint/parser` and `@typescript-eslint/utils` are `devDependencies` — used in tests and rule authoring respectively.
- Tests import rules from `src/` directly (not `dist/`) to avoid a build step during testing.
- All lint rules applying to this repo's own source come from `@hughescr/eslint-config-default` via the one-line `eslint.config.mjs`.
