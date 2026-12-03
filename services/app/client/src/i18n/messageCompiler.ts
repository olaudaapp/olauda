import type {
  MessageCompiler,
  MessageContext,
  MessageFunction,
} from 'vue-i18n';

// `@intlify/core-base` omits `interpolate` and `normalize` from its public d.ts
// via `@internal`, though `createMessageContext` always provides them at runtime.
interface RuntimeMessageContext<T> extends MessageContext<T> {
  interpolate(val: unknown): T;
  normalize(values: T[]): T;
}

type Segment = string | { key: string };

const TOKEN_PATTERN = /\{(?:'([^']*)'|(\w+))\}/g;

const compiledCache = new Map<string, MessageFunction>();

function runtimeContext<T>(ctx: MessageContext<T>): RuntimeMessageContext<T> {
  return ctx as RuntimeMessageContext<T>;
}

function compileBranch(source: string): MessageFunction {
  if (!source.includes('{')) {
    return (ctx: MessageContext<string>) =>
      runtimeContext(ctx).normalize([source]);
  }

  const segments: Segment[] = [];
  let cursor = 0;

  const pushText = (text: string) => {
    if (!text) return;
    const prev = segments[segments.length - 1];
    if (typeof prev === 'string') segments[segments.length - 1] = prev + text;
    else segments.push(text);
  };

  for (const match of source.matchAll(TOKEN_PATTERN)) {
    const index = match.index ?? 0;
    pushText(source.slice(cursor, index));
    if (match[1] !== undefined) pushText(match[1]);
    else if (match[2] !== undefined) segments.push({ key: match[2] });
    cursor = index + match[0].length;
  }
  pushText(source.slice(cursor));

  if (segments.length === 1 && typeof segments[0] === 'string') {
    const literal = segments[0];
    return (ctx: MessageContext<string>) =>
      runtimeContext(ctx).normalize([literal]);
  }

  return (ctx: MessageContext<string>) => {
    const runtime = runtimeContext(ctx);
    return runtime.normalize(
      segments.map((segment) =>
        typeof segment === 'string'
          ? segment
          : runtime.interpolate(runtime.named(segment.key)),
      ),
    );
  };
}

function splitPluralBranches(source: string): string[] {
  const branches: string[] = [];
  let start = 0;
  let inBraces = false;

  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (ch === '{') inBraces = true;
    else if (ch === '}') inBraces = false;
    else if (ch === '|' && !inBraces) {
      branches.push(source.slice(start, i).trim());
      start = i + 1;
    }
  }
  branches.push(source.slice(start).trim());
  return branches;
}

/**
 * Compiles the subset of vue-i18n message syntax this app uses (plain text,
 * `{named}` placeholders, `{'literal'}` escapes and `|` plurals), allowing the
 * build to drop `@intlify/message-compiler` via `__INTLIFY_DROP_MESSAGE_COMPILER__`.
 */
export const compileMessage: MessageCompiler = (message) => {
  if (typeof message !== 'string') {
    return (ctx: MessageContext<string>) => runtimeContext(ctx).normalize(['']);
  }

  const cached = compiledCache.get(message);
  if (cached) return cached;

  const branches = message.includes('|') ? splitPluralBranches(message) : null;
  const compiled: MessageFunction =
    branches && branches.length > 1
      ? (() => {
          const compiledBranches = branches.map(compileBranch);
          return (ctx: MessageContext<string>) =>
            ctx.plural(compiledBranches.map((branch) => branch(ctx)));
        })()
      : compileBranch(message);

  compiledCache.set(message, compiled);
  return compiled;
};
