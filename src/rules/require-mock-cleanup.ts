/**
 * Require `jest.restoreAllMocks()` or `mockRestore()` cleanup whenever
 * `jest.spyOn()` is used in a test file.
 *
 * Without restoration, spies accumulate call history and intercept real
 * implementations across subsequent tests. With randomized test ordering,
 * this causes non-deterministic failures.
 *
 * Accepted cleanup patterns (checked at file scope):
 *   1. `jest.restoreAllMocks()` in any `afterEach`
 *   2. `for (const spy of spies) { spy.mockRestore() }` in any `afterEach`
 *   3. `spies.forEach(spy => spy.mockRestore())` in any `afterEach`
 *
 * @see https://github.com/hughescr/eslint-plugin-test-hygiene/blob/main/docs/rules/require-mock-cleanup.md
 */

import { type TSESTree, AST_NODE_TYPES, ESLintUtils } from '@typescript-eslint/utils';

const createRule = ESLintUtils.RuleCreator(
    // Stryker disable next-line StringLiteral -- documentation URL; does not affect linting behavior
    name => `https://github.com/hughescr/eslint-plugin-test-hygiene/blob/main/docs/rules/${name}.md`
);

/** AST keys to skip to avoid circular references */
// Stryker disable next-line StringLiteral -- 'loc','start','end','range' are numeric/positional fields without .type; 'tokens'/'comments' won't trigger rule logic; only 'parent' is circular-critical and that mutant is already killed
const SKIP_KEYS = new Set(['parent', 'loc', 'start', 'end', 'range', 'tokens', 'comments']);

// Stryker disable all -- helper functions and rule create() body tested via RuleTester; Bun inspector cannot map per-test coverage for .ts source files
// eslint-disable-next-line sonarjs/cognitive-complexity -- AST walker inherently handles many node types
function walk(node: TSESTree.Node | null | undefined, visitor: (n: TSESTree.Node) => void): void {
    if(!node || typeof node !== 'object') {
        return;
    }
    visitor(node);
    for(const key of Object.keys(node)) {
        if(SKIP_KEYS.has(key)) {
            continue;
        }
        // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-explicit-any -- generic AST walker needs dynamic key access
        const child = (node as any)[key];
        if(Array.isArray(child)) {
            for(const item of child) {
                // eslint-disable-next-line @typescript-eslint/no-unsafe-member-access -- generic AST walker; items from a known AST array always have .type
                if(item && typeof item === 'object' && item.type) {
                    walk(item as TSESTree.Node, visitor);
                }
            }
        // eslint-disable-next-line @typescript-eslint/no-unsafe-member-access -- generic AST walker; child from a known AST always has .type if it's a node
        } else if(child && typeof child === 'object' && child.type) {
            walk(child as TSESTree.Node, visitor);
        }
    }
}

function isSpyOnCall(node: TSESTree.Node): boolean {
    return (
        node.type === AST_NODE_TYPES.CallExpression
        && node.callee.type === AST_NODE_TYPES.MemberExpression
        && node.callee.object.type === AST_NODE_TYPES.Identifier
        && node.callee.object.name === 'jest'
        && node.callee.property.type === AST_NODE_TYPES.Identifier
        && node.callee.property.name === 'spyOn'
    );
}

function hasMockRestoreCall(node: TSESTree.Node): boolean {
    return (
        node.type === AST_NODE_TYPES.CallExpression
        && node.callee.type === AST_NODE_TYPES.MemberExpression
        && node.callee.property.type === AST_NODE_TYPES.Identifier
        && node.callee.property.name === 'mockRestore'
    );
}

function hasRestoreInCallback(callback: TSESTree.Node): boolean {
    let found = false;
    walk(callback, (node) => {
        if(found) {
            return;
        }

        // jest.restoreAllMocks()
        if(
            node.type === AST_NODE_TYPES.CallExpression
            && node.callee.type === AST_NODE_TYPES.MemberExpression
            && node.callee.object.type === AST_NODE_TYPES.Identifier
            && node.callee.object.name === 'jest'
            && node.callee.property.type === AST_NODE_TYPES.Identifier
            && node.callee.property.name === 'restoreAllMocks'
        ) {
            found = true;
            return;
        }

        // ForOf loop with mockRestore(): `for (const spy of spies) { spy.mockRestore() }`
        if(node.type === AST_NODE_TYPES.ForOfStatement) {
            walk(node.body, (inner) => {
                if(hasMockRestoreCall(inner)) {
                    found = true;
                }
            });
        }

        // forEach with mockRestore(): `spies.forEach(spy => spy.mockRestore())`
        if(
            node.type === AST_NODE_TYPES.CallExpression
            && node.callee.type === AST_NODE_TYPES.MemberExpression
            && node.callee.property.type === AST_NODE_TYPES.Identifier
            && node.callee.property.name === 'forEach'
            && node.arguments.length > 0
        ) {
            const cb = node.arguments[0];
            if(cb) {
                walk(cb, (inner) => {
                    if(hasMockRestoreCall(inner)) {
                        found = true;
                    }
                });
            }
        }
    });
    return found;
}

function hasRestoreAfterEach(body: TSESTree.Statement[]): boolean {
    let found = false;
    walk({ type: 'Program', body, sourceType: 'module', comments: [] } as unknown as TSESTree.Node, (node) => {
        if(found) {
            return;
        }
        if(
            node.type === AST_NODE_TYPES.CallExpression
            && node.callee.type === AST_NODE_TYPES.Identifier
            && node.callee.name === 'afterEach'
            && node.arguments.length > 0
        ) {
            const firstArg = node.arguments[0];
            if(firstArg && hasRestoreInCallback(firstArg)) {
                found = true;
            }
        }
    });
    return found;
}

export default createRule({
    // Stryker disable next-line StringLiteral -- rule name is metadata; does not affect linting behavior
    name: 'require-mock-cleanup',
    meta: {
        type: 'problem',
        docs: {
            // Stryker disable next-line StringLiteral -- description is documentation-only; does not affect linting behavior
            description: 'Require jest.restoreAllMocks() or mockRestore() cleanup when spyOn is used',
        },
        messages: {
            // Stryker disable next-line StringLiteral -- message text is UX-only; tests use messageId, not message content
            missingRestore: 'spyOn() used without jest.restoreAllMocks() in an afterEach. Spies leak across tests. Add jest.restoreAllMocks() to an afterEach, or use a tracked spies array with mockRestore() cleanup.',
        },
        schema: [],
    },
    // Stryker disable next-line ArrayDeclaration -- empty default options array; rule takes no options so mutating the default is behavior-equivalent
    defaultOptions: [],

    create(context) {
        let firstSpyOnNode: TSESTree.Node | null = null;

        return {
            CallExpression(node) {
                if(firstSpyOnNode === null && isSpyOnCall(node)) {
                    firstSpyOnNode = node;
                }
            },

            'Program:exit'(programNode) {
                if(firstSpyOnNode === null) {
                    return; // No spyOn calls — nothing to enforce
                }

                if(!hasRestoreAfterEach(programNode.body)) {
                    context.report({
                        node:      firstSpyOnNode,
                        messageId: 'missingRestore',
                    });
                }
            },
        };
    },
});
// Stryker restore all
