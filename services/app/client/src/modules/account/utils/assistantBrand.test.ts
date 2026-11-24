import { describe, expect, it } from 'vitest';
import { assistantBrand } from './assistantBrand';

describe('assistantBrand', () => {
  it('matches known web hosts and their subdomains', () => {
    expect(assistantBrand({ name: 'Claude', redirectHost: 'claude.ai' })).toBe(
      'claude',
    );
    expect(
      assistantBrand({ name: 'Claude', redirectHost: 'api.claude.ai' }),
    ).toBe('claude');
    expect(
      assistantBrand({ name: 'ChatGPT', redirectHost: 'chatgpt.com' }),
    ).toBe('openai');
    expect(
      assistantBrand({ name: 'Le Chat', redirectHost: 'chat.mistral.ai' }),
    ).toBe('mistral');
    expect(
      assistantBrand({
        name: 'Cursor Cloud',
        redirectHost: 'www.cursor.com',
      }),
    ).toBe('cursor');
    expect(
      assistantBrand({
        name: 'Copilot',
        redirectHost: 'copilot.microsoft.com',
      }),
    ).toBe('copilot');
  });

  it('matches known custom app schemes', () => {
    expect(assistantBrand({ name: 'Cursor', redirectHost: 'cursor:' })).toBe(
      'cursor',
    );
    expect(assistantBrand({ name: 'VS Code', redirectHost: 'vscode:' })).toBe(
      'vscode',
    );
    expect(
      assistantBrand({
        name: 'VS Code Insiders',
        redirectHost: 'vscode-insiders:',
      }),
    ).toBe('vscode');
    expect(assistantBrand({ name: 'Raycast', redirectHost: 'raycast:' })).toBe(
      'raycast',
    );
  });

  it('matches local assistants on loopback redirects by name', () => {
    expect(
      assistantBrand({ name: 'Claude Code', redirectHost: '127.0.0.1' }),
    ).toBe('claude');
    expect(
      assistantBrand({ name: 'OpenAI Codex', redirectHost: 'localhost' }),
    ).toBe('openai');
    expect(assistantBrand({ name: 'Gemini CLI', redirectHost: '[::1]' })).toBe(
      'gemini',
    );
    expect(
      assistantBrand({ name: 'GitHub Copilot', redirectHost: 'localhost' }),
    ).toBe('github-copilot');
    expect(
      assistantBrand({
        name: 'Microsoft Copilot',
        redirectHost: 'localhost',
      }),
    ).toBe('copilot');
    expect(
      assistantBrand({
        name: 'Visual Studio Code',
        redirectHost: '127.0.0.1',
      }),
    ).toBe('vscode');
    expect(
      assistantBrand({ name: 'Antigravity', redirectHost: 'localhost' }),
    ).toBe('antigravity');
  });

  it('does not trust the self-declared name for unknown web hosts', () => {
    expect(
      assistantBrand({ name: 'Claude', redirectHost: 'evil.example' }),
    ).toBeNull();
    expect(
      assistantBrand({ name: 'Claude', redirectHost: 'notclaude.ai' }),
    ).toBeNull();
    expect(
      assistantBrand({ name: 'ChatGPT', redirectHost: 'evil-chatgpt.com' }),
    ).toBeNull();
  });

  it('returns null for unknown local assistants and partial word overlaps', () => {
    expect(
      assistantBrand({ name: 'MCP Inspector', redirectHost: '127.0.0.1' }),
    ).toBeNull();
    expect(
      assistantBrand({
        name: 'Personalized Agent',
        redirectHost: 'localhost',
      }),
    ).toBeNull();
    expect(
      assistantBrand({ name: 'Poetry Helper', redirectHost: 'localhost' }),
    ).toBeNull();
  });
});
