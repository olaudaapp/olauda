import { describe, expect, it } from 'vitest';
import { assistantBrand } from './assistantBrand';

describe('assistantBrand', () => {
  it('knows an assistant by its own site', () => {
    expect(assistantBrand('claude.ai')).toBe('claude');
    expect(assistantBrand('chat.mistral.ai')).toBe('mistral');
  });

  it('gives no logo to a host that only looks like one', () => {
    expect(assistantBrand('claude.ai.example.com')).toBeNull();
    expect(assistantBrand('notclaude.ai')).toBeNull();
  });

  it('gives no logo to apps and local addresses, which anyone can claim', () => {
    expect(assistantBrand('claude')).toBeNull();
    expect(assistantBrand('localhost')).toBeNull();
  });
});
