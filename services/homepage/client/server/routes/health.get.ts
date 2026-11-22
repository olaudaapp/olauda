// The container's health check: answers once the server takes requests,
// without rendering a page.
export default defineEventHandler(() => ({ status: 'ok' }));
