# `no-mock-module-in-test-body` (`@hughescr/test-hygiene/no-mock-module-in-test-body`)

Disallow `mock.module()` calls outside designated setup files.

## Rule details

`mock.module()` is global and order-dependent — Bun registers it at module evaluation time, not inside individual test bodies. Scattering these calls across test files creates ordering hazards that randomized test execution (Bun's `randomize = true`) will surface as flaky failures.

All shared module mocks must live in a designated setup file (default: `tests/setup.ts`). For per-test behaviour overrides, use `spyOn()` or `mock().mockImplementation()` instead.

## Examples

### Incorrect

```ts
// tests/unit/some.test.ts
mock.module('some-module', () => ({ key: 'value' }));

describe('test', () => {
    it('does something', () => {});
});
```

```ts
// tests/unit/some.test.ts
describe('test', () => {
    beforeEach(() => {
        mock.module('sst', () => ({ Resource: {} }));  // ❌
    });
    it('does something', () => {});
});
```

### Correct

```ts
// tests/setup.ts — the designated setup file
mock.module('some-module', () => ({ key: 'value' }));  // ✅ allowed here
```

```ts
// tests/unit/some.test.ts
describe('test', () => {
    it('overrides a method', () => {
        jest.spyOn(someObj, 'method').mockImplementation(() => 'fake');  // ✅
    });
    afterEach(() => {
        jest.restoreAllMocks();
    });
});
```

## Options

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `setupFiles` | `string[]` | `['tests/setup.ts']` | List of file path suffixes that are exempt from this rule. Any file whose path ends with one of these strings is allowed to call `mock.module()`. |

### Example with custom `setupFiles`

```js
// eslint.config.mjs
import testHygiene from '@hughescr/eslint-plugin-test-hygiene';

export default [
    {
        files:   ['tests/**/*.ts'],
        plugins: { '@hughescr/test-hygiene': testHygiene },
        rules:   {
            '@hughescr/test-hygiene/no-mock-module-in-test-body': ['error', {
                setupFiles: ['tests/setup.ts', 'tests/module-mocks.ts'],
            }],
        },
    },
];
```

## When not to use it

If your test framework does not use Bun's module mocking API (`mock.module()`), this rule will never fire and can be safely disabled. For Jest-based projects, consider using `jest.mock()` which has different scoping behaviour.

## Further reading

- [Bun test documentation — Mocking](https://bun.sh/docs/test/mocks)
- [ESLint `no-restricted-globals`](https://eslint.org/docs/latest/rules/no-restricted-globals) — related rule for banning global calls
