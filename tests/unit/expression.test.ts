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

  // issue #63 NH-1 / #58 review SH-3: the old '1e308*10' case never reached
  // the finiteness guards. Since issue #58 'e' IS a known constant, the
  // input used to tokenise to [1, *, e, 308, *, 10] and die in evalRPN's
  // balance check (+2 operands). Since the SH-3 fix it is rejected even
  // earlier, at tokenize time: a number immediately followed by 'e' and a
  // digit ('1e308…') matches the scientific-notation pattern → 'Error'.
  // Scientific notation stays unsupported either way.
  // These two cases cover the real paths instead.
  it('rejects scientific-notation input: 1e308*10 (tokenizer rejects 1e3 pattern)', () => {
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

// ---------------------------------------------------------------------------
// issue #58 review round 2 (fixer pass): MF-A empty-argument functions
// stealing the previous operand, MF-B 'ee' implicit multiplication, SH-1
// negative-zero normalisation, SH-2 large-degree singularity bypass,
// SH-3 scientific-notation pattern rejection, plus test-gap backfill
// (SH-4 / Qwen-N2 / Qwen-N3). Every numeric expectation below was re-
// probed against the fixed parser with a node probe.
// ---------------------------------------------------------------------------

describe('parseExpression() — issue #58 review MF-A: empty function args are Error', () => {
  it("rejects '2sin()' (used to steal the 2 → sin(2))", () => {
    expect(parseExpression('2sin()')).toBe('Error');
  });

  it("rejects '2cos()' (used to steal the 2)", () => {
    expect(parseExpression('2cos()')).toBe('Error');
  });

  it("rejects '2tan()' (used to steal the 2)", () => {
    expect(parseExpression('2tan()')).toBe('Error');
  });

  it("rejects '2log()' (used to steal the 2)", () => {
    expect(parseExpression('2log()')).toBe('Error');
  });

  it("rejects '2ln()' (used to steal the 2)", () => {
    expect(parseExpression('2ln()')).toBe('Error');
  });

  it("rejects '9sqrt()' (used to steal the 9 → 3)", () => {
    expect(parseExpression('9sqrt()')).toBe('Error');
  });

  it("rejects '2+3sin()' (used to steal the 3)", () => {
    expect(parseExpression('2+3sin()')).toBe('Error');
  });

  it("rejects '2sin()+3' (empty args must not evaluate)", () => {
    expect(parseExpression('2sin()+3')).toBe('Error');
  });

  it("rejects '(2+3)sqrt()' (used to steal the group → sqrt(5))", () => {
    expect(parseExpression('(2+3)sqrt()')).toBe('Error');
  });

  it("rejects 'πsin()' (used to steal π → 0)", () => {
    expect(parseExpression('πsin()')).toBe('Error');
  });

  it("rejects 'e sin()' (used to steal e)", () => {
    expect(parseExpression('e sin()')).toBe('Error');
  });

  it("rejects 'sin(2)cos()' (trailing empty-arg function steals sin(2))", () => {
    expect(parseExpression('sin(2)cos()')).toBe('Error');
  });

  it("rejects 'sin(0)cos()' (trailing empty-arg function steals sin(0))", () => {
    expect(parseExpression('sin(0)cos()')).toBe('Error');
  });

  it("rejects nested 'sin(2cos())' (inner empty-arg function)", () => {
    expect(parseExpression('sin(2cos())')).toBe('Error');
  });

  it("rejects '2sin( )' (space-only argument list)", () => {
    expect(parseExpression('2sin( )')).toBe('Error');
  });

  it("rejects '2sin(\\t)' (tab-only argument list)", () => {
    expect(parseExpression('2sin(\t)')).toBe('Error');
  });

  it("rejects '2^3sin()' (used to steal the 3)", () => {
    expect(parseExpression('2^3sin()')).toBe('Error');
  });

  it("rejects '2 sin()' (spaced form)", () => {
    expect(parseExpression('2 sin()')).toBe('Error');
  });

  it("rejects 'sin()2' (empty args followed by a value)", () => {
    expect(parseExpression('sin()2')).toBe('Error');
  });

  it("rejects 'sin()cos(2)' (empty-arg function before another call)", () => {
    expect(parseExpression('sin()cos(2)')).toBe('Error');
  });

  // Legal control group — the MF-A guard must not misfire on these.
  it('control: sin(0)=0', () => {
    expect(parseExpression('sin(0)')).toBe(0);
  });

  it('control: sin( 2 )=0.909297426826 (spaces around the argument)', () => {
    expect(parseExpression('sin( 2 )')).toBe(0.909297426826);
  });

  it('control: sin((2+3))=sin(5)=-0.958924274663 (nested group counts as a value)', () => {
    expect(parseExpression('sin((2+3))')).toBe(-0.958924274663);
  });

  it('control: sin(2π)=+0 (SH-1 normalised; argument is present)', () => {
    expect(Object.is(parseExpression('sin(2π)'), 0)).toBe(true);
  });

  it('control: sin(cos(0))=sin(1)=0.841470984808', () => {
    expect(parseExpression('sin(cos(0))')).toBe(0.841470984808);
  });

  it('control: sqrt(π)=1.772453850906', () => {
    expect(parseExpression('sqrt(π)')).toBe(1.772453850906);
  });
});

describe('parseExpression() — issue #58 review MF-B: ee splits into e·e', () => {
  it("'ee' = e·e = 7.389056098931 (was 'Error' — greedy identifier run)", () => {
    expect(parseExpression('ee')).toBe(7.389056098931);
  });

  it("'eee' = e³ = 20.085536923188 (round12 of Math.exp(3))", () => {
    expect(parseExpression('eee')).toBe(20.085536923188);
  });

  it("'exp(2)' is still Error: e + unknown run 'xp'", () => {
    expect(parseExpression('exp(2)')).toBe('Error');
  });

  it("'esin(2)' is still Error: e adjacent to a function has no implicit *", () => {
    expect(parseExpression('esin(2)')).toBe('Error');
  });

  it("'el' is Error: e + unknown run 'l'", () => {
    expect(parseExpression('el')).toBe('Error');
  });

  it("'le' is Error: run does not start with 'e'", () => {
    expect(parseExpression('le')).toBe('Error');
  });

  it("'e5' is Error: constant followed by a number", () => {
    expect(parseExpression('e5')).toBe('Error');
  });

  // Control group — the split must not change these.
  it('control: e e = 7.389056098931 (spaced form unchanged)', () => {
    expect(parseExpression('e e')).toBe(7.389056098931);
  });

  it('control: ππ = 9.869604401089', () => {
    expect(parseExpression('ππ')).toBe(9.869604401089);
  });

  it('control: eπ = 8.539734222674', () => {
    expect(parseExpression('eπ')).toBe(8.539734222674);
  });

  it('control: 2e = 5.436563656918', () => {
    expect(parseExpression('2e')).toBe(5.436563656918);
  });
});

describe('parseExpression() — issue #58 review SH-1: -0 is normalised to +0', () => {
  it("sin(360, deg) is exactly +0 (Object.is; was -0)", () => {
    expect(Object.is(parseExpression('sin(360)', 'deg'), 0)).toBe(true);
  });

  it('sin(2π) is exactly +0 (Object.is; was -0)', () => {
    expect(Object.is(parseExpression('sin(2π)'), 0)).toBe(true);
  });

  it("B1 lock survives: '0.0000000000001' rounds to +0", () => {
    expect(Object.is(parseExpression('0.0000000000001'), 0)).toBe(true);
  });
});

describe('parseExpression() — issue #58 review SH-2: deg period reduction before rad conversion', () => {
  it("large near-singular tan is still Error: tan(90*100001, deg)", () => {
    expect(parseExpression('tan(90*100001)', 'deg')).toBe('Error');
  });

  it("even larger near-singular tan is still Error: tan(90*10000001, deg)", () => {
    expect(parseExpression('tan(90*10000001)', 'deg')).toBe('Error');
  });

  it("tan(90, deg) = Error", () => {
    expect(parseExpression('tan(90)', 'deg')).toBe('Error');
  });

  it("tan(270, deg) = Error", () => {
    expect(parseExpression('tan(270)', 'deg')).toBe('Error');
  });

  it("tan(-90, deg) = Error (negative side too)", () => {
    expect(parseExpression('tan(-90)', 'deg')).toBe('Error');
  });

  it('tan(45, deg) = 1', () => {
    expect(parseExpression('tan(45)', 'deg')).toBe(1);
  });

  it('tan(180, deg) = 0', () => {
    expect(parseExpression('tan(180)', 'deg')).toBe(0);
  });

  it('sin(360, deg) = 0', () => {
    expect(parseExpression('sin(360)', 'deg')).toBe(0);
  });

  it('sin(450, deg) = 1', () => {
    expect(parseExpression('sin(450)', 'deg')).toBe(1);
  });

  it('sin(30, deg) = 0.5 exactly (period reduction must not perturb small angles)', () => {
    expect(parseExpression('sin(30)', 'deg')).toBe(0.5);
  });

  it('cos(270, deg) = 0', () => {
    expect(parseExpression('cos(270)', 'deg')).toBe(0);
  });

  it('cos(90, deg) = 0', () => {
    expect(parseExpression('cos(90)', 'deg')).toBe(0);
  });

  it('sin(180, deg) = 0', () => {
    expect(parseExpression('sin(180)', 'deg')).toBe(0);
  });

  // Rad mode is untouched — V8 trig does its own exact range reduction.
  it("rad unchanged: tan(π/2) = Error", () => {
    expect(parseExpression('tan(π/2)')).toBe('Error');
  });

  it('rad unchanged: sin(π) = 0', () => {
    expect(parseExpression('sin(π)')).toBe(0);
  });

  it("rad unchanged: tan(3*π/2) = Error", () => {
    expect(parseExpression('tan(3*π/2)')).toBe('Error');
  });

  it('non-trig ignores the mode in deg: log(100, deg) = 2', () => {
    expect(parseExpression('log(100)', 'deg')).toBe(2);
  });

  it('non-trig ignores the mode in deg: sqrt(9, deg) = 3', () => {
    expect(parseExpression('sqrt(9)', 'deg')).toBe(3);
  });
});

describe('parseExpression() — issue #58 review SH-3: scientific-notation pattern is Error', () => {
  it("'1e-5' = Error (was silently e-5 = -2.281718171541)", () => {
    expect(parseExpression('1e-5')).toBe('Error');
  });

  it("'1e+5' = Error", () => {
    expect(parseExpression('1e+5')).toBe('Error');
  });

  it("'2e-3' = Error (was silently 2·e−3)", () => {
    expect(parseExpression('2e-3')).toBe('Error');
  });

  it("'1e- 5' = Error (whitespace between sign and digits still rejected)", () => {
    expect(parseExpression('1e- 5')).toBe('Error');
  });

  it("'1e5' = Error (locked)", () => {
    expect(parseExpression('1e5')).toBe('Error');
  });

  it("'log(1e+2)' = Error (pattern inside a function argument)", () => {
    expect(parseExpression('log(1e+2)')).toBe('Error');
  });

  it("'tan(90-1e-12, deg)' = Error (whole expression rejected)", () => {
    expect(parseExpression('tan(90-1e-12)', 'deg')).toBe('Error');
  });

  // Legal controls — 'e' NOT in scientific-notation position stays a constant.
  it("'1e' = 1·e = 2.718281828459 (e at end of input)", () => {
    expect(parseExpression('1e')).toBe(2.718281828459);
  });

  it("'2e' = 5.436563656918", () => {
    expect(parseExpression('2e')).toBe(5.436563656918);
  });

  it("'2*e-3' = 2.436563656918 (explicit * separates number from e)", () => {
    expect(parseExpression('2*e-3')).toBe(2.436563656918);
  });

  it("'e-3' = -0.281718171541 (no preceding number → legal)", () => {
    expect(parseExpression('e-3')).toBe(-0.281718171541);
  });

  it("'2eπ' = 2·e·π = 17.079468445347 (e followed by constant, not digit)", () => {
    expect(parseExpression('2eπ')).toBe(17.079468445347);
  });

  it("'πe' = 8.539734222674 unchanged", () => {
    expect(parseExpression('πe')).toBe(8.539734222674);
  });
});

describe('parseExpression() — issue #58 review SH-4: function-stack ) release path', () => {
  it('sin(2)+3 = 3.909297426826 (func released by ) then binary +)', () => {
    expect(parseExpression('sin(2)+3')).toBe(3.909297426826);
  });

  it('-sin(30) = 0.988031624093 (unary before a function call)', () => {
    expect(parseExpression('-sin(30)')).toBe(0.988031624093);
  });

  it('2^-sin(30) = 1.983476939114 (unary exponent on a function call)', () => {
    expect(parseExpression('2^-sin(30)')).toBe(1.983476939114);
  });

  it('sin(30)^2+cos(30)^2 = 1 in rad (Pythagorean identity, probed)', () => {
    expect(parseExpression('sin(30)^2+cos(30)^2')).toBe(1);
  });
});

describe('parseExpression() — issue #58 review SH-4: implicit-multiplication left-token shapes', () => {
  it('eπ = 8.539734222674 (constant left)', () => {
    expect(parseExpression('eπ')).toBe(8.539734222674);
  });

  it('ππ = 9.869604401089 (constant left)', () => {
    expect(parseExpression('ππ')).toBe(9.869604401089);
  });

  it('sin(2)π = 2.856642116044 (closing-paren left)', () => {
    expect(parseExpression('sin(2)π')).toBe(2.856642116044);
  });

  it('(2+3)e = 13.591409142295 (group left)', () => {
    expect(parseExpression('(2+3)e')).toBe(13.591409142295);
  });

  it('sin(2)e = 2.471726672005 (function-call left)', () => {
    expect(parseExpression('sin(2)e')).toBe(2.471726672005);
  });

  // Negative forms — value-to-value adjacency without a constant on the right.
  it("'π2' = Error", () => {
    expect(parseExpression('π2')).toBe('Error');
  });

  it("'2π3' = Error", () => {
    expect(parseExpression('2π3')).toBe('Error');
  });

  it("'2π(3)' = Error", () => {
    expect(parseExpression('2π(3)')).toBe('Error');
  });

  it("'sin(2)(3)' = Error", () => {
    expect(parseExpression('sin(2)(3)')).toBe('Error');
  });
});

describe('parseExpression() — issue #58 review SH-4/Qwen-N3: deg nesting and explicit rad', () => {
  it("sin(cos(90), deg) = 0 (cos(90°)=0 → sin(0))", () => {
    expect(parseExpression('sin(cos(90))', 'deg')).toBe(0);
  });

  it('sin(sin(30), deg) = 0.008726535498 (deg applied at every level, probed)', () => {
    expect(parseExpression('sin(sin(30))', 'deg')).toBe(0.008726535498);
  });

  it("explicit 'rad' behaves like the default: sin(30, rad) = -0.988031624093", () => {
    expect(parseExpression('sin(30)', 'rad')).toBe(-0.988031624093);
  });

  it("explicit mode does not affect arithmetic: 2+3 = 5 in rad and deg", () => {
    expect(parseExpression('2+3', 'rad')).toBe(5);
    expect(parseExpression('2+3', 'deg')).toBe(5);
  });

  it("ln ignores deg: ln(e^2, deg) = 2", () => {
    expect(parseExpression('ln(e^2)', 'deg')).toBe(2);
  });

  it("sqrt ignores deg: sqrt(π, deg) = 1.772453850906", () => {
    expect(parseExpression('sqrt(π)', 'deg')).toBe(1.772453850906);
  });

  it('Qwen-N3: sin(cos(0), deg) = sin(1°) = 0.017452406437', () => {
    expect(parseExpression('sin(cos(0))', 'deg')).toBe(0.017452406437);
  });
});

describe('parseExpression() — Qwen-N2: unary before constants (hasOperandStart branches)', () => {
  it('-π = -3.14159265359', () => {
    expect(parseExpression('-π')).toBe(-3.14159265359);
  });

  it('2*-π = -6.28318530718', () => {
    expect(parseExpression('2*-π')).toBe(-6.28318530718);
  });
});