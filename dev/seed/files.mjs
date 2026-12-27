/* Seeded files: rows in `assets`, contents in the stand-in for Cloudinary. */
import { docx } from './docx.mjs';
import { pdf } from './pdf.mjs';
import { AVATARS, PHOTOS } from './pictures.mjs';
import { between, id } from './random.mjs';

const PDFS = {
  'pdf-journal': {
    name: 'Lesetagebuch_Hinweise_FINAL_neu(2).pdf',
    pages: [
      {
        title: 'Lesetagebuch: Der Vorleser',
        lines: [
          '1. Deckblatt mit Name und Klasse',
          '2. Inhaltsverzeichnis',
          '3. Mindestens acht Einträge',
          '4. Zu jedem Eintrag: Kapitel, Datum, eigene Gedanken',
          '',
          'Keine Nacherzählung!',
        ],
      },
      {
        title: 'Bewertung',
        lines: [
          'Vollständigkeit   10 Punkte',
          'Eigene Gedanken   15 Punkte',
          'Sprache   10 Punkte',
          'Form   5 Punkte',
        ],
      },
    ],
  },
  'pdf-exam-topics': {
    name: 'themen ka3.pdf',
    pages: [
      {
        title: 'Klassenarbeit Nr. 3: Checkliste',
        lines: [
          'Ich kann ...',
          '- die Scheitelpunktform bestimmen (S. 78-81)',
          '- Nullstellen mit der pq-Formel berechnen (S. 84-86)',
          '- Textaufgaben lösen (S. 90)',
          '',
          'Teil A ohne, Teil B mit Taschenrechner',
        ],
      },
    ],
  },
  'pdf-trip': {
    name: 'Elternbrief Klassenfahrt.pdf',
    pages: [
      {
        title: 'Klassenfahrt nach Hamburg',
        lines: [
          'Liebe Eltern,',
          'vom Montag bis Freitag fährt die Klasse 10b nach Hamburg.',
          'Kosten: 289 Euro, Anzahlung 80 Euro.',
          'Treffpunkt: 7:15 Uhr am Busbahnhof',
        ],
      },
      {
        title: 'Einverständniserklärung',
        lines: [
          'Mein Kind ______________________ darf teilnehmen.',
          'Allergien: ______________________',
          'Schwimmer: ja / nein',
          '',
          'Unterschrift: ______________________',
        ],
      },
      {
        title: 'Packliste',
        lines: [
          'Regenjacke (es regnet immer)',
          'Bettwäsche',
          'Krankenkassenkarte',
          'KEINE Musikboxen',
        ],
      },
    ],
  },
};

const DOCUMENTS = {
  'docx-outline': {
    name: 'Aufbau Charakterisierung.docx',
    title: 'Aufbau einer Charakterisierung',
    lines: [
      'Einleitung: Titel, Autor, Erscheinungsjahr, Figur',
      'Hauptteil: äußere Merkmale, Verhalten, Beziehungen',
      'Schluss: eigene Einschätzung',
    ],
  },
};

export class SeedFiles {
  #rows;
  #store;

  constructor(rows, store) {
    this.#rows = rows;
    this.#store = store;
  }

  /** Stores the file named `file` for one use and returns its asset. */
  add(file, use, uploadedBy, uploadedAt) {
    const common = {
      uploaded_by: uploadedBy,
      uploaded_at: uploadedAt,
      claimed_at: uploadedAt,
    };
    if (file in PDFS) {
      const { name, pages } = PDFS[file];
      return this.#pdf(use, name, pages, 'attachment', common);
    }
    if (file in DOCUMENTS) {
      const { name, title, lines } = DOCUMENTS[file];
      const rendition = this.#pdf(
        `${use}/pdf`,
        null,
        [{ title, lines }],
        'rendition',
        common,
      );
      return this.#put(use, docx([title, ...lines]), {
        ...common,
        extension: 'docx',
        resource_type: 'raw',
        format: 'docx',
        purpose: 'attachment',
        original_name: name,
        rendition_id: rendition,
      });
    }
    const { bytes, width, height } = PHOTOS[file]();
    return this.#put(use, bytes, {
      ...common,
      resource_type: 'image',
      format: 'webp',
      purpose: 'attachment',
      original_name: `IMG_${between(1000, 9999, use)}.jpeg`,
      width,
      height,
    });
  }

  picture(name, purpose, use, uploadedBy, uploadedAt) {
    const { bytes, width, height } = AVATARS[name]();
    return this.#put(use, bytes, {
      uploaded_by: uploadedBy,
      uploaded_at: uploadedAt,
      claimed_at: uploadedAt,
      resource_type: 'image',
      format: 'webp',
      purpose,
      width,
      height,
      folder: purpose === 'user_avatar' ? 'user-pictures' : 'group-pictures',
    });
  }

  #pdf(use, name, pages, purpose, common) {
    const file = pdf(pages);
    return this.#put(use, file.bytes, {
      ...common,
      pages: file.pages,
      resource_type: 'image',
      format: 'pdf',
      purpose,
      original_name: name,
      page_count: pages.length,
      width: 595,
      height: 842,
    });
  }

  #put(use, bytes, { pages, extension, folder = 'tasks', ...row }) {
    const assetId = id('asset', use);
    const stem = `${folder}/${assetId.replaceAll('-', '')}`;
    const publicId = extension ? `${stem}.${extension}` : stem;
    this.#store.put(publicId, bytes, { pages });
    this.#rows.add('assets', {
      id: assetId,
      public_id: publicId,
      byte_size: bytes.length,
      ...row,
    });
    return assetId;
  }
}
