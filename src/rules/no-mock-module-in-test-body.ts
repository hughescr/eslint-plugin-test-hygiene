/**
 * Disallow `mock.module()` calls outside designated setup files.
 *
 * `mock.module()` is global and order-dependent — Bun registers it at module
 * evaluation time. Scattering it across test files creates ordering hazards.
 * All shared module mocks must live in the configured setup files.
 * Per-test overrides should use `spyOn()` or `mock().mockImplementation()`.
 *
 * @see https://github.com/hughescr/eslint-plugin-test-hygiene/blob/main/docs/rules/no-mock-module-in-test-body.md
 */

import { AST_NODE_TYPES, ESLintUtils } from '@typescript-eslint/utils';

const createRule = ESLintUtils.RuleCreator(
    // Stryker disable next-line StringLiteral -- documentation URL; does not affect linting behavior
    name => `https://github.com/hughescr/eslint-plugin-test-hygiene/blob/main/docs/rules/${name}.md`
);

export default createRule({
    // Stryker disable next-line StringLiteral -- rule name is metadata; does not affect linting behavior
    name: 'no-mock-module-in-test-body',
    meta: {
        type: 'problem',
        docs: {
            // Stryker disable next-line StringLiteral -- description is documentation-only; does not affect linting behavior
            description: 'Disallow mock.module() calls outside designated setup files',
        },
        messages: {
            // Stryker disable next-line StringLiteral -- message text is UX-only; tests use messageId, not message content
            noMockModuleOutsideSetup: 'mock.module() is global and order-dependent — declare shared mocks only in the designated setup file(s) ({{setupFiles}}). For per-test mock overrides, use spyOn() or mock().mockImplementation().',
        },
        schema: [
            {
                type:       'object',
                properties: {
                    setupFiles: {
                        type:     'array',
                        minItems: 1,
                        items:    { type: 'string', minLength: 1 },
                    },
                },
                // Stryker disable next-line BooleanLiteral -- schema-only constraint; changing to true only affects unknown extra options, not rule logic
                additionalProperties: false,
            },
        ],
    },
    // Stryker disable all -- rule defaultOptions and create() body tested via RuleTester; Bun inspector cannot map per-test coverage for .ts source files
    defaultOptions: [{ setupFiles: ['tests/setup.ts'] }],

    create(context, [{ setupFiles }]) {
        const filename = context.filename;

        // Configured setup files are exempt — they are the canonical home for module mocks
        if(setupFiles.some(f => filename.endsWith(f))) {
            return {};
        }

        return {
            CallExpression(node) {
                // Match mock.module(...)
                if(
                    node.callee.type === AST_NODE_TYPES.MemberExpression
                    && node.callee.object.type === AST_NODE_TYPES.Identifier
                    && node.callee.object.name === 'mock'
                    && node.callee.property.type === AST_NODE_TYPES.Identifier
                    && node.callee.property.name === 'module'
                ) {
                    context.report({
                        node,
                        messageId: 'noMockModuleOutsideSetup',
                        data:      { setupFiles: setupFiles.join(', ') },
                    });
                }
            },
        };
    },
    // Stryker restore all
});
