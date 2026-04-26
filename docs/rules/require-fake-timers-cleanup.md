# `require-fake-timers-cleanup` (`@hughescr/test-hygiene/require-fake-timers-cleanup`)

Require `jest.useRealTimers()` cleanup whenever `jest.useFakeTimers()` is called in a hook or test body.

## Rule details

Fake timers replace the global `setTimeout`, `setInterval`, and related APIs with synchronous, controllable stubs. If fake timers are not restored after a test, subsequent tests that rely on real timers will break in non-obvious ways.

This rule enforces the pairing:

| Where `useFakeTimers()` appears | Required cleanup |
|---|---|
| `beforeEach` callback | `useRealTimers()` in a sibling `afterEach` |
| `beforeAll` callback | `useRealTimers()` in a sibling `afterAll` |
| Inside a `it`/`test` body | `useRealTimers()` at the end of the test body, OR `useRealTimers()` in an enclosing `afterEach` |

**Skipped cases:** `useFakeTimers()` at the top level of a `describe` block or at file scope is not flagged. A global `afterEach` safety net in the test setup (e.g., `tests/setup.ts`) is assumed to call `jest.useRealTimers()` there.

## Examples

### Incorrect

```ts
// ❌ beforeEach without matching afterEach cleanup
describe('test', () => {
    beforeEach(() => {
        jest.useFakeTimers();
    });
    it('does something', () => {});
});
```

```ts
// ❌ test body with no cleanup
it('uses fake timers', () => {
    jest.useFakeTimers();
    jest.advanceTimersByTime(1000);
});
```

```ts
// ❌ beforeAll without matching afterAll cleanup
describe('test', () => {
    beforeAll(() => {
        jest.useFakeTimers();
    });
    it('does something', () => {});
});
```

### Correct

```ts
// ✅ beforeEach with matching afterEach
describe('test', () => {
    beforeEach(() => {
        jest.useFakeTimers();
    });
    afterEach(() => {
        jest.useRealTimers();
    });
    it('does something', () => {});
});
```

```ts
// ✅ test body cleanup inline
it('uses fake timers inline', () => {
    jest.useFakeTimers();
    jest.advanceTimersByTime(1000);
    jest.useRealTimers();
});
```

```ts
// ✅ enclosing afterEach covers test body usage
describe('test', () => {
    afterEach(() => {
        jest.useRealTimers();
    });
    it('uses fake timers', () => {
        jest.useFakeTimers();
        jest.advanceTimersByTime(100);
    });
});
```

## Options

This rule has no configurable options.

## When not to use it

If your test setup already provides a reliable global `afterEach` that calls `jest.useRealTimers()` unconditionally, you may find this rule overly strict for `beforeEach`-level usage. However, the global safety net does not cover test bodies that use fake timers inline without a local cleanup.

## Further reading

- [Jest fake timers documentation](https://jestjs.io/docs/timer-mocks)
- [Bun test `jest.useFakeTimers()`](https://bun.sh/docs/test/mocks#fake-timers)
- [`require-mock-cleanup`](./require-mock-cleanup.md) — related rule for spy cleanup
