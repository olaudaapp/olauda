import { describe, expect, it } from 'vitest';
import { networkInputProblem, surroundingNetwork } from './networkInput';

describe('networkInputProblem', () => {
  it('accepts bare addresses', () => {
    expect(networkInputProblem('203.0.113.7')).toBeNull();
    expect(networkInputProblem(' 2001:db8::1 ')).toBeNull();
    expect(networkInputProblem('::ffff:192.0.2.1')).toBeNull();
  });

  it('accepts networks down to the narrowest allowed prefix', () => {
    expect(networkInputProblem('203.0.113.0/24')).toBeNull();
    expect(networkInputProblem('10.1.0.0/16')).toBeNull();
    expect(networkInputProblem('2001:db8::/32')).toBeNull();
    expect(networkInputProblem('2001:db8::1/128')).toBeNull();
  });

  it('refuses networks wider than a block may cover', () => {
    expect(networkInputProblem('10.0.0.0/8')).toBe('too_wide');
    expect(networkInputProblem('2001::/16')).toBe('too_wide');
  });

  it('refuses what is no address or network', () => {
    for (const raw of [
      '',
      'example.com',
      '256.1.1.1',
      '1.2.3',
      '01.2.3.4',
      '1.2.3.4/33',
      '1.2.3.4/',
      '1.2.3.4/x',
      '1.2.3.4/24/8',
      '2001:db8::/129',
      '2001:db8:::1',
    ]) {
      expect(networkInputProblem(raw), raw).toBe('invalid');
    }
  });
});

describe('surroundingNetwork', () => {
  it('widens a single IPv4 address to its /24', () => {
    expect(surroundingNetwork('102.89.34.77')).toBe('102.89.34.0/24');
    expect(surroundingNetwork(' 102.89.34.77/32 ')).toBe('102.89.34.0/24');
  });

  it('leaves networks, IPv6 and what is no address alone', () => {
    expect(surroundingNetwork('102.89.34.0/24')).toBeNull();
    expect(surroundingNetwork('2001:db8::1')).toBeNull();
    expect(surroundingNetwork('example.com')).toBeNull();
  });
});
