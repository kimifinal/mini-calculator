/**
 * expression.ts — shunting-yard expression parser for the expression mode
 * of the calculator UI. Zero dependencies, pure functions only.
 *
 * Supported grammar (issue #58 extends it with functions, constants and an
 * angle mode):
 *   expr   := term (('+'|'-') term)*
 *   term   := factor (('*'|'/'|'^') factor)*  (^ right-assoc: 2^3^2 = 512)
 *   factor := value | '(' expr ')' | ('+'|'-') factor
 *   value  := number | constant | func '(' expr ')'
 *   func   := sin | cos | tan | log | ln | sqrt   (log = base 10, ln = natural)
 *   const  := 'π' | 'e'
 * A unary sign ('+' or '-') may precede a number, a constant, a function
 * call or a parenthesised group (e.g. "-5", "+(2+3)", "2^-3", "-sin(3)").
 * '^' is right-associative: 2^3^2 = 512. Chained unary signs are legal
 * ('--5' = 5).
 *
 * Angle mode: parseExpression(expr, 'deg') converts sin/cos/tan arguments
 * from degrees to radians before applying them; the default ('rad', i.e.
 * no second argument) keeps the historical radian behaviour, so existing
 * callers are unaffected. log/ln/sqrt are never affected by the mode.
 *
 * Implicit multiplication (minimal set): a '*' is inserted ONLY between a
 * value-ending token (number, π, e, ')') and a constant (π or e) — '2π',
 * 'πe', '(2+3)π' are legal. Every other adjacency of value tokens
 * ('2(3)', '2 3', '2sin(3)', 'sin(2)cos(3)', 'e5') stays an error.
 *
 * Identifier runs (issue #58 review MF-B): a run is matched against the
 * function table and the constant 'e' first; an unknown run starting with
 * 'e' splits off the single-character constant — 'ee' = e·e, 'eee' = e³ —
 * while runs not starting with 'e' ('le', 'x', 'xp', 'pi') are errors.
 *
 * Scientific-notation pattern (issue #58 review SH-3): a number IMMEDIATELY
 * followed by 'e' and then an optional sign and a digit ('1e-5', '1e+5',
 * '2e-3', '1e5', '1e- 5') is 'Error' — such input is meant as scientific
 * notation and must never be silently re-read as e-constant arithmetic. An
 * 'e' at end of input or followed by an operator/')'/constant is the normal
 * constant ('1e' = 1·e, '2e' = 2·e are legal).
 *
 * Function calls (issue #58 review MF-A): a function's parentheses must
 * contain at least one value token — 'sin()', '2sin()', 'sin(2)cos()' are
 * 'Error'; a function may never consume the operand in front of its '('.
 *
 * Domain guards: log/ln of x <= 0, sqrt of a negative radicand (guard
 * semantics shared with calculator.ts's sqrtOp) and tan at a singularity
 * (|cos(x)| < 1e-14, so tan(90°) is 'Error' and not ~1.6e16) all return
 * 'Error'. In 'deg' mode the argument is reduced by its period FIRST (tan:
 * mod 180, sin/cos: mod 360) before the degree→radian conversion, so large
 * near-singular angles like tan(90*100001°) stay 'Error' (SH-2). Results
 * are normalised: a rounding residue of -0 becomes +0 (SH-1).
 *
 * Returns 'Error' for malformed input, division by zero, domain errors, or
 * any result that is not a finite number (including rounding overflow such
 * as 10^297).
 */

import { sqrtOp, type CalcResult } from './calculator';

export type AngleMode = 'deg' | 'rad';

type FuncName = 'sin' | 'cos' | 'tan' | 'log' | 'ln' | 'sqrt';

const FUNCTIONS = new Set<string>(['sin', 'cos', 'tan', 'log', 'ln', 'sqrt']);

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
  | { kind: 'const'; value: number }
  | { kind: 'func'; name: FuncName }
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

/** True when a token can END a value (may sit left of an implicit '*'). */
function endsValue(t: Token): boolean {
  return (
    t.kind === 'num' ||
    t.kind === 'const' ||
    (t.kind === 'paren' && !t.open)
  );
}

/**
 * Insert implicit multiplication (issue #58 decision 3, minimal set): a '*'
 * is inserted ONLY when a value-ending token (number, π, e, ')') is directly
 * followed by a constant (π or e) — '2π', 'πe', '(2+3)π' are legal. Every
 * other value adjacency ('2(3)', '2 3', '2sin(3)', 'sin(2)cos(3)', 'e5',
 * '1e5', ...) is left unmodified and rejected downstream by evalRPN's
 * balance check, so scientific notation stays unsupported.
 */
function insertImplicitMultiplication(tokens: Token[]): Token[] {
  const out: Token[] = [];
  for (const t of tokens) {
    const prev = out[out.length - 1];
    if (prev !== undefined && endsValue(prev) && t.kind === 'const') {
      out.push({ kind: 'op', value: '*' });
    }
    out.push(t);
  }
  return out;
}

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
      // SH-3: reject the scientific-notation PATTERN. A number immediately
      // followed by 'e' and then [+-]? (whitespace)* digit ('1e-5', '1e+5',
      // '2e-3', '1e5', '1e- 5') is meant as scientific notation and must be
      // 'Error' — never silently re-read as e-constant arithmetic. An 'e'
      // at end of input or followed by an operator/')'/constant/letter-run
      // start is the normal constant ('1e' = 1·e, '2e' = 2·e).
      if (chars[i] === 'e') {
        let j = i + 1;
        if (chars[j] === '+' || chars[j] === '-') j++;
        while (chars[j] !== undefined && /\s/.test(chars[j])) j++;
        if (
          chars[j] !== undefined &&
          chars[j] >= '0' &&
          chars[j] <= '9'
        ) {
          return [];
        }
      }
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
        // operand is the next token (a number, a constant, a function call
        // or an opening paren); chained signs such as '--5' are legal. A
        // unary sign must actually be followed by an operand start: skip any
        // further signs/whitespace and require the next meaningful character
        // to be a digit, '.', '(', 'π' or a letter. Otherwise the input is
        // malformed (issue #63) — e.g. '2^(-)3' would otherwise emit an
        // operand-less unary that later steals a neighbouring operand's
        // value at eval time instead of returning 'Error'.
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
          ((next >= '0' && next <= '9') ||
            next === '.' ||
            next === '(' ||
            next === 'π' ||
            ((next >= 'a' && next <= 'z') || (next >= 'A' && next <= 'Z')));
        if (!hasOperandStart) return [];
        tokens.push({ kind: 'unary', value: c });
        i++;
        continue;
      }

      tokens.push({ kind: 'op', value: c as '+' | '-' | '*' | '/' | '^' });
      i++;
      continue;
    }

    if (c === 'π') {
      // Constant π (U+03C0). 'pi' as an ASCII identifier is deliberately
      // NOT accepted (issue #58 decision 2).
      tokens.push({ kind: 'const', value: Math.PI });
      i++;
      continue;
    }

    // Identifier (issue #58): an ASCII letter run is matched against the
    // function table and the constant 'e'. Any unknown identifier ('x',
    // 'pi', 'foo', ...) makes the whole input malformed.
    if ((c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z')) {
      let raw = '';
      while (
        chars[i] &&
        ((chars[i] >= 'a' && chars[i] <= 'z') ||
          (chars[i] >= 'A' && chars[i] <= 'Z'))
      ) {
        raw += chars[i];
        i++;
      }
      if (FUNCTIONS.has(raw)) {
        // A function name must be followed IMMEDIATELY by '(' (decision 1):
        // 'sin(3)' is legal; 'sinx' (a longer identifier run), 'sin 30'
        // and a bare 'sin' are not.
        if (chars[i] !== '(') return [];
        tokens.push({ kind: 'func', name: raw as FuncName });
        continue;
      }
      if (raw === 'e') {
        tokens.push({ kind: 'const', value: Math.E });
        continue;
      }
      // MF-B: an unknown run that STARTS with 'e' is not necessarily an
      // error — peel off the single-character constant 'e' and rescan the
      // remainder, so 'ee' = e·e and 'eee' = e·e·e (decision 3: left ∈
      // {number, π, e, ')'} adjacent to right ∈ {π, e} gets an implicit
      // '*'; the #59 UI can produce unspaced 'ee'). 'exp' → e + 'xp'
      // (unknown), 'el' → e + 'l' (unknown); runs not starting with 'e'
      // ('le', 'x', 'pi') stay errors.
      if (raw.length > 1 && raw[0] === 'e') {
        tokens.push({ kind: 'const', value: Math.E });
        i -= raw.length - 1; // rescan the rest of the run
        continue;
      }
      return []; // unknown identifier
    }

    return []; // any other character ('%', etc.) is not in the grammar
  }

  return tokens;
}

/** Convert tokens to Reverse Polish Notation. Returns null if malformed. */
function toRPN(tokens: Token[]): Token[] | null {
  const output: Token[] = [];
  const ops: Token[] = [];
  // One entry per open paren (parallel to the paren tokens on `ops`):
  // isFunc marks a paren that belongs to a function call, hasValue marks
  // that at least one value token (number/constant) has been seen inside
  // this group — directly or via a nested group (review MF-A).
  const parenStack: { isFunc: boolean; hasValue: boolean }[] = [];

  for (const t of tokens) {
    if (t.kind === 'num' || t.kind === 'const') {
      output.push(t);
      if (parenStack.length > 0) {
        parenStack[parenStack.length - 1].hasValue = true;
      }
      continue;
    }

    if (t.kind === 'func') {
      // Functions sit on the operator stack until their ')' releases them
      // (see the closing-paren branch below). They are never popped by a
      // binary operator.
      ops.push(t);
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
        // A '(' whose token below it on the stack is a func token is that
        // function's argument list (the tokenizer guarantees a function
        // name is IMMEDIATELY followed by '(').
        const isFunc =
          ops.length > 0 && ops[ops.length - 1].kind === 'func';
        parenStack.push({ isFunc, hasValue: false });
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
      const level = parenStack.pop();
      if (!found) return null; // no matching '('
      // MF-A: a function's argument list must contain at least one value
      // token. An empty 'func(...)' must be 'Error' — otherwise the
      // function would steal the operand sitting in front of its '(' at
      // eval time ('2sin()' used to evaluate to sin(2)). Bare empty
      // groups ('2()', '()2') keep their historical SCI-0 behaviour and
      // are NOT checked here.
      if (level !== undefined && level.isFunc && !level.hasValue) {
        return null;
      }
      // A value inside this group also counts for the group that contains
      // it, so 'sin((2+3))' and 'sin(cos(0))' stay legal.
      if (
        level !== undefined &&
        level.hasValue &&
        parenStack.length > 0
      ) {
        parenStack[parenStack.length - 1].hasValue = true;
      }
      // If the matching '(' was opened by a function name, the function
      // token itself is the next thing to release onto the output.
      if (ops.length > 0 && ops[ops.length - 1].kind === 'func') {
        output.push(ops.pop() as Token);
      }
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
      // '(' blocks popping; a pending function never surfaces here (its
      // '(' always sits above it) but is blocked defensively.
      if (top.kind === 'paren' || top.kind === 'func') break;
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

/**
 * Apply a function token to one operand (issue #58). Angle mode converts
 * sin/cos/tan arguments from degrees to radians; log/ln/sqrt ignore it.
 * Domain errors — log/ln of x <= 0, sqrt of a negative radicand, tan at a
 * singularity — return the 'Error' sentinel. sqrt reuses calculator.ts's
 * sqrtOp so the guard semantics stay identical to the √ button.
 */
function applyFunction(
  name: FuncName,
  x: number,
  angleMode: AngleMode,
): CalcResult {
  switch (name) {
    case 'sin':
    case 'cos':
    case 'tan': {
      // SH-2: in deg mode, reduce by the period BEFORE converting to
      // radians (tan: mod 180, sin/cos: mod 360). Without this, huge
      // near-singular inputs like tan(90*100001°) land a few ulps away
      // from the singularity after (x*π)/180 and slip past the |cos|
      // guard. JS % keeps the dividend's sign, which is harmless here:
      // both the guard and the trig functions are symmetric. Rad mode is
      // untouched — V8's trigonometry does its own exact range reduction.
      let deg = x;
      if (angleMode === 'deg') {
        const period = name === 'tan' ? 180 : 360;
        deg = x % period;
      }
      const rad = angleMode === 'deg' ? (deg * Math.PI) / 180 : x;
      if (name === 'tan' && Math.abs(Math.cos(rad)) < 1e-14) {
        // Singularity guard (decision 5): tan(90°) must be 'Error', not
        // the ~1.6e16 garbage value floating-point division produces.
        return 'Error';
      }
      if (name === 'sin') return Math.sin(rad);
      if (name === 'cos') return Math.cos(rad);
      return Math.tan(rad);
    }
    case 'log':
      if (x <= 0) return 'Error';
      return Math.log10(x);
    case 'ln':
      if (x <= 0) return 'Error';
      return Math.log(x);
    case 'sqrt':
      return sqrtOp(x);
  }
}

/** Evaluate a Reverse Polish Notation token list. Returns 'Error' on bad shape. */
function evalRPN(rpn: Token[], angleMode: AngleMode): CalcResult {
  if (rpn.length === 0) return 'Error';

  // Validate the operand/operator shape up front. A binary operator consumes
  // 2 and yields 1 (net -1); a unary sign or a function consumes 1 and
  // yields 1 (net 0); a number or a constant yields 1 (net +1). A valid
  // single-value expression nets to +1. This is also what rejects adjacent
  // value tokens like '2(3)', 'e5' or '1e5' (net +2).
  let balance = 0;
  for (const t of rpn) {
    balance +=
      t.kind === 'num' || t.kind === 'const'
        ? 1
        : t.kind === 'op'
          ? -1
          : 0;
    if (balance < 0) return 'Error'; // more operators than operands so far
  }
  if (balance !== 1) return 'Error'; // did not collapse to a single value

  const stack: number[] = [];
  let depth = 0; // operand-stack depth; fail-fast guard against RPN arity errors
  for (const t of rpn) {
    if (t.kind === 'num' || t.kind === 'const') {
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

    if (t.kind === 'func') {
      // Defensive arity guard (issue #58 decision 1): a function consumes
      // exactly one operand. Through the public API this branch is
      // unreachable — the balance check above runs FIRST, and an empty
      // function argument list ('sin()', '2sin()') is already rejected in
      // toRPN's per-paren value check (review MF-A) — but it keeps
      // evalRPN safe for any hand-built RPN list.
      if (depth < 1) return 'Error';
      const a = stack.pop() as number;
      const r = applyFunction(t.name, a, angleMode);
      if (r === 'Error') return 'Error';
      stack.push(r);
      continue; // net 0: pops 1, pushes 1 — depth unchanged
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
  // SH-1: normalise a -0 residue to +0. Tiny negative results (sin(360°),
  // sin(2π)) round to -0, and -0 fails Object.is/toBe(0) semantics even
  // though String(-0) === '0'.
  return rounded === 0 ? 0 : rounded;
}

/**
 * Parse and evaluate a fully-formed arithmetic expression string.
 * angleMode ('deg' | 'rad', default 'rad') only affects sin/cos/tan.
 * Returns 'Error' for malformed input, division by zero, domain errors
 * (log/ln of x <= 0, sqrt of a negative, tan at a singularity), or a
 * non-finite result.
 */
export function parseExpression(
  input: string,
  angleMode: AngleMode = 'rad',
): CalcResult {
  const tokens = tokenize(input);
  if (tokens.length === 0) return 'Error';
  const rpn = toRPN(insertImplicitMultiplication(tokens));
  if (rpn === null) return 'Error';
  return evalRPN(rpn, angleMode);
}
