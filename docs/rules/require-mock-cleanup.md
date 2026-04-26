# `require-mock-cleanup` (`@hughescr/test-hygiene/require-mock-cleanup`)

Require `jest.restoreAllMocks()` or `mockRestore()` cleanup whenever `jest.spyOn()` is used.

## Rule details

`jest.spyOn()` replaces a method on an object with a spy. Without explicit restoration, the spy continues to intercept calls after the test that created it completes — leaking call history and intercepted implementations into subsequent tests. With randomized test ordering, this causes non-deterministic failures that are difficult to diagnose.

The rule checks the entire file for at least one `afterEach` that restores spies. Accepted patterns:

1. `jest.restoreAllMocks()` in any `afterEach`
2. `for (const spy of spies) { spy.mockRestore() }` in any `afterEach`
3. `spies.forEach(spy => spy.mockRestore())` in any `afterEach`

## Examples

### Incorrect

```ts
// ❌ spyOn without any cleanup
describe('test', () => {
    it('uses spyOn without cleanup', () => {
        jest.spyOn(obj, 'method');
    });
});
```

```ts
// ❌ afterEach exists but doesn't restore
describe('test', () => {
    afterEach(() => {
        jest.clearAllMocks();  // clears call counts, but doesn't restore original implementation
    });
    it('uses spyOn', () => {
        jest.spyOn(obj, 'method');
    });
});
```

### Correct

```ts
// ✅ restoreAllMocks in afterEach
describe('test', () => {
    afterEach(() => {
        jest.restoreAllMocks();
    });
    it('uses spyOn', () => {
        jest.spyOn(obj, 'method');
    });
});
```

```ts
// ✅ tracked spies array with for...of cleanup
describe('test', () => {
    const spies: jest.SpyInstance[] = [];
    afterEach(() => {
        for(const spy of spies) {
            spy.mockRestore();
        }
        spies.length = 0;
    });
    it('uses spyOn', () => {
        spies.push(jest.spyOn(obj, 'method'));
    });
});
```

```ts
// ✅ forEach cleanup
describe('test', () => {
    const spies: jest.SpyInstance[] = [];
    afterEach(() => {
        spies.forEach(spy => spy.mockRestore());
        spies.length = 0;
    });
    it('uses spyOn', () => {
        spies.push(jest.spyOn(obj, 'method'));
    });
});
```

## Options

This rule has no configurable options.

## When not to use it

If you intentionally share spies across tests (e.g., a `beforeAll` spy that survives the entire suite) and explicitly manage restoration in an `afterAll`, you may need to suppress this rule for specific files.

## Further reading

- [Jest `spyOn` documentation](https://jestjs.io/docs/jest-object#jestspyonobject-methodname)
- [Jest `restoreAllMocks`](https://jestjs.io/docs/jest-object#jestrestoreallmocks)
- [`require-fake-timers-cleanup`](./require-fake-timers-cleanup.md) — related rule for timer cleanup
