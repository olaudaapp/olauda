/*
 * Where everything of the local stack listens. `--port-offset` moves all of it,
 * so a second checkout can run beside the first.
 */

export const DEFAULT_PORTS = {
  app: 5173,
  authClient: 5174,
  api: 3000,
  auth: 3002,
  control: 3999,
  postgres: 55433,
  redis: 56379,
};

export function stackConfig(portOffset = 0) {
  const ports = Object.fromEntries(
    Object.entries(DEFAULT_PORTS).map(([name, port]) => [
      name,
      port + portOffset,
    ]),
  );
  return {
    portOffset,
    ports,
    // Passkeys and cookies are bound to `localhost`, not to 127.0.0.1.
    appOrigin: `http://localhost:${ports.app}`,
    authOrigin: `http://localhost:${ports.authClient}`,
    apiOrigin: `http://localhost:${ports.api}`,
    controlUrl: `http://localhost:${ports.control}`,
  };
}

/** Every seeded account has it. */
export const PASSWORD = 'olauda-dev-123';
