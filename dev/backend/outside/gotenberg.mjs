/* Gotenberg: answers every office document with the same small PDF. */
import { readForm } from './http.mjs';
import { pdf } from '../../seed/pdf.mjs';

export const modes = {
  works: 'Works',
  slow: 'Slow',
  fails: 'Cannot convert',
  down: 'Unreachable',
};

export async function handle({ request, response, mode }) {
  const form = await readForm(request);
  if (mode === 'fails') {
    return response
      .writeHead(400)
      .end('LibreOffice failed to process a document');
  }
  const { bytes } = pdf([
    {
      title: form.get('files')?.name ?? 'Document',
      lines: [
        'The local stack does not run LibreOffice,',
        'so this page stands in for the document.',
      ],
    },
  ]);
  response.writeHead(200, { 'content-type': 'application/pdf' }).end(bytes);
}
