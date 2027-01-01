/**
 * calculator.ts — single source of truth for arithmetic logic.
 *
 * Every layer (the Vue component, the unit tests, and the e2e tests)
 * derives its expected behaviour from this module. Fixing a bug here fixes
 * it everywhere; the UI and the tests must never re-implement arithmetic.
 *
 * CalcResult contract: every public operation returns either a finite
 * number or the "Error" sentinel. Non-finite results (Infinity, -Infinity)
 * and NaN are always converted to "Error" — including overflow from
 * squaring, powering, or rounding-level magnitude.
 */

export type Operator = '+' | '-' | '*' | '/' | '^';

export type CalcResult = number | 'Error';

const OPERATORS: readonly Operator[] = ['+', '-', '*', '/', '^'];

export function isOperator(op: string): op is Operator {
  return (OPERATORS as readonly string[]).includes(op);
}

/** Clamp a computed value to the CalcResult contract: finite or "Error". */
function finite(n: number): CalcResult {
  return Number.isFinite(n) ? n : 'Error';
}

/**
 * Perform a binary operation between two operands.
 *
 * Division by zero returns the sentinel string "Error" (as required by
 * spec.md) instead of throwing. Unknown operators return "Error" as
 * well, so callers have a single non-number path. Any non-finite result
 * (e.g. 0^-1 = Infinity, (-2)^0.5 = NaN) also returns "Error".
 */
export function calculate(first: number, second: number, op: Operator): CalcResult {
  switch (op) {
    case '+':
      return finite(first + second);
    case '-':
      return finite(first - second);
    case '*':
      return finite(first * second);
    case '/':
      if (second === 0) return 'Error';
      return finite(first / second);
    case '^':
      return finite(Math.pow(first, second));
    default:
      return 'Error';
  }
}

/**
 * Percentage of a value: n / 100.
 *
 * This is the unary operation behind the '%' button in the UI, separate
 * from the four binary operators above.
 */
export function percentage(n: number): number {
  return n / 100;
}

/**
 * Square of a value: n * n. The unary operation behind the "x²" button.
 * Overflow (e.g. 1e200² = Infinity) returns "Error".
 */
export function square(n: number): CalcResult {
  return finite(n * n);
}

/**
 * Square root of a value. The unary operation behind the "√" button.
 * A negative radicand or NaN input has no real root, so it returns the
 * "Error" sentinel.
 */
export function sqrtOp(n: number): CalcResult {
  if (Number.isNaN(n) || n < 0) return 'Error';
  return finite(Math.sqrt(n));
}

/**
 * Reciprocal of a value: 1 / n. The unary operation behind the "1/x" button.
 * Division by zero returns the "Error" sentinel, matching the binary divide.
 */
export function reciprocal(n: number): CalcResult {
  if (n === 0) return 'Error';
  return finite(1 / n);
}
