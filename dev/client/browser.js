/*
 * What the dev panel changes in the browser alone: the clock, the connection
 * and file pickers. A classic script, so it runs before the app.
 */
(() => {
  const setting = (name) => localStorage.getItem(`olauda-dev:${name}`);

  const offset = Number(setting('clock-offset')) || 0;
  if (offset) {
    const RealDate = Date;
    const now = () => RealDate.now() + offset;
    window.Date = class extends RealDate {
      constructor(...args) {
        if (args.length === 0) super(now());
        else super(...args);
      }
      static now = now;
    };
  }

  const connection = setting('connection');
  if (connection) {
    const realFetch = window.fetch;
    window.fetch = async (input, init) => {
      const url = new URL(
        input instanceof Request ? input.url : input,
        location.href,
      );
      if (!/^\/(api|auth)\//.test(url.pathname)) return realFetch(input, init);
      if (connection === 'offline') throw new TypeError('Failed to fetch');
      if (connection === 'failing') {
        return Response.json(
          { error: 'Internal server error' },
          { status: 500 },
        );
      }
      await new Promise((resolve) => setTimeout(resolve, 2500));
      return realFetch(input, init);
    };
  }

  if (setting('sample-files')) {
    const drawWorksheet = async () => {
      const canvas = Object.assign(document.createElement('canvas'), {
        width: 1200,
        height: 1600,
      });
      const draw = canvas.getContext('2d');
      draw.fillStyle = '#f7f7f5';
      draw.fillRect(0, 0, 1200, 1600);
      draw.fillStyle = '#222';
      draw.font = '700 48px sans-serif';
      draw.fillText(
        `Arbeitsblatt ${1 + Math.floor(Math.random() * 40)}`,
        110,
        170,
      );
      draw.font = '32px sans-serif';
      [
        '1. Bestimme die Nullstellen.',
        '    a) f(x) = x² − 6x + 5',
        '    b) f(x) = x² + 2x − 8',
        '2. Zeichne beide Graphen.',
      ].forEach((line, i) => {
        draw.fillText(line, 110, 290 + i * 80);
      });
      const blob = await new Promise((resolve) =>
        canvas.toBlob(resolve, 'image/jpeg', 0.9),
      );
      return new File([blob], 'IMG_4711.jpg', { type: 'image/jpeg' });
    };
    const realClick = HTMLInputElement.prototype.click;
    HTMLInputElement.prototype.click = function click() {
      if (this.type !== 'file') return realClick.call(this);
      drawWorksheet().then((file) => {
        const files = new DataTransfer();
        files.items.add(file);
        this.files = files.files;
        this.dispatchEvent(new Event('input', { bubbles: true }));
        this.dispatchEvent(new Event('change', { bubbles: true }));
      });
    };
  }
})();
