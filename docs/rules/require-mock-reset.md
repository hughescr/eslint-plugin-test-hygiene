# `require-mock-reset` (`@hughescr/test-hygiene/require-mock-reset`)

Require configured reset helpers for mocks imported from setup modules to be called in `afterEach` or `afterAll`.

## Rule details

When a test file imports a mock from a shared setup module (e.g., `mockFsPromises` from `tests/setup.ts`), it must also call the corresponding reset function in an `afterEach` or `afterAll`. Without cleanup, mock state — call counts, recorded arguments, in-memory virtual filesystem entries — accumulates across tests. With randomized test ordering, this causes non-deterministic failures.

The rule is driven by a configurable mapping from mock identifier names to their reset function names, and by a configurable list of setup module path suffixes.

## Examples

### Incorrect

```ts
// ❌ mockFsPromises imported but no reset in afterEach
import { mockFsPromises } from '../setup';

describe('test', () => {
    it('uses mockFsPromises', () => {
        // ...
    });
});
```

```ts
// ❌ afterEach exists but calls the wrong reset
import { mockFsPromises } from '../setup';

describe('test', () => {
    afterEach(() => {
        resetMockSstResource();  // resets something else
    });
    it('uses mockFsPromises', () => {
        // ...
    });
});
```

### Correct

```ts
// ✅ mockFsPromises imported with matching reset in afterEach
import { mockFsPromises, resetMockFs } from '../setup';

describe('test', () => {
    afterEach(() => {
        resetMockFs();
    });
    it('uses mockFsPromises', () => {
        // ...
    });
});
```

```ts
// ✅ afterAll is also acceptable for one-time teardown
import { mockFsPromises, resetMockFs } from '../setup';

describe('test', () => {
    afterAll(() => {
        resetMockFs();
    });
    it('uses mockFsPromises', () => {
        // ...
    });
});
```

## Options

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `mocks` | `Record<string, string[]>` | _(required)_ | Maps each tracked mock identifier name to one or more acceptable reset function names. At least one of the listed reset functions must be called. |
| `setupModules` | `string[]` | `['setup']` | List of module name suffixes to match as setup modules. A module path matches if it equals `./name`, `../name`, or ends with `/name`. |

### Example configuration

```js
// eslint.config.mjs
import testHygiene from '@hughescr/eslint-plugin-test-hygiene';

export default [
    {
        files:   ['tests/**/*.ts'],
        plugins: { '@hughescr/test-hygiene': testHygiene },
        rules:   {
            '@hughescr/test-hygiene/require-mock-reset': ['error', {
                mocks: {
                    mockFsPromises:  ['resetMockFs', 'resetMockFsPrefix'],
                    mockSstResource: ['resetMockSstResource'],
                    mockDatabase:    ['resetMockDatabase'],
                },
                setupModules: ['setup', 'test-helpers'],
            }],
        },
    },
];
```

## When not to use it

If your test project does not use a shared setup module with named mock exports that require explicit reset, this rule will never fire. You can also leave `mocks` as an empty object (`{}`) to effectively disable the rule without removing it from your config.

## Further reading

- [Jest `mockReset` documentation](https://jestjs.io/docs/mock-function-api#mockfnmockreset)
- [`require-mock-cleanup`](./require-mock-cleanup.md) — related rule for `spyOn` cleanup
- [`no-mock-module-in-test-body`](./no-mock-module-in-test-body.md) — related rule for module mock placement
