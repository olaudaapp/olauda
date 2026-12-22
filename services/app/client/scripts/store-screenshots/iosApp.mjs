/*
 * The iOS app without an iPhone: its web build runs in Chromium as it does in
 * the app's web view, over a stand-in for the native side. What the app asks
 * the system to show (the tab bar, the page's glass buttons) is drawn over the
 * page where NativeTabsController.swift and NativePageActionsView.swift put
 * it, in the sizes of iOS 26 and later, together with the status bar.
 */
import { readFileSync, readdirSync } from 'node:fs';

const CLIENT_ROOT = new URL('../../', import.meta.url);
const APPLE = new URL('store/apple/', CLIENT_ROOT);
const NATIVE_CODE = new URL('ios/App/App/', CLIENT_ROOT);
const SYMBOLS = JSON.parse(
  readFileSync(new URL('src/assets/sfSymbols.json', CLIENT_ROOT), 'utf8'),
);

const FONT_URL = '/demo/SF-Pro.ttf';
const ITALIC_FONT_URL = '/demo/SF-Pro-Italic.ttf';
const FONT_FILES = {
  [FONT_URL]: 'SF-Pro.ttf',
  [ITALIC_FONT_URL]: 'SF-Pro-Italic.ttf',
};

export const AUTH_URL = '/demo/auth';

/** A file from Apple's design resources, which may not be passed on in git. */
export function appleResource(name) {
  try {
    return readFileSync(new URL(name, APPLE));
  } catch {
    throw new Error(
      `store/apple/${name} is missing. Take the bezels from https://developer.apple.com/design/resources/#product-bezels and SF Pro from https://developer.apple.com/fonts/`,
    );
  }
}

/** Has Chromium take the styles the app keeps for WebKit, with SF Pro. */
export function webKitStyles() {
  return {
    name: 'store-screenshots-webkit-styles',
    enforce: 'pre',
    transform(code) {
      if (!code.includes('-apple-system')) return null;
      return code
        .replaceAll('(font: -apple-system-body)', '(display: block)')
        .replaceAll('-apple-system, BlinkMacSystemFont', "'SF Pro'");
    },
  };
}

// ─── The native side ─────────────────────────────────────────────────────────

/** The methods of the app's own plugins, read from their Swift code. */
function ownPlugins() {
  return readdirSync(NATIVE_CODE)
    .filter((file) => file.endsWith('Plugin.swift'))
    .map((file) => {
      const code = readFileSync(new URL(file, NATIVE_CODE), 'utf8');
      const methods = code.matchAll(
        /CAPPluginMethod\(name: "(\w+)", returnType: CAPPluginReturn(\w+)\)/g,
      );
      return pluginHeader(
        code.match(/jsName = "(\w+)"/)[1],
        [...methods].map(([, name, returns]) => [name, returns.toLowerCase()]),
      );
    });
}

function pluginHeader(name, methods) {
  return {
    name,
    methods: [
      ...methods.map(([method, rtype]) => ({ name: method, rtype })),
      { name: 'addListener', rtype: 'callback' },
      { name: 'removeListener', rtype: 'none' },
    ],
  };
}

const PLUGINS = [
  ...ownPlugins(),
  pluginHeader('App', [['getInfo', 'promise']]),
  pluginHeader('SystemBars', [['setStyle', 'promise']]),
  pluginHeader('SecureStorage', [
    ['internalGetItem', 'promise'],
    ['internalSetItem', 'promise'],
    ['internalRemoveItem', 'promise'],
  ]),
];

/** Runs in the page: Capacitor's bridge, keeping what the app has shown. */
function installBridge({ plugins, footprint }) {
  const shown = { tabs: [], selected: null, actions: [], aboveBar: true };
  shown.barHidden = true;
  shown.actionsHidden = true;
  window.nativeShown = shown;
  const answers = {
    'TabBar.setTabs': ({ tabs, selected }) => {
      Object.assign(shown, { tabs, selected });
    },
    'TabBar.select': ({ id }) => {
      shown.selected = id ?? shown.selected;
    },
    'TabBar.setHidden': ({ hidden }) => {
      shown.barHidden = hidden;
    },
    'TabBar.getFootprint': () => ({ height: footprint }),
    'PageActions.isAvailable': () => ({ available: true }),
    'PageActions.setActions': ({ actions, aboveBar }) => {
      Object.assign(shown, { actions, aboveBar });
    },
    'PageActions.setHidden': ({ hidden }) => {
      shown.actionsHidden = hidden;
    },
    'PageActions.getPlacement': () => ({ besideBar: false }),
    'Menu.isAvailable': () => ({ available: true }),
    'Sheet.isAvailable': () => ({ available: true }),
    'EncryptedPush.token': () => ({ token: null }),
    'App.getInfo': () => ({ id: 'com.olauda.app' }),
    'SecureStorage.internalGetItem': ({ prefixedKey }) => ({
      data: prefixedKey.endsWith('refresh-token') ? '"demo"' : null,
    }),
    'SecureStorage.internalRemoveItem': () => ({ success: true }),
  };
  const call = (plugin, method, options) =>
    answers[`${plugin}.${method}`]?.(options ?? {});
  window.webkit = { messageHandlers: { bridge: { postMessage() {} } } };
  window.Capacitor = {
    PluginHeaders: plugins,
    getPlatform: () => 'ios',
    nativePromise: async (...args) => call(...args),
    nativeCallback: (...args) => {
      call(...args);
      return 'callback';
    },
  };
}

/** Sets `page` up as the app's web view on `device`. */
export async function hostIosApp(page, device) {
  await page.addInitScript(installBridge, {
    plugins: PLUGINS,
    footprint: tabBarFootprint(device),
  });
  await page.addInitScript(
    (css) => {
      document.addEventListener('DOMContentLoaded', () => {
        const style = document.createElement('style');
        style.textContent = css;
        document.head.append(style);
      });
    },
    FONT_FACES + (device.tabBar.vertical ? splitAtCrease(device) : ''),
  );
  await page.route(
    (url) => url.pathname in FONT_FILES,
    (route) =>
      route.fulfill({
        contentType: 'font/ttf',
        body: appleResource(
          FONT_FILES[new URL(route.request().url()).pathname],
        ),
      }),
  );
  await page.route(
    (url) => url.pathname === `${AUTH_URL}/token`,
    (route) =>
      route.fulfill({ json: { access_token: 'demo', expires_in: 300 } }),
  );
  const devtools = await page.context().newCDPSession(page);
  await devtools.send('Emulation.setSafeAreaInsetsOverride', {
    insets: device.safeArea,
  });
}

/**
 * How far the tab bar reaches up from the bottom edge. In the column at the
 * side it takes no room there, only the page's buttons do, level with its end.
 */
const tabBarFootprint = ({ tabBar }) =>
  tabBar.vertical
    ? tabBar.bottom - ACTION.aboveBar
    : TAB_BAR.height + tabBar.bottom;

/**
 * Splits the screen at iPhone Duo's crease. The app halves what the column at
 * the side leaves (BaseSplitView.vue), so its panes meet short of it.
 */
function splitAtCrease({ safeArea }) {
  const offset = (safeArea.right - safeArea.left) / 2;
  return `
.w-1\\/2.max-w-160 { width: calc(50% + ${offset}px); }
.w-1\\/2.max-w-160.sticky { width: calc(50% - ${offset}px); }
[class*='w-[min(50cqw'] { width: calc(50cqw + ${offset}px); }`;
}

const FONT_FACES = `
@font-face { font-family: 'SF Pro'; src: url('${FONT_URL}'); font-weight: 1 1000; }
@font-face { font-family: 'SF Pro'; src: url('${ITALIC_FONT_URL}'); font-weight: 1 1000; font-style: italic; }`;

/**
 * How far iOS spaces SF Pro at a size in px, in thousandths of an em: the
 * font's own table (`trak`), which Chromium leaves out.
 */
const TRACKING = [
  [9, 19],
  [10, 12],
  [12, 0],
  [14, -11],
  [16, -20],
  [17, -25],
  [20, -22],
  [22, -12],
  [24, 3],
  [28, 14],
  [36, 10],
  [80, 0],
];

/** Spaces the page's text as iOS does. */
export async function trackLikeIos(page) {
  await page.evaluate((table) => {
    const trackingAt = (size) => {
      const after = table.findIndex(([at]) => at >= size);
      if (after === 0) return table[0][1];
      if (after === -1) return table.at(-1)[1];
      const [low, from] = table[after - 1];
      const [high, to] = table[after];
      return from + ((to - from) * (size - low)) / (high - low);
    };
    const hasText = (element) =>
      [...element.childNodes].some(
        (node) => node.nodeType === Node.TEXT_NODE && node.data.trim(),
      );
    // Read first: a changed parent's spacing would count for its children.
    const spacings = [...document.body.querySelectorAll('*')]
      .filter(hasText)
      .map((element) => {
        const style = getComputedStyle(element);
        const size = parseFloat(style.fontSize);
        const own = parseFloat(style.letterSpacing) || 0;
        return [element, own + (trackingAt(size) / 1000) * size];
      });
    for (const [element, spacing] of spacings) {
      element.style.letterSpacing = `${spacing}px`;
    }
  }, TRACKING);
}

// ─── What the system draws ───────────────────────────────────────────────────

// In points, measured on screenshots of the app on an iPhone with iOS 26.
const TAB_BAR = { height: 62, pillInset: 4 };
// The column at the side of iPhone Duo, on its simulator with iOS 27.1.
const TAB_COLUMN = {
  width: 49,
  right: 23.5,
  pillInset: 2.6,
  end: 31.5,
  step: 50,
};
const ACTION = { size: 48, spacing: 8, aboveBar: 8 };

// How large the 100 unit square of a symbol's drawing is in the tab bar and in
// a glass button. The system scales symbols to their optical size.
const TAB_SYMBOL_SIZES = {
  'house.tab.fill': 25.5,
  checklist: 30.5,
  calendar: 27.5,
  'book.pages': 31,
  'book.pages.fill': 31,
};
const ACTION_SYMBOL_SIZES = { plus: 27.5, 'calendar.badge.clock': 36.5 };
const ACTION_SYMBOL_SIZE = 30.5;

function symbol(name, size, strokeWidth = 0) {
  if (!SYMBOLS[name]) throw new Error(`No drawing of the SF Symbol ${name}`);
  return `<svg viewBox="0 0 100 100" width="${size}" height="${size}" stroke-width="${strokeWidth}"><path d="${SYMBOLS[name]}"/></svg>`;
}

function tabBarHtml({ tabs, selected }, { width, pill }) {
  // The pill of the first and the last tab ends as far inside the bar.
  const first = TAB_BAR.pillInset + pill / 2;
  const step = (width - 2 * first) / (tabs.length - 1);
  return tabs
    .map((tab, index) => {
      const isSelected = tab.id === selected;
      const [name] = isSelected ? tab.selectedSymbols : tab.symbols;
      return `<div class="tab ${isSelected ? 'selected' : ''}" style="left:${first + index * step - pill / 2}px;width:${pill}px">
        <i>${symbol(name, TAB_SYMBOL_SIZES[name])}</i><span>${tab.title}</span></div>`;
    })
    .join('');
}

function tabColumnHtml({ tabs, selected }) {
  const { end, step, pillInset } = TAB_COLUMN;
  const pill = 2 * (end - pillInset);
  return tabs
    .map((tab, index) => {
      const isSelected = tab.id === selected;
      const [name] = isSelected ? tab.selectedSymbols : tab.symbols;
      return `<div class="tab ${isSelected ? 'selected' : ''}" style="top:${pillInset + index * step}px;height:${pill}px">
        ${symbol(name, TAB_SYMBOL_SIZES[name])}</div>`;
    })
    .join('');
}

function barHtml(shown, { tabBar }) {
  if (!tabBar.vertical) {
    const { width, bottom } = tabBar;
    return `<div class="glass bar" style="width:${width}px;bottom:${bottom}px">${tabBarHtml(shown, tabBar)}</div>`;
  }
  const { end, step } = TAB_COLUMN;
  const height = 2 * end + (shown.tabs.length - 1) * step;
  return `<div class="glass column" style="height:${height}px;bottom:${tabBar.bottom}px">${tabColumnHtml(shown)}</div>`;
}

const actionHtml = ({ symbol: name, title, highlighted, disabled }) =>
  `<div class="glass action ${highlighted ? 'highlighted' : ''} ${disabled ? 'disabled' : ''}">${
    name
      ? symbol(name, ACTION_SYMBOL_SIZES[name] ?? ACTION_SYMBOL_SIZE, 1.5)
      : ''
  }${title ? `<span>${title}</span>` : ''}</div>`;

function actionsHtml({ actions, aboveBar }, device) {
  const { tabBar, viewport, safeArea } = device;
  const side = (viewport.width - tabBar.width) / 2;
  // Without a bar there, both rows stand at the end of the bottom edge.
  const position =
    aboveBar && !tabBar.vertical
      ? `left:${side}px;right:${side}px;bottom:${tabBarFootprint(device) + ACTION.aboveBar}px;justify-content:space-between`
      : `right:${Math.max(24, safeArea.right)}px;bottom:24px;justify-content:flex-end`;
  const row = (trailing) =>
    `<div class="row">${actions
      .filter((action) => action.trailing === trailing)
      .map(actionHtml)
      .join('')}</div>`;
  return `<div class="actions" style="${position}">${row(false)}${row(true)}</div>`;
}

const batteryHtml = (width, height) =>
  `<svg class="battery" width="${width}" height="${height}" viewBox="0 0 27 13"><rect width="24.5" height="13" rx="4.2"/><path d="M25.6 4.4c.8.3 1.4 1.1 1.4 2.1s-.6 1.8-1.4 2.1z" opacity=".45"/></svg>`;

const signalHtml = `<svg width="19" height="12.3" viewBox="0 0 19 12.3">${[
  [0, 4.2],
  [5.3, 6.5],
  [10.6, 9.2],
  [15.9, 12.3],
]
  .map(
    ([x, height]) =>
      `<rect x="${x}" y="${12.3 - height}" width="3.2" height="${height}" rx="1"/>`,
  )
  .join('')}</svg>`;

const STATUS_BARS = {
  // Beside the Dynamic Island, which the bezel draws.
  iphone: ({ time }) => `
    <div class="status iphone-time">${time}</div>
    <div class="status iphone-signals">${signalHtml}${symbol('wifi', 20.5, 2)}${batteryHtml(27.5, 13.2)}</div>`,
  // iPhone Duo joins battery (the arc), Wi-Fi and signal (the dots) in one.
  duo: ({ time }) => `
    <div class="status duo-time">${time}</div>
    <svg class="duo-signals" width="42" height="46" viewBox="-21 -21 42 46">
      <path d="M-16.6 10.6A19.6 19.6 0 1 1 16.6 10.6" fill="none" stroke="#000" stroke-width="3" stroke-linecap="round"/>
      ${[-10, -3.4, 3.4, 10].map((x) => `<circle cx="${x}" cy="${Math.sqrt(20.2 ** 2 - x ** 2).toFixed(2)}" r="2"/>`).join('')}
      <g transform="translate(-10.5 -10.5) scale(.21)" stroke-width="2"><path d="${SYMBOLS.wifi}"/></g>
    </svg>`,
  ipad: ({ time, date }) => `
    <div class="status ipad-time">${time}<span>${date}</span></div>
    <div class="status ipad-signals">${symbol('wifi', 17, 2)}<span>100%</span>${batteryHtml(25, 12)}</div>`,
};

const CHROME_CSS = `
  * { box-sizing: border-box; }
  .chrome { position: fixed; inset: 0; pointer-events: none; font-family: 'SF Pro'; color: #000; }
  svg { display: block; flex: none; fill: currentColor; stroke: currentColor; stroke-linejoin: round; }
  .battery, .signals, .status svg rect { stroke: none; }
  .glass {
    background: linear-gradient(rgb(247 247 247 / 72%), rgb(255 255 255 / 80%));
    backdrop-filter: blur(9px) saturate(1.6);
    box-shadow:
      inset 0 0 0 .5px rgb(0 0 0 / 9%),
      inset 0 1.5px 2px rgb(255 255 255 / 95%),
      inset 0 -1.5px 2px rgb(255 255 255 / 95%),
      0 6px 24px rgb(0 0 0 / 9%),
      0 1px 4px rgb(0 0 0 / 4%);
  }
  .bar { position: absolute; left: 50%; translate: -50%; height: ${TAB_BAR.height}px; border-radius: 999px; }
  .tab {
    position: absolute; top: ${TAB_BAR.pillInset}px; bottom: ${TAB_BAR.pillInset}px;
    border-radius: 999px; text-align: center; white-space: nowrap;
  }
  .column { position: absolute; right: ${TAB_COLUMN.right}px; width: ${TAB_COLUMN.width}px; border-radius: 999px; }
  .column .tab {
    inset: auto ${TAB_COLUMN.pillInset}px;
    display: flex; align-items: center; justify-content: center;
  }
  .tab.selected { background: rgb(0 0 0 / 8%); color: #0088ff; }
  .tab i { position: absolute; left: 50%; top: 20px; translate: -50% -50%; }
  .tab span { position: absolute; inset: 35.5px 0 auto; font: 500 10px/12px 'SF Pro'; letter-spacing: .012em; }
  .tab.selected span { font-weight: 600; }
  .actions { position: absolute; display: flex; gap: ${ACTION.spacing}px; }
  .row { display: flex; gap: ${ACTION.spacing}px; }
  .action {
    display: flex; align-items: center; justify-content: center; gap: 6px;
    min-width: ${ACTION.size}px; height: ${ACTION.size}px; border-radius: 999px;
  }
  .action.highlighted { background: #0088ff; color: #fff; }
  .action.disabled svg, .action.disabled span { opacity: .3; }
  .action span { padding: 0 20px; font: 500 17px/1 'SF Pro'; letter-spacing: -.024em; }
  .action svg + span { padding-left: 0; }
  .home { position: absolute; left: 50%; translate: -50%; bottom: 8px; height: 5px; border-radius: 9px; background: #000; }
  .status { position: absolute; display: flex; align-items: center; font: 600 17px/20px 'SF Pro'; letter-spacing: -.02em; font-variant-numeric: normal; }
  .iphone-time { left: 24px; width: 100px; top: 22.5px; justify-content: center; }
  .iphone-signals { right: 32px; top: 22.5px; height: 20px; gap: 5.5px; }
  .duo-time { right: 18px; width: 60px; top: 30.5px; justify-content: center; font-size: 16px; }
  .duo-signals { position: absolute; right: 27px; top: 56.5px; }
  .ipad-time { left: 24px; top: 10px; gap: 7px; }
  .ipad-signals { right: 24px; top: 10px; gap: 5px; }
  .ipad-time, .ipad-signals { font-size: 13px; line-height: 16px; letter-spacing: -.005em; }
`;

/** Draws the system's part over the page, for the state the app left it in. */
export async function drawSystemChrome(page, device, locale, time) {
  const shown = await page.evaluate(() => window.nativeShown);
  const html = [
    STATUS_BARS[device.statusBar](statusBarText(locale, time)),
    shown.barHidden ? '' : barHtml(shown, device),
    shown.actionsHidden ? '' : actionsHtml(shown, device),
    device.homeIndicator
      ? `<div class="home" style="width:${device.homeIndicator}px"></div>`
      : '',
  ].join('');
  await page.evaluate(
    async ([css, content]) => {
      document.querySelector('system-chrome')?.remove();
      const host = document.createElement('system-chrome');
      host.style.cssText =
        'position:fixed;inset:0;z-index:2147483647;pointer-events:none';
      host.attachShadow({ mode: 'open' }).innerHTML =
        `<style>${css}</style><div class="chrome">${content}</div>`;
      document.body.append(host);
      await document.fonts.ready;
    },
    [CHROME_CSS, html],
  );
}

const STATUS_LOCALES = {
  de: 'de-DE',
  en: 'en-US',
  es: 'es-PE',
  fr: 'fr-FR',
  tr: 'tr-TR',
};

function statusBarText(locale, time) {
  const at = new Date(time);
  const format = (options) =>
    new Intl.DateTimeFormat(STATUS_LOCALES[locale], {
      timeZone: 'Europe/Berlin',
      ...options,
    });
  const clock = format({ hour: 'numeric', minute: '2-digit', hour12: false });
  return {
    time: clock.format(at).replace(/^0/, ''),
    date: format({ weekday: 'short', day: 'numeric', month: 'short' })
      .format(at)
      .replace(',', ''),
  };
}
