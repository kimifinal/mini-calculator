import { describe, it, expect } from 'vitest';
import {
  calculate,
  isOperator,
  percentage,
  square,
  sqrtOp,
  reciprocal,
  type Operator,
} from '../../src/lib/calculator';

// The unit suite is the behavioural contract for the arithmetic in
// src/lib/calculator.ts, which is the single source of truth for every layer.

describe('calculate()', () => {
  it('adds two numbers (spec: 5 + 3 = 8)', () => {
    expect(calculate(5, 3, '+')).toBe(8);
  });

  it('subtracts two numbers', () => {
    expect(calculate(10, 4, '-')).toBe(6);
  });

  it('multiplies two numbers', () => {
    expect(calculate(4, 3, '*')).toBe(12);
  });

  it('divides two numbers (spec: 10 / 2 = 5)', () => {
    expect(calculate(10, 2, '/')).toBe(5);
  });

  it('returns "Error" on division by zero (spec: 10 / 0 = Error)', () => {
    expect(calculate(10, 0, '/')).toBe('Error');
  });

  it('rejects an unknown operator with "Error"', () => {
    expect(calculate(5, 3, 'x' as Operator)).toBe('Error');
  });
});

// ---------------------------------------------------------------------------
// issue #63: calculator hardening — power operator and the finite-number
// contract (every public operation returns a finite number or "Error").
// ---------------------------------------------------------------------------

describe('calculate() — power and non-finite guards', () => {
  it('raises to a power (2^3 = 8)', () => {
    expect(calculate(2, 3, '^')).toBe(8);
  });

  it('keeps JS semantics for 0^0 = 1', () => {
    expect(calculate(0, 0, '^')).toBe(1);
  });

  it('returns "Error" when 0^-1 overflows to Infinity', () => {
    expect(calculate(0, -1, '^')).toBe('Error');
  });

  it('returns "Error" when (-2)^0.5 yields NaN', () => {
    expect(calculate(-2, 0.5, '^')).toBe('Error');
  });

  it('returns "Error" when multiplication overflows to Infinity', () => {
    expect(calculate(1e308, 10, '*')).toBe('Error');
  });

  it('returns "Error" when addition overflows to Infinity', () => {
    expect(calculate(1e308, 1e308, '+')).toBe('Error');
  });
});

describe('square()', () => {
  it('squares a number (4 -> 16)', () => {
    expect(square(4)).toBe(16);
  });

  it('handles negatives ((-3) -> 9)', () => {
    expect(square(-3)).toBe(9);
  });

  it('returns "Error" when squaring overflows (1e200 -> Infinity)', () => {
    expect(square(1e200)).toBe('Error');
  });
});

describe('sqrtOp()', () => {
  it('takes a square root (9 -> 3)', () => {
    expect(sqrtOp(9)).toBe(3);
  });

  it('returns "Error" for a negative radicand', () => {
    expect(sqrtOp(-1)).toBe('Error');
  });

  it('returns "Error" for NaN input', () => {
    expect(sqrtOp(NaN)).toBe('Error');
  });
});

describe('reciprocal()', () => {
  it('inverts a number (4 -> 0.25)', () => {
    expect(reciprocal(4)).toBe(0.25);
  });

  it('returns "Error" for zero', () => {
    expect(reciprocal(0)).toBe('Error');
  });

  it('returns "Error" for NaN input', () => {
    expect(reciprocal(NaN)).toBe('Error');
  });
});

describe('percentage()', () => {
  it('returns a fraction of a hundred (50 -> 0.5)', () => {
    expect(percentage(50)).toBe(0.5);
  });

  it('handles 0 (0 -> 0)', () => {
    expect(percentage(0)).toBe(0);
  });

  it('handles decimals (12.5 -> 0.125)', () => {
    expect(percentage(12.5)).toBe(0.125);
  });
});

describe('isOperator()', () => {
  it('recognises the supported operators', () => {
    expect(isOperator('+')).toBe(true);
    expect(isOperator('-')).toBe(true);
    expect(isOperator('*')).toBe(true);
    expect(isOperator('/')).toBe(true);
    expect(isOperator('^')).toBe(true);
  });

  it('rejects non-operators (including "%", which is unary, not binary)', () => {
    expect(isOperator('%')).toBe(false);
    expect(isOperator('x')).toBe(false);
    expect(isOperator('')).toBe(false);
  });
});