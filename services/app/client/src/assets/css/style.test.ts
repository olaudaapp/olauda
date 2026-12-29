// Holds the app to the looks named in style.css and utilities.css.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { __unstable__loadDesignSystem } from 'tailwindcss';
import { beforeAll, describe, expect, it } from 'vitest';
import { parse } from 'vue/compiler-sfc';

const sources = import.meta.glob<string>(
  ['/src/**/*.{ts,vue}', '!/src/**/*.test.ts', '!/src/**/*.d.ts'],
  { query: '?raw', import: 'default', eager: true },
);

interface ClassList {
  /** Where it stands, as `file:line`. */
  at: string;
  classes: string[];
  /** Passed to an element, not only a string in a script that may be one. */
  isApplied: boolean;
}

/** The strings in an expression, but not those it only compares with. */
function stringsIn(code: string) {
  const strings = code.matchAll(
    /(===|!==)?\s*(?:'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`)(\s*[!=]==)?/g,
  );
  return [...strings]
    .filter(([, before, , , , after]) => !before && !after)
    .map((match) => ({
      text: (match[2] ?? match[3] ?? match[4] ?? '').replace(
        /\S*\$\{[^}]*\}\S*/g,
        ' ',
      ),
      line: code.slice(0, match.index).split('\n').length - 1,
    }));
}

type TemplateNode = NonNullable<
  NonNullable<ReturnType<typeof parse>['descriptor']['template']>['ast']
>['children'][number];

const isClassProp = (name: string | undefined) =>
  /class(es)?$/i.test(name ?? '');

function classListsOf(file: string, source: string): ClassList[] {
  const lists: ClassList[] = [];
  const add = (line: number, text: string, isApplied: boolean) => {
    const classes = text.split(/\s+/).filter(Boolean);
    if (classes.length)
      lists.push({ at: `${file}:${line}`, classes, isApplied });
  };
  const addScript = (code: string, firstLine: number) => {
    for (const { text, line } of stringsIn(code)) {
      add(firstLine + line, text, false);
    }
  };
  if (!file.endsWith('.vue')) {
    addScript(source, 1);
    return lists;
  }

  const visit = (node: TemplateNode) => {
    if (!('props' in node)) return;
    for (const prop of node.props) {
      if ('value' in prop) {
        if (isClassProp(prop.name) && prop.value) {
          add(prop.loc.start.line, prop.value.content, true);
        }
      } else if (
        'exp' in prop &&
        prop.name === 'bind' &&
        prop.arg &&
        'content' in prop.arg &&
        typeof prop.arg.content === 'string' &&
        isClassProp(prop.arg.content) &&
        prop.exp
      ) {
        for (const { text, line } of stringsIn(prop.exp.loc.source)) {
          add(prop.exp.loc.start.line + line, text, true);
        }
      }
    }
    node.children.forEach((child) => visit(child));
  };
  const { descriptor } = parse(source, { filename: file });
  descriptor.template?.ast?.children.forEach(visit);
  for (const script of [descriptor.script, descriptor.scriptSetup]) {
    if (script) addScript(script.content, script.loc.start.line);
  }
  return lists;
}

const lists = Object.entries(sources).flatMap(([file, source]) =>
  classListsOf(file.replace('/src/', ''), source),
);

const cssFolder = path.join(process.cwd(), 'src/assets/css');
const readCss = (file: string) =>
  readFileSync(path.join(cssFolder, file), 'utf8').replace(/\r\n/g, '\n');
const styleCss = readCss('style.css');
const utilitiesCss = readCss('utilities.css');

let isKnown: (name: string) => boolean;
beforeAll(async () => {
  const design = await __unstable__loadDesignSystem(styleCss, {
    base: cssFolder,
    loadStylesheet: (id, base) => {
      const file =
        id === 'tailwindcss'
          ? createRequire(import.meta.url).resolve('tailwindcss/index.css')
          : path.resolve(base, id);
      return Promise.resolve({
        path: file,
        base: path.dirname(file),
        content: readFileSync(file, 'utf8'),
      });
    },
  });
  const names = [...new Set(lists.flatMap(({ classes }) => classes))];
  const css = design.candidatesToCss(names);
  const known = new Set(names.filter((_, index) => css[index] !== null));
  isKnown = (name) => known.has(name);
});

/** Classes with a rule of their own: in a component's styles, the app's or `has-[…]`. */
const ownClasses = new Set(
  [
    styleCss,
    ...lists.flatMap(({ classes }) => classes.filter((c) => c.includes('[.'))),
    ...Object.values(sources).flatMap(
      (source) => source.match(/<style[\s\S]*?<\/style>/g) ?? [],
    ),
  ].flatMap((css) =>
    [...css.matchAll(/\.([a-z][\w-]*)/gi)].map(([, name]) => name),
  ),
);

/** Every variable something gives a value, and the one Tailwind brings along. */
const variables = new Set([
  '--spacing',
  ...[styleCss, utilitiesCss, ...Object.values(sources)].flatMap((code) =>
    [...code.matchAll(/(?<!var\()(--[\w-]+)['"`\]]{0,2}\s*[:,]/g)].map(
      ([, name]) => name,
    ),
  ),
]);

/** What code looks elements up by, without a look: `group`, `peer`, `js-…`. */
const isHook = (name: string) => /^(group|peer)(\/|$)|^js-/.test(name);

/** Classes for a color, a shape, a type size or a motion, all of them listed in style.css. */
const LOOK =
  /^(?:[^\s:[\]]+:|[^\s:]*\[[^\]]*\][^\s:]*:)*-?(text|font|leading|tracking|bg|from|via|to|border|outline|ring|fill|stroke|rounded|shadow|inset-shadow|drop-shadow|blur|backdrop-blur|ease|duration|animate|z|type)-([^\s,;]+?)!?$/;

describe('variables', () => {
  // An unknown one voids its whole declaration without a word.
  it('all exist', () => {
    const unknown = Object.entries(sources).flatMap(([file, source]) =>
      [...source.matchAll(/(?:var|-)\((--[\w-]+)\)/g)]
        .filter(([, name]) => !variables.has(name))
        .map(([use]) => `${file.replace('/src/', '')} ${use}`),
    );
    expect(unknown).toEqual([]);
  });
});

describe('classes', () => {
  it('all exist', () => {
    const unknown = lists
      .filter(({ isApplied }) => isApplied)
      .flatMap(({ at, classes }) =>
        classes
          .filter(
            (name) => !isKnown(name) && !ownClasses.has(name) && !isHook(name),
          )
          .map((name) => `${at} ${name}`),
      );
    expect(unknown).toEqual([]);
  });

  // A string on its own may be anything, but beside a class it is one.
  it('all exist in lists that scripts put together', () => {
    const unknown = lists
      .filter(
        ({ isApplied, classes }) =>
          !isApplied && classes.length > 1 && classes.some(isKnown),
      )
      .flatMap(({ at, classes }) =>
        classes
          .filter((name) => LOOK.test(name) && !isKnown(name))
          .map((name) => `${at} ${name}`),
      );
    expect(unknown).toEqual([]);
  });

  it('take their looks from style.css instead of making up a value', () => {
    const made = lists.flatMap(({ at, classes }) =>
      classes
        .filter((name) => {
          const value = LOOK.exec(name)?.[2];
          if (!value || !isKnown(name)) return false;
          // Forced colors have only the system's names, and `inherit` or a
          // value made of variables names nothing new.
          return (
            (/\[/.test(value) &&
              !/inherit|var\(--/.test(value) &&
              !name.includes('forced-colors:')) ||
            /^(2?[xs][xsml]|base|lg|[23]?xl)\/(?![456]$)/.test(value)
          );
        })
        .map((name) => `${at} ${name}`),
    );
    // Drawn to measure: the glass, and corners that follow what they enclose.
    const drawn = /^common\/components\/Base(Glass|Toast\w*|Tooltip)\.vue/;
    expect(made.filter((entry) => !drawn.test(entry))).toEqual([]);
  });

  it('take a color as it is, without an opacity', () => {
    const tinted = lists.flatMap(({ at, classes }) =>
      classes
        .filter((name) => {
          const value = LOOK.exec(name)?.[2] ?? '';
          return /^(?!(xs|sm|base|lg|xl)\/)[a-z-]+\//.test(value);
        })
        .map((name) => `${at} ${name}`),
    );
    // What lies over a picture or over the whole page.
    const over =
      /^(common\/components\/BaseBackdrop|modules\/tasks\/components\/TaskFileThumbnail)\.vue/;
    expect(tinted.filter((entry) => !over.test(entry))).toEqual([]);
  });

  it('are written by their shared name', () => {
    const shared = [
      ...utilitiesCss.matchAll(
        /@utility ([\w-]+) \{\n\s*@apply ([^;{}]+);\n\}/g,
      ),
    ].map(([, name = '', list = '']) => ({ name, parts: list.split(/\s+/) }));
    // Not only an `@apply`, so its parts are given here.
    shared.push({ name: 'list-bleed', parts: ['-mx-6', 'flex', 'flex-col'] });
    expect(shared.length).toBeGreaterThan(15);

    const spelledOut = lists.flatMap(({ at, classes }) =>
      shared
        .filter(({ parts }) => parts.every((part) => classes.includes(part)))
        .map(({ name, parts }) => `${at} "${parts.join(' ')}" is ${name}`),
    );
    expect(spelledOut).toEqual([]);
  });
});
