import { describe, it, expect } from 'vitest';
import { parseExpression } from '../../src/lib/expression';

// Behavioural contract for the expression parser (shunting-yard).
// These mirror the cases that a user is likely to type in expression mode.

describe('parseExpression()', () => {
  it('evaluates a simple addition (2+3=5)', () => {
    expect(parseExpression('2+3')).toBe(5);
  });

  it('respects operator precedence (2+3*4=14)', () => {
    expect(parseExpression('2+3*4')).toBe(14);
  });

  it('respects parentheses over precedence ((2+3)*4=20)', () => {
    expect(parseExpression('(2+3)*4')).toBe(20);
  });

  it('the spec.md motivating case: 2 + 3 * (4 - 5) = -1', () => {
    expect(parseExpression('2 + 3 * (4 - 5)')).toBe(-1);
  });

  it('handles nested parentheses', () => {
    expect(parseExpression('((2+3)*(4-1))')).toBe(15);
  });

  it('divides correctly', () => {
    expect(parseExpression('10/2')).toBe(5);
  });

  it('returns Error on division by zero anywhere in the expression', () => {
    expect(parseExpression('5/(3-3)')).toBe('Error');
  });

  it('handles a leading unary minus (-5+3=-2)', () => {
    expect(parseExpression('-5+3')).toBe(-2);
  });

  it('handles a unary minus before a grouped expression (- (2+3) = -5)', () => {
    expect(parseExpression('-(2+3)')).toBe(-5);
  });

  it('handles a unary minus multiplying a paren', () => {
    expect(parseExpression('2 * -3')).toBe(-6);
  });

  it('trims floating point noise (0.1+0.2=0.3)', () => {
    expect(parseExpression('0.1+0.2')).toBe(0.3);
  });

  it('handles whitespace anywhere', () => {
    expect(parseExpression('  10  /  4  ')).toBe(2.5);
  });

  it('returns Error on empty input', () => {
    expect(parseExpression('')).toBe('Error');
  });

  it('returns Error on a dangling operator (2+)', () => {
    expect(parseExpression('2+')).toBe('Error');
  });

  it('returns Error on mismatched parentheses (2+3))', () => {
    expect(parseExpression('2+3)')).toBe('Error');
  });

  it('returns Error on two operators in a row (2 ** 3)', () => {
    expect(parseExpression('2**3')).toBe('Error');
  });

  it('rejects characters not in the grammar (letters)', () => {
    expect(parseExpression('2+a')).toBe('Error');
  });

  it('rejects a lone decimal-point count of multiple dots (1.2.3)', () => {
    expect(parseExpression('1.2.3')).toBe('Error');
  });
});

// ---------------------------------------------------------------------------
// issue #63: parser hardening — power operator, unary signs, whitespace,
// finiteness guards. Each block below locks a previously-verified defect.
// ---------------------------------------------------------------------------

describe('parseExpression() — power operator (^)', () => {
  it('computes 2^3=8', () => {
    expect(parseExpression('2^3')).toBe(8);
  });

  it('is right-associative: 2^3^2=512', () => {
    expect(parseExpression('2^3^2')).toBe(512);
  });

  it('binds tighter than *: 2*3^2=18', () => {
    expect(parseExpression('2*3^2')).toBe(18);
  });

  it('unary minus on the LHS binds looser than ^: -5^2=-25', () => {
    expect(parseExpression('-5^2')).toBe(-25);
  });

  it('parentheses keep the unary inside the base: (-5)^2=25', () => {
    expect(parseExpression('(-5)^2')).toBe(25);
  });

  it('unary minus as exponent works: 2^-3=0.125', () => {
    expect(parseExpression('2^-3')).toBe(0.125);
  });

  it('unary minus exponent with decimal base: 10^-2=0.01', () => {
    expect(parseExpression('10^-2')).toBe(0.01);
  });

  it('chained power with unary exponent: 2^3^-1=2^(3^-1)≈1.259921049895', () => {
    expect(parseExpression('2^3^-1')).toBe(1.259921049895);
  });

  it('fractional power of a negative base is Error: (-2)^0.5', () => {
    expect(parseExpression('(-2)^0.5')).toBe('Error');
  });

  it('zero to a negative power is Error: 0^-1', () => {
    expect(parseExpression('0^-1')).toBe('Error');
  });

  it('keeps JS semantics for 0^0=1', () => {
    expect(parseExpression('0^0')).toBe(1);
  });

  it('returns Error when the rounding step overflows: 10^297', () => {
    // Math.pow(10, 297) is finite, but *1e12 rounding overflows to Infinity.
    expect(parseExpression('10^297')).toBe('Error');
  });

  it('returns Error on a dangling power operator: 2^', () => {
    expect(parseExpression('2^')).toBe('Error');
  });
});

describe('parseExpression() — unary signs', () => {
  it('supports chained unary minus: --5=5', () => {
    expect(parseExpression('--5')).toBe(5);
  });

  it('supports unary plus: +5=5', () => {
    expect(parseExpression('+5')).toBe(5);
  });

  it('supports unary plus before a group: +(2+3)=5', () => {
    expect(parseExpression('+(2+3)')).toBe(5);
  });

  it('supports unary plus after an operator: 2*+3=6', () => {
    expect(parseExpression('2*+3')).toBe(6);
  });

  it('supports chained unary after an operator: 2*--3=6', () => {
    expect(parseExpression('2*--3')).toBe(6);
  });
});

// ---------------------------------------------------------------------------
// issue #63 must-fix MF-1: an empty-paren unary like '(-)' must NOT steal a
// neighbouring operand's value. Such input is malformed and returns 'Error';
// the legal unary/control group below must keep evaluating correctly.
// ---------------------------------------------------------------------------

describe('parseExpression() — issue #63 MF-1: empty-paren unary is malformed', () => {
  it("rejects '2^(-)3' instead of letting the unary steal the base (was -8)", () => {
    expect(parseExpression('2^(-)3')).toBe('Error');
  });

  it("rejects '2^3^(-)2' instead of returning 512 (the stealth case)", () => {
    expect(parseExpression('2^3^(-)2')).toBe('Error');
  });

  it("rejects '2*(-)3' (was -6)", () => {
    expect(parseExpression('2*(-)3')).toBe('Error');
  });

  it("rejects '2+(-)3' (was 1)", () => {
    expect(parseExpression('2+(-)3')).toBe('Error');
  });

  it("rejects '2-(-)3' (was -5)", () => {
    expect(parseExpression('2-(-)3')).toBe('Error');
  });

  it("rejects '1-(-)2' (was -3)", () => {
    expect(parseExpression('1-(-)2')).toBe('Error');
  });

  it("rejects '2^(+)3' (was 8)", () => {
    expect(parseExpression('2^(+)3')).toBe('Error');
  });

  // Legal control group — the MF-1 guard must not misfire on these.
  it('control: --5=5', () => {
    expect(parseExpression('--5')).toBe(5);
  });

  it('control: +-5=-5', () => {
    expect(parseExpression('+-5')).toBe(-5);
  });

  it('control: -+5=-5', () => {
    expect(parseExpression('-+5')).toBe(-5);
  });

  it('control: ++5=5', () => {
    expect(parseExpression('++5')).toBe(5);
  });

  it('control: 2^(-3)=0.125', () => {
    expect(parseExpression('2^(-3)')).toBe(0.125);
  });

  it('control: (2+-3)=-1', () => {
    expect(parseExpression('(2+-3)')).toBe(-1);
  });

  it('control: (-+3)=-3', () => {
    expect(parseExpression('(-+3)')).toBe(-3);
  });

  it('control: --(3)=3', () => {
    expect(parseExpression('--(3)')).toBe(3);
  });

  it('control: -(3)=-3', () => {
    expect(parseExpression('-(3)')).toBe(-3);
  });

  it('control: 2*--3=6', () => {
    expect(parseExpression('2*--3')).toBe(6);
  });
});

// ---------------------------------------------------------------------------
// issue #63 nice-to-have NH-2: lock the reachable defensive branches that
// previously had no unit coverage.
// ---------------------------------------------------------------------------

describe('parseExpression() — issue #63 NH-2: defensive branches', () => {
  it('unary depth fail-fast: (-)5 is Error', () => {
    expect(parseExpression('(-)5')).toBe('Error');
  });

  it('unary depth fail-fast: (+) is Error', () => {
    expect(parseExpression('(+)')).toBe('Error');
  });

  it('binary depth fail-fast: (2+)3 is Error', () => {
    expect(parseExpression('(2+)3')).toBe('Error');
  });

  it('dangling "(" at drain: (2+3 is Error', () => {
    expect(parseExpression('(2+3')).toBe('Error');
  });

  it('dangling "(" at drain: (() is Error', () => {
    expect(parseExpression('(()')).toBe('Error');
  });
});

describe('parseExpression() — whitespace and finiteness', () => {
  it('skips tabs, not just spaces: \\t2+3=5', () => {
    expect(parseExpression('\t2+3')).toBe(5);
  });

  it('skips newlines: 2+\n3=5', () => {
    expect(parseExpression('2+\n3')).toBe(5);
  });

  // issue #63 NH-1: the old '1e308*10' case never reached the finiteness
  // guards. Since issue #58 'e' IS a known constant, so this input is now
  // rejected a different way: it tokenises to [1, *, e, 308, *, 10] (the
  // implicit '*' before e) which nets +2 operands — evalRPN's balance check
  // returns 'Error'. Scientific notation stays unsupported either way.
  // These two cases cover the real paths instead.
  it('rejects scientific-notation input: 1e308*10 (nets two values)', () => {
    expect(parseExpression('1e308*10')).toBe('Error');
  });

  it('returns Error for a genuinely non-finite result: 9^9^9 overflows to Infinity', () => {
    // 9^(9^9) = 9^387420489 is far beyond Number.MAX_VALUE -> Infinity.
    expect(parseExpression('9^9^9')).toBe('Error');
  });

  it('returns Error when finite*finite multiplication overflows: 10^200*10^200', () => {
    expect(parseExpression('10^200*10^200')).toBe('Error');
  });
});

describe('parseExpression() — B1 precision contract (locked, do not change)', () => {
  it('rounds to 12 decimal places: 0.0000000000001 -> 0', () => {
    // Known, intentional behaviour of the round-to-12 contract (#B1).
    expect(parseExpression('0.0000000000001')).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// issue #58: SCI-1 — function tokens (sin/cos/tan/log/ln/sqrt), constant
// tokens (π/e), angle mode ('deg'/'rad'). Every numeric expectation below
// was computed with a node probe and matches the B1 round-to-12 contract.
// ---------------------------------------------------------------------------

describe('parseExpression() — issue #58: trig functions, default mode is rad', () => {
  it('sin(0)=0', () => {
    expect(parseExpression('sin(0)')).toBe(0);
  });

  it('cos(0)=1', () => {
    expect(parseExpression('cos(0)')).toBe(1);
  });

  it('tan(0)=0', () => {
    expect(parseExpression('tan(0)')).toBe(0);
  });

  it('sin(1)≈0.841470984808 (radian mode)', () => {
    expect(parseExpression('sin(1)')).toBe(0.841470984808);
  });

  it('backward compatibility: no angle-mode argument means radians: sin(30) = sin(30 rad) ≈ -0.988031624093', () => {
    expect(parseExpression('sin(30)')).toBe(-0.988031624093);
  });

  it('function arguments are full expressions and nest: sin(cos(0)) = sin(1)', () => {
    expect(parseExpression('sin(cos(0))')).toBe(0.841470984808);
  });

  it('function argument may be a parenthesised expression: sin((2+3)) = sin(5)', () => {
    expect(parseExpression('sin((2+3))')).toBe(-0.958924274663);
  });
});

describe('parseExpression() — issue #58: angle mode deg', () => {
  it('sin(30°)=0.5', () => {
    expect(parseExpression('sin(30)', 'deg')).toBe(0.5);
  });

  it('cos(60°)=0.5', () => {
    expect(parseExpression('cos(60)', 'deg')).toBe(0.5);
  });

  it('tan(45°)=1', () => {
    expect(parseExpression('tan(45)', 'deg')).toBe(1);
  });

  it('sin(90°)=1', () => {
    expect(parseExpression('sin(90)', 'deg')).toBe(1);
  });

  it('cos(90°)=0 (rounding absorbs the ~6.1e-17 float noise)', () => {
    expect(parseExpression('cos(90)', 'deg')).toBe(0);
  });

  it('sin(180°)=0', () => {
    expect(parseExpression('sin(180)', 'deg')).toBe(0);
  });

  it("tan(90°) is a singularity: |cos(90°)| < 1e-14 → 'Error' (not ~1.6e16)", () => {
    expect(parseExpression('tan(90)', 'deg')).toBe('Error');
  });

  it('log/ln/sqrt are unaffected by angle mode: log(100)=2 in deg mode', () => {
    expect(parseExpression('log(100)', 'deg')).toBe(2);
  });
});

describe('parseExpression() — issue #58: log / ln / sqrt', () => {
  it('log(100)=2 (log is base 10)', () => {
    expect(parseExpression('log(100)')).toBe(2);
  });

  it("log(0) is a domain error: 'Error'", () => {
    expect(parseExpression('log(0)')).toBe('Error');
  });

  it("log(-1) is a domain error: 'Error'", () => {
    expect(parseExpression('log(-1)')).toBe('Error');
  });

  it('ln(e)=1 (ln is the natural log, e is the constant)', () => {
    expect(parseExpression('ln(e)')).toBe(1);
  });

  it("ln(0) is a domain error: 'Error'", () => {
    expect(parseExpression('ln(0)')).toBe('Error');
  });

  it('ln(1)=0', () => {
    expect(parseExpression('ln(1)')).toBe(0);
  });

  it('sqrt(9)=3', () => {
    expect(parseExpression('sqrt(9)')).toBe(3);
  });

  it("sqrt(-1) has no real root: 'Error'", () => {
    expect(parseExpression('sqrt(-1)')).toBe('Error');
  });

  it('sqrt(2)≈1.414213562373', () => {
    expect(parseExpression('sqrt(2)')).toBe(1.414213562373);
  });
});

describe('parseExpression() — issue #58: constants π and e', () => {
  it('π alone = 3.14159265359', () => {
    expect(parseExpression('π')).toBe(3.14159265359);
  });

  it('e alone = 2.718281828459', () => {
    expect(parseExpression('e')).toBe(2.718281828459);
  });

  it('implicit multiplication before a constant: 2π≈6.28318530718', () => {
    expect(parseExpression('2π')).toBe(6.28318530718);
  });

  it('πe = π·e ≈ 8.539734222674', () => {
    expect(parseExpression('πe')).toBe(8.539734222674);
  });

  it('(2+3)π = 5π ≈ 15.707963267949', () => {
    expect(parseExpression('(2+3)π')).toBe(15.707963267949);
  });

  it("'1e' is 1·e = e ≈ 2.718281828459 (no scientific notation, but e is a constant)", () => {
    expect(parseExpression('1e')).toBe(2.718281828459);
  });

  it("'pi' is not accepted as a constant: 'Error'", () => {
    expect(parseExpression('pi')).toBe('Error');
  });
});

describe('parseExpression() — issue #58: malformed function/constant usage', () => {
  it("unknown identifier before '(': foo(2) → 'Error'", () => {
    expect(parseExpression('foo(2)')).toBe('Error');
  });

  it("'sinx' is one unknown identifier, not sin(x): 'Error'", () => {
    expect(parseExpression('sinx')).toBe('Error');
  });

  it("'sin 30' — a function name must be followed immediately by '(': 'Error'", () => {
    expect(parseExpression('sin 30')).toBe('Error');
  });

  it("'sin(3' — dangling '(': 'Error'", () => {
    expect(parseExpression('sin(3')).toBe('Error');
  });

  it("'sin()' — function without an argument: 'Error'", () => {
    expect(parseExpression('sin()')).toBe('Error');
  });

  it("'2sin(3)' — no implicit multiplication before a function: 'Error'", () => {
    expect(parseExpression('2sin(3)')).toBe('Error');
  });

  it("'sin(2)cos(3)' — adjacent functions without an operator: 'Error'", () => {
    expect(parseExpression('sin(2)cos(3)')).toBe('Error');
  });

  it("'πx' — unknown identifier after a constant: 'Error'", () => {
    expect(parseExpression('πx')).toBe('Error');
  });

  it("'e5' — a constant followed by a number has no implicit multiplication: 'Error'", () => {
    expect(parseExpression('e5')).toBe('Error');
  });

  it("'x' — lone unknown identifier: 'Error'", () => {
    expect(parseExpression('x')).toBe('Error');
  });
});

describe('parseExpression() — issue #58 regression locks (SCI-0 contract must survive)', () => {
  it("1/0 = 'Error'", () => {
    expect(parseExpression('1/0')).toBe('Error');
  });

  it("2(3) = 'Error' (no implicit multiplication before a parenthesis)", () => {
    expect(parseExpression('2(3)')).toBe('Error');
  });

  it('-2^-2 = -0.25', () => {
    expect(parseExpression('-2^-2')).toBe(-0.25);
  });

  it('2^-3^2 = 0.001953125', () => {
    expect(parseExpression('2^-3^2')).toBe(0.001953125);
  });

  it("1e5 = 'Error' (scientific notation stays unsupported; #58 decision 4)", () => {
    expect(parseExpression('1e5')).toBe('Error');
  });
});