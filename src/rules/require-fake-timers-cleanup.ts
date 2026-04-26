/**
 * Require `jest.useRealTimers()` cleanup whenever `jest.useFakeTimers()` is used
 * in a hook or test body.
 *
 * Pairing rules:
 *   - In `beforeEach` → require `useRealTimers()` in a sibling `afterEach`
 *   - In `beforeAll`  → require `useRealTimers()` in a sibling `afterAll`
 *   - In a test body  → require `useRealTimers()` at the end of the test body
 *     OR in an enclosing `afterEach`
 *
 * Top-level `useFakeTimers()` calls (inside `describe` bodies or at file scope)
 * are skipped — a global `afterEach` safety net in the test setup covers those.
 *
 * @see https://github.com/hughescr/eslint-plugin-test-hygiene/blob/main/docs/rules/require-fake-timers-cleanup.md
 */

import { type TSESTree, AST_NODE_TYPES, ESLintUtils } from '@typescript-eslint/utils';

const createRule = ESLintUtils.RuleCreator(
    // Stryker disable next-line StringLiteral -- documentation URL; does not affect linting behavior
    name => `https://github.com/hughescr/eslint-plugin-test-hygiene/blob/main/docs/rules/${name}.md`
);

/** Hook name pairs: setup → cleanup */
// Stryker disable all -- helper functions and rule create() body tested via RuleTester; Bun inspector cannot map per-test coverage for .ts source files
const HOOK_PAIRS: Record<string, string> = {
    beforeEach: 'afterEach',
    beforeAll:  'afterAll',
};

type FunctionLike = TSESTree.ArrowFunctionExpression | TSESTree.FunctionExpression;

function isFunctionLike(node: TSESTree.Node): node is FunctionLike {
    return node.type === AST_NODE_TYPES.ArrowFunctionExpression || node.type === AST_NODE_TYPES.FunctionExpression;
}

function isJestMethod(node: TSESTree.Node, name: string): boolean {
    return (
        node.type === AST_NODE_TYPES.CallExpression
        && node.callee.type === AST_NODE_TYPES.MemberExpression
        && node.callee.object.type === AST_NODE_TYPES.Identifier
        && node.callee.object.name === 'jest'
        && node.callee.property.type === AST_NODE_TYPES.Identifier
        && node.callee.property.name === name
    );
}

function isUseFakeTimersCall(node: TSESTree.Node): boolean {
    return isJestMethod(node, 'useFakeTimers');
}

function isUseRealTimersCall(node: TSESTree.Node): boolean {
    return isJestMethod(node, 'useRealTimers');
}

function isHookCall(node: TSESTree.Node, name: string): boolean {
    return (
        node.type === AST_NODE_TYPES.CallExpression
        && node.callee.type === AST_NODE_TYPES.Identifier
        && node.callee.name === name
    );
}

function isTestCall(node: TSESTree.Node): boolean {
    return (
        node.type === AST_NODE_TYPES.CallExpression
        && node.callee.type === AST_NODE_TYPES.Identifier
        && (node.callee.name === 'it' || node.callee.name === 'test')
    );
}

function isDescribeCall(node: TSESTree.Node): boolean {
    return (
        node.type === AST_NODE_TYPES.CallExpression
        && node.callee.type === AST_NODE_TYPES.Identifier
        && (node.callee.name === 'describe' || node.callee.name === 'fdescribe' || node.callee.name === 'xdescribe')
    );
}

function bodyContainsFakeTimers(body: FunctionLike['body'] | null | undefined): boolean {
    if(body?.type !== AST_NODE_TYPES.BlockStatement) {
        return false;
    }
    return body.body.some((stmt) => {
        return (
            stmt.type === AST_NODE_TYPES.ExpressionStatement
            && stmt.expression.type === AST_NODE_TYPES.CallExpression
            && isUseFakeTimersCall(stmt.expression)
        );
    });
}

function callbackContainsUseRealTimers(callback: TSESTree.Expression | TSESTree.SpreadElement | undefined): boolean {
    if(!callback || !isFunctionLike(callback)) {
        return false;
    }
    const body = callback.body;

    // Expression body: () => jest.useRealTimers()
    if(body.type !== AST_NODE_TYPES.BlockStatement) {
        return isUseRealTimersCall(body);
    }

    // Block body: check top-level statements
    return body.body.some((stmt) => {
        return (
            stmt.type === AST_NODE_TYPES.ExpressionStatement
            && isUseRealTimersCall(stmt.expression)
        );
    });
}

function findCleanupHooksAt(stmts: TSESTree.Statement[], cleanupHookName: string): TSESTree.ExpressionStatement[] {
    return stmts.filter((stmt): stmt is TSESTree.ExpressionStatement => {
        return (
            stmt.type === AST_NODE_TYPES.ExpressionStatement
            && isHookCall(stmt.expression, cleanupHookName)
        );
    });
}

function cleanupHooksHaveUseRealTimers(hookStmts: TSESTree.ExpressionStatement[]): boolean {
    return hookStmts.some((stmt) => {
        const call = stmt.expression;
        if(call.type !== AST_NODE_TYPES.CallExpression || call.arguments.length === 0) {
            return false;
        }
        return callbackContainsUseRealTimers(call.arguments[0]);
    });
}

function testBodyHasUseRealTimers(callback: TSESTree.Expression | TSESTree.SpreadElement): boolean {
    if(!isFunctionLike(callback)) {
        return false;
    }
    if(callback.body.type !== AST_NODE_TYPES.BlockStatement) {
        return false;
    }
    return callback.body.body.some((stmt) => {
        return (
            stmt.type === AST_NODE_TYPES.ExpressionStatement
            && isUseRealTimersCall(stmt.expression)
        );
    });
}

export default createRule({
    // Stryker disable next-line StringLiteral -- rule name is metadata; does not affect linting behavior
    name: 'require-fake-timers-cleanup',
    meta: {
        type: 'problem',
        docs: {
            // Stryker disable next-line StringLiteral -- description is documentation-only; does not affect linting behavior
            description: 'Require jest.useRealTimers() cleanup when jest.useFakeTimers() is used in a hook or test body',
        },
        messages: {
            // Stryker disable next-line StringLiteral -- message text is UX-only; tests use messageId, not message content
            missingCleanup: 'jest.useFakeTimers() in {{hookKind}} at line {{line}} has no matching jest.useRealTimers() in the corresponding cleanup hook. Add it to avoid fake-timer leakage.',
        },
        schema: [],
    },
    // Stryker disable next-line ArrayDeclaration -- empty default options array; rule takes no options so mutating the default is behavior-equivalent
    defaultOptions: [],

    create(context) {
        // eslint-disable-next-line complexity, sonarjs/cognitive-complexity -- walks describes + hooks + tests; branching inherent to AST traversal
        function processBlock(stmts: TSESTree.Statement[], enclosingAfterEachChain: TSESTree.ExpressionStatement[]): void {
            for(const stmt of stmts) {
                if(stmt.type !== AST_NODE_TYPES.ExpressionStatement) {
                    continue;
                }
                const call = stmt.expression;

                // Check beforeEach and beforeAll hooks
                for(const [hookName, cleanupName] of Object.entries(HOOK_PAIRS)) {
                    if(!isHookCall(call, hookName)) {
                        continue;
                    }
                    if(call.type !== AST_NODE_TYPES.CallExpression || call.arguments.length === 0) {
                        continue;
                    }

                    const callback = call.arguments[0];
                    if(!callback || !isFunctionLike(callback)) {
                        continue;
                    }
                    if(!bodyContainsFakeTimers(callback.body)) {
                        continue;
                    }

                    // Look for cleanup in sibling statements at same level
                    const cleanupHooks = findCleanupHooksAt(stmts, cleanupName);
                    if(cleanupHooksHaveUseRealTimers(cleanupHooks)) {
                        continue;
                    }

                    // Report violation
                    context.report({
                        node:      call,
                        messageId: 'missingCleanup',
                        data:      { hookKind: hookName, line: String(call.loc.start.line) },
                    });
                }

                // Check test bodies (it/test)
                if(isTestCall(call) && call.type === AST_NODE_TYPES.CallExpression && call.arguments.length >= 2) {
                    const callback = call.arguments[call.arguments.length - 1];
                    if(!callback || !isFunctionLike(callback)) {
                        continue;
                    }
                    if(!bodyContainsFakeTimers(callback.body)) {
                        continue;
                    }

                    // Check: useRealTimers at end of test body
                    if(testBodyHasUseRealTimers(callback)) {
                        continue;
                    }

                    // Check: enclosing afterEach (at this level or outer levels)
                    const siblingsAfterEach = findCleanupHooksAt(stmts, 'afterEach');
                    const allAfterEach = [...siblingsAfterEach, ...enclosingAfterEachChain];
                    const hasEnclosingCleanup = allAfterEach.some((hookStmt) => {
                        const hookCall = hookStmt.expression;
                        if(hookCall.type !== AST_NODE_TYPES.CallExpression || hookCall.arguments.length === 0) {
                            return false;
                        }
                        return callbackContainsUseRealTimers(hookCall.arguments[0]);
                    });
                    if(hasEnclosingCleanup) {
                        continue;
                    }

                    context.report({
                        node:      call,
                        messageId: 'missingCleanup',
                        data:      { hookKind: 'test body', line: String(call.loc.start.line) },
                    });
                }

                // Recurse into describe blocks
                if(isDescribeCall(call) && call.type === AST_NODE_TYPES.CallExpression && call.arguments.length >= 2) {
                    const callback = call.arguments[call.arguments.length - 1];
                    if(!callback || !isFunctionLike(callback)) {
                        continue;
                    }
                    if(callback.body.type !== AST_NODE_TYPES.BlockStatement) {
                        continue;
                    }

                    // Collect afterEach from this level to pass down to nested scopes
                    const thisLevelAfterEach = findCleanupHooksAt(stmts, 'afterEach');
                    processBlock(callback.body.body, [...enclosingAfterEachChain, ...thisLevelAfterEach]);
                }
            }
        }

        return {
            'Program:exit'(programNode) {
                processBlock(programNode.body, []);
            },
        };
    },
});
// Stryker restore all
