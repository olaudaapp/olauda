import type { ErrorCode } from '@/api/schema';

/** Why CPU and network are missing, where a developer can act on it. */
export const LOAD_ERRORS: Partial<Record<ErrorCode, string>> = {
  HETZNER_TOKEN_REJECTED:
    'Hetzner rejects the API token. Check HETZNER_API_TOKEN of the API.',
  HETZNER_SERVER_NOT_FOUND:
    'Hetzner knows no server with this ID. Check HETZNER_SERVER_ID of the API.',
  HETZNER_UNREACHABLE: 'The Hetzner API can’t be reached right now.',
};
