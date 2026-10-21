// The site has one address: a request to www.olauda.com is sent to the same
// page on olauda.com, so links, bookmarks and search engines agree on it.
export default defineEventHandler((event) => {
  const host = getRequestHost(event, { xForwardedHost: true });
  if (!host.startsWith('www.')) return;

  const url = getRequestURL(event, { xForwardedHost: true });
  url.protocol = 'https:';
  url.host = host.slice('www.'.length);
  return sendRedirect(event, url.href, 301);
});
