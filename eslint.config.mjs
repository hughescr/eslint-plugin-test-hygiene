// eslint-disable-next-line import-x/no-extraneous-dependencies -- eslint-config-default is a devDependency used only for linting
import config from '@hughescr/eslint-config-default';

const pluginConfig = [
    ...config,
    {
        ignores: [
            'dist/',
            'node_modules/',
            '.stryker-tmp/',
            'reports/',
            '.claude/',
        ],
    },
    {
        // Bun-specific: bun:* modules are Bun builtins, not Node builtins.
        // The `n` plugin doesn't know about them; turn off import-existence rules
        // that would incorrectly flag bun:test, bun:jsc, etc.
        rules: {
            'n/no-missing-import':     'off',
            'n/no-unpublished-import': 'off',
        },
    },
    {
        files:           ['src/**/*.ts', 'tests/**/*.ts'],
        languageOptions: {
            parserOptions: {
                projectService:  false,
                project:         './tsconfig.json',
                tsconfigRootDir: import.meta.dirname,
            },
        },
    },
    {
        files: ['tests/**/*.ts'],
        rules: {
            // bun:test is a Bun builtin — treat it as a builtin for import ordering
            'import-x/order': ['warn', {
                groups:                        ['builtin', 'external', 'internal', 'parent', 'sibling', 'index'],
                pathGroups:                    [{ pattern: 'bun:*', group: 'builtin' }],
                pathGroupsExcludedImportTypes: [],
                'newlines-between':            'never',
                alphabetize:                   { order: 'asc', caseInsensitive: true },
            }],
        },
    },
];

export default pluginConfig;
