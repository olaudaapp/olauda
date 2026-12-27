/*
 * The dev panel on every page of both web apps: sign in as anyone, change what
 * they may do, make things happen and break what is around the servers.
 * Alt+D opens it.
 */
const STYLE = `
  :host { all: initial; --text: #1c1c1e; --muted: #6e6e73; --surface: #fff; --control: #f0f0f2; --hover: #e5e5e9; color-scheme: light; }
  :host(.dark) { --text: #f2f2f4; --muted: #9a9aa1; --surface: #1c1c1f; --control: #2b2b30; --hover: #3a3a40; color-scheme: dark; }
  * { box-sizing: border-box; margin: 0; font: 14px/1.4 system-ui, sans-serif; color: var(--text); }
  button, select, input { border: 0; border-radius: 8px; background: var(--control); padding: 7px 10px; }
  button { cursor: pointer; text-align: start; }
  button:hover, select:hover { background: var(--hover); }
  button:disabled { opacity: .5; cursor: default; }
  :focus-visible { outline: 2px solid #3b82f6; outline-offset: 1px; }
  .open { position: fixed; right: 12px; bottom: 12px; z-index: 2147483646; padding: 6px 11px; font-size: 12px; font-weight: 600; background: var(--surface); box-shadow: 0 1px 6px rgb(0 0 0 / .28); }
  @media (max-width: 1023px) { .open { right: auto; left: 12px; bottom: 104px; } }
  .panel { position: fixed; inset: 0 0 0 auto; z-index: 2147483647; width: min(370px, 100vw); overflow-y: auto; overscroll-behavior: contain; background: var(--surface); box-shadow: 0 0 40px rgb(0 0 0 / .25); padding: 18px 18px 40px; }
  [hidden] { display: none !important; }
  header { display: flex; align-items: start; justify-content: space-between; gap: 12px; }
  h1 { font-size: 17px; font-weight: 650; }
  details { margin-top: 20px; }
  summary { font-weight: 650; padding: 4px 0; margin-bottom: 4px; cursor: pointer; }
  p, small { color: var(--muted); font-size: 13px; }
  .person { display: block; background: none; padding: 7px 10px; margin-inline: -10px; width: calc(100% + 20px); }
  .person small { display: block; }
  .row { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 38px; }
  .row select { max-width: 190px; }
  .row input[type=checkbox] { width: 17px; height: 17px; }
  .buttons { display: flex; flex-wrap: wrap; gap: 6px; }
  .search { width: 100%; margin-bottom: 4px; }
  .code { font-variant-numeric: tabular-nums; font-weight: 650; }
  .message { position: sticky; top: 0; margin-top: 10px; padding: 9px 11px; border-radius: 8px; background: var(--control); }
`;

const CONNECTIONS = {
  '': 'Normal',
  slow: 'Slow',
  failing: 'Every request fails',
  offline: 'Offline',
};
const ROLES = {
  owner: 'Owner',
  admin: 'Admin',
  moderator: 'Moderator',
  user: 'Member',
};

const setting = {
  get: (name) => localStorage.getItem(`olauda-dev:${name}`) ?? '',
  set(name, value) {
    if (value) localStorage.setItem(`olauda-dev:${name}`, value);
    else localStorage.removeItem(`olauda-dev:${name}`);
  },
};

const escape = (text) =>
  String(text ?? '').replace(
    /[&<>"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c],
  );

async function call(method, route, body) {
  const response = await fetch(`/__dev${route}`, {
    method,
    headers: body && { 'content-type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  const answer = await response.json();
  if (!response.ok) throw new Error(answer.error);
  return answer;
}

const options = (entries, selected) =>
  entries
    .map(
      ([value, label]) =>
        `<option value="${escape(value)}"${value === selected ? ' selected' : ''}>${escape(label)}</option>`,
    )
    .join('');

const person = ({ email, name, purpose }) =>
  `<button class="person" data-email="${escape(email)}">${escape(name)}<small>${escape(purpose)}</small></button>`;

const host = document.createElement('olauda-dev-panel');
const shadow = host.attachShadow({ mode: 'open' });
shadow.innerHTML = `<style>${STYLE}</style>
  <button class="open" title="Alt+D">Dev</button>
  <aside class="panel" aria-label="Dev tools" hidden></aside>`;
const openButton = shadow.querySelector('.open');
const panel = shadow.querySelector('.panel');

let state = null;
let message = '';

/** The group of the page, or the newest the user is in. */
function currentGroup() {
  const id = /\/groups\/([\w-]{36})/.exec(location.pathname)?.[1];
  const groups = state?.user?.groups ?? [];
  return groups.find((group) => group.id === id) ?? groups[0];
}

/** Folded away by the developer, a section stays so. */
const section = (id, title, content) =>
  `<details data-section="${id}"${setting.get(`closed-${id}`) ? '' : ' open'}><summary>${escape(title)}</summary>${content}</details>`;

function accountSection() {
  return section(
    'people',
    'Sign in as',
    `
    ${state.personas.map(person).join('')}
    <input class="search" type="search" placeholder="Anyone else: name or email" aria-label="Search people">
    <div class="people"></div>`,
  );
}

function standingSection(group) {
  if (!state.user) return '';
  return section(
    'standing',
    state.user.name,
    `
    <label class="row">Superadmin <input type="checkbox" data-standing="superadmin"${state.user.superadmin ? ' checked' : ''}></label>
    ${
      group
        ? `<label class="row"><span>Role in ${escape(group.name)}</span>
             <select data-standing="role">${options(Object.entries(ROLES), group.role)}</select></label>
           <label class="row">Muted there <input type="checkbox" data-standing="muted"${group.muted ? ' checked' : ''}${group.role === 'owner' ? ' disabled' : ''}></label>`
        : '<p>In no group.</p>'
    }
    <div class="buttons"><button data-end-session>Sign out from another device</button></div>`,
  );
}

function happeningsSection(group) {
  if (!group) return '';
  return section(
    'happenings',
    `Someone else in ${group.name} …`,
    `
    <div class="buttons">${state.happenings.map(({ id, label }) => `<button data-happen="${id}">${escape(label)}</button>`).join('')}</div>`,
  );
}

function browserSection() {
  const offset = Number(setting.get('clock-offset')) || 0;
  // `Date` is the shifted one already, so this is the time the app sees.
  const now = new Date(Date.now() - new Date().getTimezoneOffset() * 60_000);
  return section(
    'browser',
    'This browser',
    `
    <label class="row">Clock <input type="datetime-local" data-clock value="${now.toISOString().slice(0, 16)}"></label>
    ${offset ? '<p>The clock is changed here only; the servers go by the real time. <button data-clock-reset>Use the real time</button></p>' : ''}
    <label class="row">Connection <select data-connection>${options(Object.entries(CONNECTIONS), setting.get('connection'))}</select></label>
    <label class="row">Pick a sample photo instead of opening files <input type="checkbox" data-sample-files${setting.get('sample-files') ? ' checked' : ''}></label>`,
  );
}

const servicesSection = () =>
  section(
    'services',
    'Outside the servers',
    state.services
      .map(
        ({ id, name, mode, modes }) =>
          `<label class="row">${escape(name)} <select data-service="${id}">${options(
            modes.map(({ value, label }) => [value, label]),
            mode,
          )}</select></label>`,
      )
      .join(''),
  );

const mailSection = () =>
  section(
    'mail',
    'Mailbox',
    state.mails.length
      ? state.mails
          .map(
            ({ id, to, subject, code }) =>
              `<button class="person" data-mail="${id}">${code ? `<span class="code">${code}</span> ` : ''}${escape(subject)}<small>${escape(to)}</small></button>`,
          )
          .join('')
      : '<p>Every email the servers send ends up here.</p>',
  );

function render() {
  host.classList.toggle(
    'dark',
    document.documentElement.classList.contains('dark'),
  );
  if (panel.hidden || !state) return;
  const group = currentGroup();
  const { scrollTop } = panel;
  panel.innerHTML = `<header><h1>Dev tools</h1><button data-close>Close</button></header>
    ${message ? `<div class="message" role="status">${escape(message)}</div>` : ''}
    ${standingSection(group)}
    ${accountSection()}
    ${happeningsSection(group)}
    ${mailSection()}
    ${browserSection()}
    ${servicesSection()}
    ${section('data', 'Data and servers', '<div class="buttons"><button data-reset>Reset to the start data</button><button data-rebuild>Rebuild the servers</button></div>')}`;
  panel.scrollTop = scrollTop;
}

async function load() {
  try {
    state = await call('GET', '/state');
  } catch (error) {
    message = error.message;
  }
  render();
}

/** Runs one action, says what came of it and shows the new state. */
async function act(work, done = '') {
  message = '';
  panel.toggleAttribute('inert', true);
  try {
    message = (await work()) ?? done;
  } catch (error) {
    message = error.message;
  } finally {
    panel.toggleAttribute('inert', false);
  }
  await load();
}

async function signInAs(email) {
  await call('POST', '/sign-in', { email });
  location.href = `${state.appUrl}/`;
}

async function reset() {
  if (!confirm('Throw all local data away and fill in the start data again?'))
    return;
  const email = state.user?.email;
  message = 'Resetting, about ten seconds …';
  render();
  await call('POST', '/reset');
  if (email && state.personas.some((p) => p.email === email))
    await signInAs(email);
  else location.reload();
}

function toggle(open = panel.hidden) {
  panel.hidden = !open;
  openButton.hidden = open;
  message = '';
  if (open) load();
}

openButton.addEventListener('click', () => toggle(true));

panel.addEventListener('click', ({ target }) => {
  const button = target.closest('button');
  if (!button) return;
  const { email, happen, mail } = button.dataset;
  if ('close' in button.dataset) return toggle(false);
  if (email) return act(() => signInAs(email));
  if (happen) {
    return act(
      async () =>
        (
          await call('POST', '/happen', {
            what: happen,
            groupId: currentGroup().id,
          })
        ).message,
    );
  }
  if ('endSession' in button.dataset) {
    return act(async () => (await call('POST', '/end-session')).message);
  }
  if (mail) return window.open(`/__dev/mails/${mail}`, '_blank', 'noopener');
  if ('reset' in button.dataset) return act(reset);
  if ('rebuild' in button.dataset) {
    return act(() =>
      call('POST', '/rebuild').then(() => 'The servers run the current code.'),
    );
  }
  if ('clockReset' in button.dataset) {
    setting.set('clock-offset', '');
    location.reload();
  }
});

// `toggle` does not bubble, but it can be caught on the way down.
panel.addEventListener(
  'toggle',
  ({ target }) =>
    setting.set(`closed-${target.dataset.section}`, target.open ? '' : '1'),
  true,
);

panel.addEventListener('change', ({ target }) => {
  const { standing, service } = target.dataset;
  if (standing) {
    const value = target.type === 'checkbox' ? target.checked : target.value;
    return act(async () => {
      await call('POST', '/standing', {
        groupId: currentGroup()?.id,
        [standing]: value,
      });
      // The app reads this right only once, when its live updates connect.
      if (standing === 'superadmin') location.reload();
    });
  }
  if (service) {
    return act(async () => {
      await call('POST', '/services', { id: service, mode: target.value });
      await call('POST', '/resync');
    });
  }
  if ('clock' in target.dataset) {
    const offset = Number(setting.get('clock-offset')) || 0;
    setting.set(
      'clock-offset',
      String(new Date(target.value).getTime() - (Date.now() - offset)),
    );
    return location.reload();
  }
  if ('connection' in target.dataset) {
    setting.set('connection', target.value);
    return location.reload();
  }
  if ('sampleFiles' in target.dataset) {
    setting.set('sample-files', target.checked ? '1' : '');
    return location.reload();
  }
});

let searching;
panel.addEventListener('input', ({ target }) => {
  if (!target.matches('.search')) return;
  clearTimeout(searching);
  searching = setTimeout(async () => {
    const query = target.value.trim();
    const people = query
      ? await call('GET', `/people?q=${encodeURIComponent(query)}`)
      : [];
    panel.querySelector('.people').innerHTML = people
      .map(({ email, name, groups }) =>
        person({ email, name, purpose: groups ?? 'No group' }),
      )
      .join('');
  }, 150);
});

window.addEventListener('keydown', (event) => {
  if (event.altKey && event.code === 'KeyD') {
    event.preventDefault();
    toggle();
  } else if (
    event.key === 'Escape' &&
    !panel.hidden &&
    event.composedPath().includes(host)
  ) {
    toggle(false);
  }
});

new MutationObserver(render).observe(document.documentElement, {
  attributeFilter: ['class'],
});
document.body.append(host);
render();
