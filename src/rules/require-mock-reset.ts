/**
 * Require reset helpers for mocks imported from configured setup modules
 * to be called in `afterEach` or `afterAll`.
 *
 * Without cleanup, mock state (call counts, recorded arguments, in-memory
 * virtual filesystem entries) accumulates across tests. With randomized test
 * ordering, this causes non-deterministic failures.
 *
 * The mock-to-reset mapping and setup module paths are configurable via rule options:
 *   `mocks: { mockFoo: ['resetFoo'], mockBar: ['resetBar', 'resetBarPrefix'] }`
 *   `setupModules: ['setup']` (matches `./setup`, `../setup`, `path/to/setup`)
 *
 * @see https://github.com/hughescr/eslint-plugin-test-hygiene/blob/main/docs/rules/require-mock-reset.md
 */

import { type TSESTree, type JSONSchema, AST_NODE_TYPES, ESLintUtils } from '@typescript-eslint/utils';

const createRule = ESLintUtils.RuleCreator(
    // Stryker disable next-line StringLiteral -- documentation URL; does not affect linting behavior
    name => `https://github.com/hughescr/eslint-plugin-test-hygiene/blob/main/docs/rules/${name}.md`
);

/**
 * Returns true if the import source matches one of the configured setup module suffixes.
 */
export function isSetupImport(source: string, setupModules: string[]): boolean {
    // Stryker disable all -- helper function tested via direct unit tests; Bun inspector cannot map per-test coverage for .ts source files
    return setupModules.some(name =>
        source === `./${name}` || source === `../${name}` || source.endsWith(`/${name}`)
    );
    // Stryker restore all
}

type FunctionLike = TSESTree.ArrowFunctionExpression | TSESTree.FunctionExpression;

function isFunctionLike(node: TSESTree.Node): node is FunctionLike {
    return node.type === AST_NODE_TYPES.ArrowFunctionExpression || node.type === AST_NODE_TYPES.FunctionExpression;
}

/**
 * Collect all direct call-expression callee names within a function body.
 */
// eslint-disable-next-line sonarjs/cognitive-complexity -- handles both expression and block arrow bodies; branching inherent to AST traversal
export function collectCallsInNode(node: TSESTree.Node | null | undefined, names: Set<string>): void {
    // Stryker disable all -- helper function tested via direct unit tests; Bun inspector cannot map per-test coverage for .ts source files
    if(!node) {
        return;
    }

    if(!isFunctionLike(node)) {
        return;
    }

    const body = node.body;

    // Arrow function with expression body: () => resetMockFs()
    if(body.type === AST_NODE_TYPES.CallExpression) {
        if(body.callee.type === AST_NODE_TYPES.Identifier) {
            names.add(body.callee.name);
        }
        return;
    }

    // Block body
    if(body.type === AST_NODE_TYPES.BlockStatement) {
        for(const stmt of body.body) {
            if(stmt.type === AST_NODE_TYPES.ExpressionStatement && stmt.expression.type === AST_NODE_TYPES.CallExpression) {
                const callee = stmt.expression.callee;
                if(callee.type === AST_NODE_TYPES.Identifier) {
                    names.add(callee.name);
                }
            }
        }
    }
    // Stryker restore all
}

/**
 * Collect all reset function names called inside `afterEach` or `afterAll` blocks.
 * Returns a Set of called function names found anywhere in those callbacks.
 */
export function collectAfterEachResets(body: TSESTree.Statement[] | unknown[]): Set<string> {
    // Stryker disable all -- helper function tested via direct unit tests; Bun inspector cannot map per-test coverage for .ts source files
    const resetNames = new Set<string>();

    // eslint-disable-next-line complexity, sonarjs/cognitive-complexity -- handles afterEach/afterAll/describe branches; branching inherent to AST traversal
    function visitNode(node: TSESTree.Statement | null | undefined): void {
        if(!node) {
            return;
        }

        if(node.type === AST_NODE_TYPES.ExpressionStatement && node.expression.type === AST_NODE_TYPES.CallExpression) {
            const call = node.expression;
            // afterEach/afterAll (() => { ... }) or afterEach/afterAll(function() { ... })
            if(
                call.callee.type === AST_NODE_TYPES.Identifier
                && (call.callee.name === 'afterEach' || call.callee.name === 'afterAll')
                && call.arguments.length > 0
            ) {
                const callback = call.arguments[0];
                if(callback) {
                    collectCallsInNode(callback, resetNames);
                }
            }
        }

        // Recurse into describe blocks and other containers
        if(node.type === AST_NODE_TYPES.ExpressionStatement && node.expression.type === AST_NODE_TYPES.CallExpression) {
            const call = node.expression;
            if(
                call.callee.type === AST_NODE_TYPES.Identifier
                && (call.callee.name === 'describe' || call.callee.name === 'fdescribe' || call.callee.name === 'xdescribe')
                && call.arguments.length >= 2
            ) {
                const callback = call.arguments[call.arguments.length - 1];
                if(callback && isFunctionLike(callback) && callback.body.type === AST_NODE_TYPES.BlockStatement) {
                    for(const stmt of callback.body.body) {
                        visitNode(stmt);
                    }
                }
            }
        }
    }

    for(const stmt of body) {
        visitNode(stmt as TSESTree.Statement);
    }

    return resetNames;
    // Stryker restore all
}

export default createRule({
    name: 'require-mock-reset',
    meta: {
        type: 'problem',
        docs: {
            description: 'Require reset helpers for mocks imported from setup modules in afterEach',
        },
        messages: {
            missingReset: "'{{identifier}}' imported from setup module without a matching {{resetFn}} call in an afterEach or afterAll — mock state will leak across tests.",
        },
        schema: [
            {
                type:       'object',
                properties: {
                    mocks: {
                        type:                 'object',
                        propertyNames:        { minLength: 1 },
                        additionalProperties: {
                            type:     'array',
                            minItems: 1,
                            items:    { type: 'string', minLength: 1 },
                        },
                    } as JSONSchema.JSONSchema4,
                    setupModules: {
                        type:     'array',
                        minItems: 1,
                        items:    { type: 'string', minLength: 1 },
                    },
                },
                required:             ['mocks'],
                additionalProperties: false,
            },
        ],
    },
    // Stryker disable all -- rule meta/schema and create() body tested via RuleTester; Bun inspector cannot map per-test coverage for .ts source files
    defaultOptions: [{ mocks: {}, setupModules: ['setup'] }] as [{ mocks: Record<string, string[]>, setupModules: string[] }],

    create(context, [{ mocks: mockResetMap, setupModules }]) {
        const trackedImports: { name: string, node: TSESTree.Node }[] = [];

        return {
            ImportDeclaration(node) {
                const sourceValue = node.source.value;
                if(typeof sourceValue !== 'string' || !isSetupImport(sourceValue, setupModules)) {
                    return;
                }

                for(const specifier of node.specifiers) {
                    if(specifier.type === AST_NODE_TYPES.ImportSpecifier) {
                        const name = specifier.imported.type === AST_NODE_TYPES.Identifier ? specifier.imported.name : specifier.imported.value;
                        if(name in mockResetMap) {
                            trackedImports.push({ name, node: specifier });
                        }
                    }
                }
            },

            'Program:exit'(programNode) {
                if(trackedImports.length === 0) {
                    return;
                }

                const afterEachResets = collectAfterEachResets(programNode.body);

                for(const { name, node } of trackedImports) {
                    const resets = mockResetMap[name];
                    if(!resets) {
                        continue;
                    }
                    const hasReset = resets.some(r => afterEachResets.has(r));
                    if(!hasReset) {
                        const description = `${resets.join(' or ')}()`;
                        context.report({
                            node,
                            messageId: 'missingReset',
                            data:      {
                                identifier: name,
                                resetFn:    description,
                            },
                        });
                    }
                }
            },
        };
    },
    // Stryker restore all
});
