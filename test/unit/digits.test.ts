// digitsOnly formatting helper (FR-038). Synthetic values only.
import { describe, expect, it } from 'vitest';
import { digitsOnly } from '../../src/helpers.ts';

describe('digitsOnly (FR-038)', () => {
  it('FR-038: postal zone with a space -> digits only', () => {
    expect(digitsOnly('123 45')).toBe('12345');
  });

  it('FR-038: account number with dashes and spaces -> digits only', () => {
    expect(digitsOnly('1234-56 78-9')).toBe('123456789');
  });

  it('FR-038: organisation number with a dash -> digits only', () => {
    expect(digitsOnly('000000-0000')).toBe('0000000000');
  });

  it('FR-038: value without spaces or dashes is returned unchanged', () => {
    expect(digitsOnly('5000')).toBe('5000');
  });
});
