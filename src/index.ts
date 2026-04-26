/**
 * @hughescr/eslint-plugin-test-hygiene
 *
 * ESLint rules for test-file hygiene:
 *   - `no-mock-module-in-test-body` — ban `mock.module()` outside setup files
 *   - `require-fake-timers-cleanup` — require `useRealTimers()` after `useFakeTimers()`
 *   - `require-mock-cleanup` — require `restoreAllMocks()` or `mockRestore()` after `spyOn()`
 *   - `require-mock-reset` — require configured reset helpers in `afterEach`
 */

import pkg from '../package.json' with { type: 'json' };
import noMockModuleInTestBody from './rules/no-mock-module-in-test-body.js';
import requireFakeTimersCleanup from './rules/require-fake-timers-cleanup.js';
import requireMockCleanup from './rules/require-mock-cleanup.js';
import requireMockReset from './rules/require-mock-reset.js';

const plugin = {
    meta:    { name: pkg.name, version: pkg.version },
    configs: {} as Record<string, unknown>,
    rules:   {
        'no-mock-module-in-test-body': noMockModuleInTestBody,
        'require-fake-timers-cleanup': requireFakeTimersCleanup,
        'require-mock-cleanup':        requireMockCleanup,
        'require-mock-reset':          requireMockReset,
    },
};

plugin.configs.recommended = {
    plugins: { '@hughescr/test-hygiene': plugin },
    rules:   {
        '@hughescr/test-hygiene/no-mock-module-in-test-body': 'error',
        '@hughescr/test-hygiene/require-fake-timers-cleanup': 'error',
        '@hughescr/test-hygiene/require-mock-cleanup':        'error',
        '@hughescr/test-hygiene/require-mock-reset':          'error',
    },
};

export default plugin;
