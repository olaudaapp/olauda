import type { ConnectedAgentDto } from '@/api/schema';

export type AssistantBrand =
  | 'claude'
  | 'openai'
  | 'gemini'
  | 'antigravity'
  | 'perplexity'
  | 'mistral'
  | 'cursor'
  | 'windsurf'
  | 'vscode'
  | 'github-copilot'
  | 'copilot'
  | 'raycast'
  | 'zed'
  | 'grok'
  | 'deepseek'
  | 'opencode'
  | 'goose'
  | 'cline'
  | 'lmstudio'
  | 'notion'
  | 'poe';

interface BrandMatcher {
  brand: AssistantBrand;
  domains?: readonly string[];
  schemes?: readonly string[];
  namePatterns: readonly RegExp[];
}

// More specific entries (such as GitHub Copilot) come before broader ones
// (such as Copilot) so loopback name matching picks the right one.
const BRAND_MATCHERS: readonly BrandMatcher[] = [
  {
    brand: 'claude',
    domains: ['claude.ai', 'claude.com', 'anthropic.com'],
    schemes: ['claude:'],
    namePatterns: [/\bclaude\b/i, /\banthropic\b/i],
  },
  {
    brand: 'openai',
    domains: ['chatgpt.com', 'openai.com'],
    schemes: ['chatgpt:', 'openai:', 'codex:'],
    namePatterns: [/\bchatgpt\b/i, /\bopenai\b/i, /\bcodex\b/i],
  },
  {
    brand: 'gemini',
    domains: ['gemini.google.com', 'aistudio.google.com'],
    schemes: ['gemini:'],
    namePatterns: [/\bgemini\b/i],
  },
  {
    brand: 'antigravity',
    domains: ['antigravity.google'],
    schemes: ['antigravity:'],
    namePatterns: [/\bantigravity\b/i],
  },
  {
    brand: 'perplexity',
    domains: ['perplexity.ai'],
    schemes: ['perplexity:'],
    namePatterns: [/\bperplexity\b/i],
  },
  {
    brand: 'mistral',
    domains: ['mistral.ai'],
    schemes: ['mistral:'],
    namePatterns: [/\bmistral\b/i, /\ble chat\b/i],
  },
  {
    brand: 'cursor',
    domains: ['cursor.com', 'cursor.sh'],
    schemes: ['cursor:'],
    namePatterns: [/\bcursor\b/i],
  },
  {
    brand: 'windsurf',
    domains: ['windsurf.com', 'codeium.com'],
    schemes: ['windsurf:'],
    namePatterns: [/\bwindsurf\b/i, /\bcodeium\b/i],
  },
  {
    brand: 'vscode',
    domains: ['vscode.dev'],
    schemes: ['vscode:', 'vscode-insiders:'],
    namePatterns: [/\bvs\s*code\b/i, /\bvisual studio code\b/i],
  },
  {
    brand: 'github-copilot',
    domains: ['github.com', 'githubcopilot.com'],
    schemes: ['github-copilot:'],
    namePatterns: [/\bgithub copilot\b/i],
  },
  {
    brand: 'copilot',
    domains: [
      'copilot.microsoft.com',
      'copilot.cloud.microsoft',
      'm365.cloud.microsoft',
    ],
    namePatterns: [/\bcopilot\b/i],
  },
  {
    brand: 'raycast',
    domains: ['raycast.com'],
    schemes: ['raycast:'],
    namePatterns: [/\braycast\b/i],
  },
  {
    brand: 'zed',
    domains: ['zed.dev'],
    schemes: ['zed:'],
    namePatterns: [/\bzed\b/i],
  },
  {
    brand: 'grok',
    domains: ['grok.com', 'x.ai'],
    schemes: ['grok:'],
    namePatterns: [/\bgrok\b/i],
  },
  {
    brand: 'deepseek',
    domains: ['deepseek.com'],
    schemes: ['deepseek:'],
    namePatterns: [/\bdeepseek\b/i],
  },
  {
    brand: 'opencode',
    domains: ['opencode.ai'],
    schemes: ['opencode:'],
    namePatterns: [/\bopen\s*code\b/i],
  },
  {
    brand: 'goose',
    schemes: ['goose:'],
    namePatterns: [/\bgoose\b/i],
  },
  {
    brand: 'cline',
    domains: ['cline.bot'],
    schemes: ['cline:'],
    namePatterns: [/\bcline\b/i],
  },
  {
    brand: 'lmstudio',
    domains: ['lmstudio.ai'],
    schemes: ['lmstudio:'],
    namePatterns: [/\blm\s*studio\b/i],
  },
  {
    brand: 'notion',
    domains: ['notion.so', 'notion.site'],
    schemes: ['notion:'],
    namePatterns: [/\bnotion\b/i],
  },
  {
    brand: 'poe',
    domains: ['poe.com'],
    schemes: ['poe:'],
    namePatterns: [/\bpoe\b/i],
  },
];

function matchesDomain(host: string, domain: string): boolean {
  return host === domain || host.endsWith(`.${domain}`);
}

function isLoopbackHost(host: string): boolean {
  return (
    host === 'localhost' ||
    host === '[::1]' ||
    host === '::1' ||
    /^127(?:\.\d{1,3}){3}$/.test(host)
  );
}

/**
 * Identifies a known AI assistant for displaying its brand logo.
 *
 * Anyone may register an OAuth client with any name, so web registrations are
 * matched by their redirect host or app scheme only; name matching is limited
 * to loopback redirects, where local desktop and CLI assistants have no host
 * of their own.
 */
export function assistantBrand(
  agent: Pick<ConnectedAgentDto, 'name' | 'redirectHost'>,
): AssistantBrand | null {
  const host = agent.redirectHost.trim().toLowerCase().replace(/\.$/, '');

  for (const matcher of BRAND_MATCHERS) {
    if (matcher.schemes?.includes(host)) return matcher.brand;
    if (matcher.domains?.some((domain) => matchesDomain(host, domain))) {
      return matcher.brand;
    }
  }

  if (!isLoopbackHost(host)) return null;

  for (const matcher of BRAND_MATCHERS) {
    if (matcher.namePatterns.some((pattern) => pattern.test(agent.name))) {
      return matcher.brand;
    }
  }

  return null;
}
