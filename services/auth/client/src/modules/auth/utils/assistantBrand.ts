export type AssistantBrand = 'claude' | 'openai' | 'perplexity' | 'mistral';

const BRAND_DOMAINS: Record<AssistantBrand, readonly string[]> = {
  claude: ['claude.ai', 'claude.com'],
  openai: ['chatgpt.com', 'openai.com'],
  perplexity: ['perplexity.ai'],
  mistral: ['mistral.ai'],
};

/**
 * The assistant whose own site the connection goes to, for its logo. Anyone
 * may register an assistant under any name, and any app may claim a scheme or
 * listen on this device, so only a web host earns a logo before the user has
 * agreed.
 */
export function assistantBrand(redirectHost: string): AssistantBrand | null {
  const host = redirectHost.trim().toLowerCase();
  const brands = Object.keys(BRAND_DOMAINS) as AssistantBrand[];
  return (
    brands.find((brand) =>
      BRAND_DOMAINS[brand].some(
        (domain) => host === domain || host.endsWith(`.${domain}`),
      ),
    ) ?? null
  );
}
