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
  // guards — tokenize rejects the character 'e' (outside the grammar) first.
  // These two cases cover the real paths instead.
  it('rejects characters outside the grammar: 1e308*10 (the e)', () => {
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