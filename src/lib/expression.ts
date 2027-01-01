/**
 * expression.ts — shunting-yard expression parser for the expression mode
 * of the calculator UI. Zero dependencies, pure functions only.
 *
 * Supported grammar:
 *   expr   := term (('+'|'-') term)*
 *   term   := factor (('*'|'/') factor)*
 *   factor := number | '(' expr ')' | ('+'|'-') factor
 * A unary sign ('+' or '-') may precede a number or a parenthesised group
 * (e.g. "-5", "+(2+3)", "2^-3"). '^' is right-associative: 2^3^2 = 512.
 * Chained unary signs are legal ('--5' = 5).
 *
 * Returns 'Error' for malformed input, division by zero, or any result that
 * is not a finite number (including rounding overflow such as 10^297).
 */

import type { CalcResult } from './calculator';

const PRECEDENCE: Record<string, number> = {
  '+': 1,
  '-': 1,
  '*': 2,
  '/': 2,
  // '^' (xʸ) is right-associative and binds tighter than * / so 2^3^2 =
  // 2^(3^2) = 512. It sits ABOVE the unary tier (UNARY_PRECEDENCE = 3):
  // a leading unary sign binds looser than '^', so -5^2 = -(5^2) = -25,
  // while a unary on the right-hand side still works (2^-3 = 0.125) because
  // toRPN pushes unary tokens without popping anything (see toRPN below).
  '^': 4,
};

type Token =
  | { kind: 'num'; value: number }
  | { kind: 'op'; value: '+' | '-' | '*' | '/' | '^' }
  | { kind: 'unary'; value: '-' | '+' }
  | { kind: 'paren'; open: boolean };

// Unary signs have their own tier (3) BELOW '^' (4). On the left-hand side a
// unary applies after '^' (-5^2 = -25); chained right-associative '^' keeps
// grouping to the right (2^3^2 = 512). Unary tokens never run the pop loop
// in toRPN; they are released by ')', the end-of-input drain, or any
// lower-precedence binary operator ('+' '-' '*' '/', prec 3 > 1/2, e.g.
// -5+3 = -2) — never by '^' (prec 4), which is what lets 2^-3 keep its
// exponent intact.
const UNARY_PRECEDENCE = 3;

const OPERATORS = new Set(['+', '-', '*', '/', '^']);

/** Tokenise a raw expression string. Returns [] if malformed. */
function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  const chars = [...input];
  let i = 0;

  const pushNumber = (raw: string): boolean => {
    if ((raw.match(/\./g) ?? []).length > 1) return false; // >1 decimal point
    const n = Number(raw);
    if (Number.isNaN(n)) return false;
    tokens.push({ kind: 'num', value: n });
    return true;
  };

  while (i < chars.length) {
    const c = chars[i];

    // Skip any whitespace (space, tab, newline, ...), not just ASCII space.
    if (/\s/.test(c)) {
      i++;
      continue;
    }

    if ((c >= '0' && c <= '9') || c === '.') {
      let raw = '';
      while (chars[i] && ((chars[i] >= '0' && chars[i] <= '9') || chars[i] === '.')) {
        raw += chars[i];
        i++;
      }
      if (!pushNumber(raw)) return [];
      continue;
    }

    if (c === '(' || c === ')') {
      tokens.push({ kind: 'paren', open: c === '(' });
      i++;
      continue;
    }

    if (OPERATORS.has(c)) {
      const prev = tokens[tokens.length - 1];
      // A sign is unary when it starts an operand slot: at the start, after
      // another operator, after an opening paren, or after another unary
      // sign ('--5' = 5, '2*--3' = 6).
      const atOperandPos =
        !prev ||
        prev.kind === 'op' ||
        prev.kind === 'unary' ||
        (prev.kind === 'paren' && prev.open);

      if ((c === '-' || c === '+') && atOperandPos) {
        // Emit a unary sign as a standalone right-associative operator. Its
        // operand is the next token (a number or an opening paren); chained
        // signs such as '--5' are legal. A unary sign must actually be
        // followed by an operand start: skip any further signs/whitespace and
        // require the next meaningful character to be a digit, '.', or '('.
        // Otherwise the input is malformed (issue #63) — e.g. '2^(-)3' would
        // otherwise emit an operand-less unary that later steals a
        // neighbouring operand's value at eval time instead of returning
        // 'Error'.
        let j = i + 1;
        while (
          j < chars.length &&
          (chars[j] === '+' || chars[j] === '-' || /\s/.test(chars[j]))
        ) {
          j++;
        }
        const next = chars[j];
        const hasOperandStart =
          next !== undefined &&
          ((next >= '0' && next <= '9') || next === '.' || next === '(');
        if (!hasOperandStart) return [];
        tokens.push({ kind: 'unary', value: c });
        i++;
        continue;
      }

      tokens.push({ kind: 'op', value: c as '+' | '-' | '*' | '/' | '^' });
      i++;
      continue;
    }

    return []; // any other character (letters, '%', etc.) is not in the grammar
  }

  return tokens;
}

/** Convert tokens to Reverse Polish Notation. Returns null if malformed. */
function toRPN(tokens: Token[]): Token[] | null {
  const output: Token[] = [];
  const ops: Token[] = [];

  for (const t of tokens) {
    if (t.kind === 'num') {
      output.push(t);
      continue;
    }

    if (t.kind === 'unary') {
      // Unary signs never run the pop loop when pushed. If they did, the
      // unary's OWN pop loop would run at push time and could eject a
      // higher-precedence '^' (prec 4 > 3) still waiting for its right
      // operand — breaking 2^-3 (its RPN would become [2,^,3,unary(-)] and
      // fail). Instead the unary just goes on the stack and is released by
      // ')', the end-of-input drain, or a lower-precedence binary operator
      // ('+' '-' '*' '/', prec 3 > 1/2); a later '^' never pops it (3 < 4),
      // so 2^-3 keeps its exponent intact.
      ops.push(t);
      continue;
    }

    if (t.kind === 'paren') {
      if (t.open) {
        ops.push(t);
        continue;
      }
      // closing paren: pop until matching '('. Stack top comes out first.
      let found = false;
      while (ops.length > 0) {
        const top = ops.pop() as Token;
        if (top.kind === 'paren' && top.open) {
          found = true;
          break;
        }
        output.push(top);
      }
      if (!found) return null; // no matching '('
      continue;
    }

    // Binary operator. Left-associative EXCEPT '^' (power), which is
    // right-associative. Pop rule:
    //   pop = topPrec > curPrec || (topPrec === curPrec && leftAssoc)
    // A right-associative '^' only pops a *strictly higher* precedence top,
    // so a second '^' leaves the first '^' on the stack and pushes above it:
    // 3^2 is built first, giving 2^(3^2) = 512 for "2^3^2". Binary operators
    // DO pop a resolved unary sign (prec 3 > 1/2), e.g. -5+3 = -2.
    const currentPrec = PRECEDENCE[t.value];
    const currentLeftAssoc = t.value !== '^';

    while (ops.length > 0) {
      const top = ops[ops.length - 1];
      if (top.kind === 'paren') break; // '(' blocks popping
      const topPrec =
        top.kind === 'op' ? PRECEDENCE[top.value] : UNARY_PRECEDENCE;
      const pop =
        topPrec > currentPrec ||
        (topPrec === currentPrec && currentLeftAssoc);
      if (!pop) break;
      output.push(ops.pop() as Token);
    }
    ops.push(t);
  }

  while (ops.length > 0) {
    const top = ops.pop() as Token;
    if (top.kind === 'paren') return null; // dangling '('
    output.push(top);
  }

  return output;
}

/** Evaluate a Reverse Polish Notation token list. Returns 'Error' on bad shape. */
function evalRPN(rpn: Token[]): CalcResult {
  if (rpn.length === 0) return 'Error';

  // Validate the operand/operator shape up front. A binary operator consumes
  // 2 and yields 1 (net -1); a unary sign consumes 1 and yields 1 (net 0);
  // a number yields 1 (net +1). A valid single-value expression nets to +1.
  let balance = 0;
  for (const t of rpn) {
    balance += t.kind === 'num' ? 1 : t.kind === 'op' ? -1 : 0;
    if (balance < 0) return 'Error'; // more operators than operands so far
  }
  if (balance !== 1) return 'Error'; // did not collapse to a single value

  const stack: number[] = [];
  let depth = 0; // operand-stack depth; fail-fast guard against RPN arity errors
  for (const t of rpn) {
    if (t.kind === 'num') {
      stack.push(t.value);
      depth += 1;
      continue;
    }

    if (t.kind === 'unary') {
      if (depth < 1) return 'Error'; // fail-fast on bad arity
      const a = stack.pop() as number;
      stack.push(t.value === '-' ? -a : a); // net 0: depth unchanged
      continue;
    }

    // t.kind === 'op' (binary). A paren can never appear in RPN output, but
    // the kind check narrows the type so `t.value` type-checks.
    if (t.kind === 'op') {
      if (depth < 2) return 'Error'; // fail-fast on bad arity
      const b = stack.pop() as number;
      const a = stack.pop() as number;
      let r: number;
      switch (t.value) {
        case '+':
          r = a + b;
          break;
        case '-':
          r = a - b;
          break;
        case '*':
          r = a * b;
          break;
        case '/':
          if (b === 0) return 'Error';
          r = a / b;
          break;
        case '^':
          // Power: b (stack top) is the exponent, a is the base.
          // RPN [2,3,^] -> a=2, b=3 -> 2^3 = 8. Right-associativity lives
          // in toRPN, not here.
          r = Math.pow(a, b);
          break;
        default:
          return 'Error';
      }
      stack.push(r);
      depth -= 1; // binary op: pops 2, pushes 1
    }
  }

  if (stack.length !== 1) return 'Error';
  const raw = stack[0];
  if (!Number.isFinite(raw)) return 'Error';
  // Trim floating-point noise: 0.1 + 0.2 -> 0.3 not 0.30000000000000004.
  // The finiteness check runs BEFORE rounding, and the rounded value is
  // checked AGAIN so rounding overflow (10^297 -> Infinity) is caught too.
  const rounded = Math.round((raw + Number.EPSILON) * 1e12) / 1e12;
  if (!Number.isFinite(rounded)) return 'Error';
  return rounded;
}

/**
 * Parse and evaluate a fully-formed arithmetic expression string.
 * Returns 'Error' for malformed input, division by zero, or a non-finite result.
 */
export function parseExpression(input: string): CalcResult {
  const tokens = tokenize(input);
  if (tokens.length === 0) return 'Error';
  const rpn = toRPN(tokens);
  if (rpn === null) return 'Error';
  return evalRPN(rpn);
}
