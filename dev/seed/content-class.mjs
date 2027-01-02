/*
 * What a tenth grade writes into its group: typed on a phone between two
 * lessons, half of it unclear a day later. Placeholders: {p} is a page,
 * {n} an exercise number, {u} a unit.
 */

/** Exams behind the class. `lesson` counts back the subject's lessons. */
export const PAST_EXAMS = [
  {
    subject: 'math',
    lesson: 9,
    type: 'written_exam',
    title: 'Klassenarbeit Nr. 2 lineare Funktionen',
    description: 'alles seit den ferien',
    length: 45,
    by: 'jonas',
  },
  {
    subject: 'math',
    lesson: 3,
    type: 'test',
    title: 'kurzer test binomische formeln',
    description: '10 min',
    length: 10,
  },
  {
    subject: 'english',
    lesson: 14,
    type: 'written_exam',
    title: 'Class test No. 1',
    description: 'reading + grammar',
    length: 45,
    by: 'emily',
  },
];

/** Homework of the past weeks, picked from per subject. */
export const HOMEWORK = {
  math: [
    ['S.{p} nr {n}', ''],
    ['Mathe S. {p} Nr. {n}a-d', 'e+f nur für die die wollen'],
    ['AB zuende machen', 'das mit den parabeln'],
    ['mathe ha', 's{p} nr {n} und {n} (nicht die mit stern)'],
    ['Buch S.{p}, {n}, 7, 9', 'Rechenweg!!! er sammelt ein'],
    ['Berichtigung KA', 'mit unterschrift von eltern'],
    ['pq formel lernen', 'wird abgefragt laut hr krämer'],
    ['Arbeitsheft S. {p}', ''],
    ['S. {p} nr. {n} ODER {n}', 'man darf sich aussuchen'],
  ],
  german: [
    ['Kapitel {u} lesen', 'Der Vorleser'],
    ['Charakterisierung fertig schreiben', 'mind. 1 Seite, Hanna oder Michael'],
    ['zitate raussuchen', '5 stück mit seitenzahl'],
    ['Deutsch AB Konjunktiv', ''],
    [
      'Inhaltsangabe überarbeiten',
      'Fr. Berger hat bei fast allen dran geschrieben „Präsens!“',
    ],
    ['buch mitbringen!!!', 'sonst strich'],
    ['Erörterung Einleitung + 1. Argument', 'Thema handyverbot'],
  ],
  english: [
    ['vocab unit {u}', 'learn, test maybe'],
    ['Workbook p. {p} ex. {n}', ''],
    ['wb s.{p}', 'nur die linke seite'],
    ['write a comment (150 words)', 'topic: should school start later'],
    ['englisch text fertig lesen', 'und die 3 fragen drunter'],
    ['if clauses AB', 'type 1-3'],
    ['p.{p} no {n} a) b)', 'in full sentences pls'],
  ],
  biology: [
    ['Bio AB Mitose beschriften', ''],
    ['s.{p} aufg {n}', 'stichpunkte reichen'],
    ['Zelle zeichnen', 'mit bleistift!! nicht mit fineliner'],
    [
      'Steckbrief Erbkrankheit',
      'jeder eine andere, liste hängt im klassenraum',
    ],
  ],
  chemistry: [
    ['Protokoll Versuch {u}', 'hatte jmd die messwerte?'],
    ['chemie s {p} nr {n}', ''],
    ['Reaktionsgleichungen ausgleichen', 'alle auf dem AB bis auf die letzte'],
    ['PSE erste 20 elemente', 'auswendig…'],
  ],
  physics: [
    ['Physik AB {u}', ''],
    ['s. {p} nr {n},{n}', 'formel steht im kasten auf der seite davor'],
    ['ohmsches gesetz aufgaben', 'steht auf dem zettel den er ausgeteilt hat'],
  ],
  history: [
    ['Quelle Seite {p} lesen', '+ fragen 1-3'],
    ['geschichte tabelle fertig', 'Ursachen / Anlass / Folgen'],
    ['Plakat weimarer republik weiter', 'gruppe 3 fehlt noch alles'],
  ],
  geography: [
    ['Klimadiagramm zeichnen', 'von einer stadt die man selber aussucht'],
    ['EK S. {p}', 'nr {n}'],
  ],
  Sowi: [
    ['Zeitungsartikel mitbringen', 'irgendwas mit wirtschaft'],
    ['sowi ab', ''],
    ['Bewerbungsschreiben', 'fertig + ausdrucken'],
  ],
  art: [
    ['bild fertig malen', ''],
    ['Acrylfarben mitbringen', 'und alten kittel/tshirt'],
  ],
  '2. Fremdsprache': [
    ['vocabulaire p. {p}', ''],
    ['verben im imparfait', 'être avoir aller faire'],
    ['Vokabeln Lektion {u}', ''],
    ['Übersetzung zeile 1-{n}', 'bitte schickt mir wer die'],
    ['ejercicio {n} página {p}', ''],
  ],
  religion: [
    ['text lesen + 3 thesen', ''],
    ['Reli mappe abgeben', ''],
  ],
  elective: [
    ['Projekt weiter', 'jeder seinen teil'],
    ['Wpu material mitbringen', ''],
    ['python aufgabe {n}', 'if else'],
  ],
};

/**
 * What is ahead. `lesson` counts the subject's coming lessons, `days` school
 * days instead. `by` is a persona or nobody in particular.
 */
export const UPCOMING = [
  {
    subject: 'math',
    lesson: 1,
    type: 'homework',
    title: 'Mathe S. 84 Nr. 3a-d + 5',
    description: '3e und f sind freiwillig hat er gesagt',
    by: 'jonas',
    files: ['book-math'],
    solvable: true,
    solution: true,
  },
  {
    subject: 'math',
    lesson: 1,
    type: null,
    title: 'mathe s.84 3 und 5',
    description: '',
    by: 'ben',
  },
  {
    subject: 'english',
    lesson: 1,
    type: 'homework',
    title: 'vokabeln unit 4 bis ende!!!',
    description:
      'also von „to achieve“ bis „whereas“\n\nes gibt safe einen test sie hat so geguckt',
    by: 'emily',
  },
  {
    subject: 'german',
    lesson: 1,
    type: 'homework',
    title: 'Der Vorleser Kap. 5-8 lesen',
    description: '',
    by: 'berger',
  },
  {
    subject: 'german',
    lesson: 2,
    type: 'submission',
    title: 'Lesetagebuch abgeben',
    description:
      'Bitte vollständig, mit Deckblatt und Inhaltsverzeichnis. Umfang: mindestens 8 Einträge. Wer am Montag fehlt, gibt es bis 14 Uhr im Sekretariat ab.\n\nBewertet werden:\n- Vollständigkeit\n- eigene Gedanken (keine Nacherzählung!)\n- Rechtschreibung',
    by: 'berger',
    time: 14 * 60,
    files: ['pdf-journal'],
  },
  {
    subject: 'chemistry',
    lesson: 1,
    type: 'submission',
    title: 'PROTOKOLL',
    description: 'von dem versuch mit dem kupfer. gruppenweise eins reicht',
    files: ['notebook-chem', 'board-chem'],
    solvable: true,
  },
  {
    subject: 'biology',
    lesson: 1,
    category: 'exam',
    type: 'test',
    title: 'Bio Test Mitose/Meiose',
    description: 'ab seite 112, OHNE die sache mit den stammbäumen',
    length: 20,
    by: 'jonas',
  },
  {
    subject: 'math',
    lesson: 5,
    category: 'exam',
    type: 'written_exam',
    title: 'Klassenarbeit Nr. 3 quadratische Funktionen',
    description:
      'Themen:\n- Scheitelpunktform\n- Nullstellen (pq!!)\n- Textaufgaben 🙃\n\nTaschenrechner nur im zweiten Teil',
    length: 90,
    by: 'jonas',
    files: ['pdf-exam-topics'],
  },
  {
    subject: '2. Fremdsprache',
    course: 'Franz (Dupont)',
    lesson: 2,
    category: 'exam',
    type: 'oral_exam',
    title: 'Mündliche Prüfung franz',
    description: 'zu zweit, reihenfolge hängt am brett bei 201',
    range: 7,
    inLessons: true,
    length: 15,
  },
  {
    subject: '2. Fremdsprache',
    course: 'Latein Hr. Wolters',
    lesson: 1,
    type: 'homework',
    title: 'Übersetzen Z. 1-12',
    description: 'wer hat das und will tauschen gegen mathe',
    by: 'ben',
  },
  {
    subject: 'history',
    lesson: 3,
    category: 'exam',
    type: 'presentation',
    title: 'referate weimarer republik',
    description:
      'Gruppe 1: Versailler Vertrag (Mia, Ole, Selin)\nGruppe 2: Inflation 1923 (Ben, Kaan, ???)\nGruppe 3: goldene zwanziger\nGruppe 4: hat noch keine gruppe',
    range: 14,
    inLessons: true,
    length: 10,
  },
  {
    subject: 'elective',
    course: 'Informatik',
    lesson: 2,
    type: 'project',
    title: 'Snake in Python (Abgabe als .zip per Mail)',
    description:
      'mindestens: bewegen, essen, game over\n\nextra punkte für highscore. NICHT von chatgpt er merkt das',
    by: 'jonas',
  },
  {
    subject: 'elective',
    course: 'Hauswirtschaft',
    lesson: 1,
    type: 'preparation',
    title: '2,50€ + schürze',
    description: 'es gibt lasagne',
  },
  {
    subject: 'physics',
    lesson: 1,
    type: 'homework',
    title: 'AB Reihen- und Parallelschaltung',
    description: 'nur vorderseite',
    files: ['worksheet-physics'],
    solvable: true,
  },
  {
    subject: 'art',
    lesson: 1,
    type: 'preparation',
    title: 'Schuhkarton mitbringen',
    description: '',
  },
  {
    custom: 'Klassenkasse',
    days: 4,
    type: null,
    title: '12€ für den Ausflug an Jonas',
    description:
      'bar oder paypal. es fehlen noch 9 leute ihr wisst wer ihr seid',
    by: 'jonas',
  },
  {
    custom: 'Klassenfahrt',
    days: 11,
    type: 'submission',
    title: 'Zettel Klassenfahrt unterschrieben',
    description:
      'BEIDE seiten. Allergien eintragen. Ohne Zettel keine Fahrt, das ist kein Witz (O-Ton Berger)',
    by: 'emily',
    files: ['pdf-trip'],
  },
  {
    subject: 'geography',
    lesson: 2,
    type: 'homework',
    title: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    description: 'sorry mein kleiner bruder. ek s. 57 nr 2',
    by: 'ben',
  },
  {
    subject: 'english',
    lesson: 4,
    category: 'exam',
    type: 'written_exam',
    title: 'Class test No. 2',
    description:
      'listening + reading + writing\ntext type: comment\nhttps://learnenglish.britishcouncil.org zum üben',
    length: 90,
  },
  {
    subject: 'biology',
    lesson: 1,
    type: null,
    title: 'karteikarten mitose/meiose',
    description: 'die von letzter woche nochmal',
    by: 'jonas',
    private: true,
  },
  {
    subject: 'math',
    lesson: 2,
    category: 'exam',
    type: 'test',
    title: 'test nachschreiben',
    description: 'raum 204, nach der 6.',
    by: 'emily',
    private: true,
  },
];

/**
 * A note is about one of its subject's last lessons, picked in turn. `lesson`
 * counts those itself, `ahead` the coming ones; `lesson: 0` is about none.
 */
export const NOTES = [
  {
    subject: 'math',
    title: 'Scheitelpunktform (WICHTIG für KA)',
    content:
      '### Normalform → Scheitelpunktform\n\nf(x) = x² + px + q\n\n1. Hälfte von p nehmen, quadrieren\n2. dazu und wieder abziehen\n3. binomische formel\n\nBeispiel: x² - 6x + 5 = (x - 3)² - 4  → S(3|-4)\n\n**VORZEICHEN DREHT SICH IN DER KLAMMER UM**',
    by: 'jonas',
    files: ['board-math'],
  },
  {
    subject: 'math',
    title: 'pq formel',
    content:
      'x1/2 = -p/2 ± √((p/2)² - q)\n\nwenn unter der wurzel minus → keine lösung',
  },
  {
    subject: 'math',
    title: 'tafelbild mittwoch',
    content: '',
    files: ['board-math-2'],
    by: 'emily',
  },
  {
    subject: 'math',
    title: 'taschenrechner tricks',
    content: '- MODE 5 3 → löst quadratische gleichungen\n- er weiß davon',
    by: 'ben',
  },
  {
    subject: 'german',
    title: 'Figuren',
    content:
      '| Figur | was |\n| --- | --- |\n| Michael Berg | 15, später Jurist, erzählt |\n| Hanna Schmitz | 36, Schaffnerin, **Analphabetin (kommt erst später raus!)** |\n| Sophie | mag Michael, aus der Schule |\n\nHanna will immer dass er ihr vorliest BEVOR …ihr wisst schon',
    by: 'emily',
  },
  {
    subject: 'german',
    title: 'Aufbau Charakterisierung',
    content:
      'Einleitung: Titel, Autor (Bernhard Schlink), Jahr (1995), wer\n\nHauptteil: außen → innen, immer mit Zitat (S. xy, Z. xy)\n\nSchluss: eigene Meinung zur Figur\n\nIMMER PRÄSENS',
    by: 'berger',
    files: ['docx-outline'],
  },
  {
    subject: 'biology',
    title: 'Mitose phasen',
    content:
      'IPMAT\n- **I**nterphase\n- **P**rophase\n- **M**etaphase → Mitte\n- **A**naphase → auseinander\n- **T**elophase\n\nam ende 2 gleiche zellen (diploid)',
    files: ['notebook-bio'],
  },
  {
    subject: 'biology',
    title: 'unterschied mitose meiose',
    content:
      'mitose 2 zellen, meiose 4. meiose nur für keimzellen. crossing over = nur meiose',
    by: 'jonas',
  },
  {
    subject: 'chemistry',
    title: 'versuch kupfer+schwefel',
    content:
      'Beobachtung: glüht, wird schwarz/blau, stinkt\n\nmesswerte hat gruppe 2',
    files: ['board-chem-2'],
  },
  {
    subject: 'english',
    title: 'comment useful phrases',
    content:
      'In my opinion …\nOn the one hand … on the other hand\nFurthermore / Moreover\nTo sum up\n\nNOT „I mean“ (she hates it)',
    by: 'emily',
  },
  {
    subject: 'english',
    title: 'if clauses',
    content:
      'type 1: if + simple present → will\ntype 2: if + simple past → would\ntype 3: if + past perfect → would have + 3. form',
  },
  {
    subject: 'history',
    title: 'Krisenjahr 1923',
    content:
      '1. Ruhrbesetzung (Jan)\n2. Hyperinflation: 1 Brot = 200 Mrd Mark\n3. Hitlerputsch 9. Nov\n4. Rentenmark\n\n→ frage in der arbeit: „Warum überlebte die Republik?“',
    files: ['slide-history'],
  },
  {
    subject: 'physics',
    title: 'U = R * I',
    content:
      'reihe: R = R1 + R2, I überall gleich\nparallel: U überall gleich, 1/R = 1/R1 + 1/R2',
    by: 'jonas',
    files: ['worksheet-physics-2'],
  },
  {
    subject: '2. Fremdsprache',
    course: 'Franz (Dupont)',
    title: 'imparfait endungen',
    content: 'ais ais ait ions iez aient\n\nstamm von nous form',
  },
  {
    subject: '2. Fremdsprache',
    course: 'Latein Hr. Wolters',
    title: 'ablativus absolutus????',
    content:
      'nomen im ablativ + partizip im ablativ. übersetzt man mit nachdem / als / weil\n\nich check es nicht',
    by: 'ben',
  },
  {
    subject: 'elective',
    course: 'Informatik',
    title: 'pygame gerüst',
    content:
      '```python\nimport pygame\npygame.init()\nscreen = pygame.display.set_mode((600, 400))\nrunning = True\nwhile running:\n    for event in pygame.event.get():\n        if event.type == pygame.QUIT:\n            running = False\n    pygame.display.flip()\n```',
    by: 'jonas',
  },
  {
    custom: 'Klassenfahrt',
    title: 'Zimmerverteilung (stand jetzt)',
    content:
      'Zimmer 1: Mia, Selin, emily, Lea\nZimmer 2: Jonas, Ben, Ole, Can\nZimmer 3: ???\n\nbitte NICHT mehr umtragen ohne zu fragen',
    by: 'emily',
  },
  {
    subject: 'math',
    lesson: 12,
    title: 'Steigungsdreieck',
    content:
      'm = (y2 - y1) / (x2 - x1)\n\nnach rechts UND nach oben, nicht andersrum',
    by: 'emily',
  },
  {
    subject: 'math',
    lesson: 13,
    title: 'y = mx + b',
    content: 'm steigung, b wo sie die y achse schneidet',
  },
  {
    subject: 'math',
    ahead: 1,
    title: 'nächste stunde ohne taschenrechner',
    content: 'hat er ganz am ende gesagt, er will kopfrechnen üben',
    by: 'emily',
  },
  {
    subject: 'english',
    lesson: 0,
    title: 'Theater: An Inspector Calls',
    content:
      'wir waren mit ihr im english theatre. merken für die arbeit:\n- jeder von den birlings ist ein bisschen schuld\n- sheila ändert sich, die eltern nicht\n- der inspector redet am ende vom krieg („fire and blood and anguish“)\n\nprogrammheft hat emily',
    by: 'emily',
  },
];

/** `ago` in hours. */
export const ANNOUNCEMENTS = [
  {
    ago: 3,
    by: 'emily',
    important: true,
    text: 'mathe raum heißt jetzt B207 nicht B204!!! nur diese woche',
  },
  {
    ago: 20,
    by: 'jonas',
    text: 'wer hat das bio AB und kann es hochladen, danke',
  },
  {
    ago: 30,
    by: 'berger',
    important: true,
    text: 'Liebe 10b, am Freitag treffen wir uns zur ersten Stunde direkt in der Aula (Berufsinformation der Agentur für Arbeit). Bitte pünktlich und mit Stift. Die Anwesenheit wird kontrolliert.\n\nViele Grüße\nS. Berger',
  },
  {
    ago: 52,
    by: 'jonas',
    text: 'klassenkasse: es fehlen immer noch 9 leute. 12€. bitte',
  },
  { ago: 75, by: 'emily', text: 'sport morgen DRAUSSEN also jacke' },
  {
    ago: 101,
    by: 'emily',
    text: 'hab ausversehen den stundenplan verstellt, sollte wieder gehen',
  },
  {
    ago: 150,
    by: 'berger',
    text: 'Elternsprechtag: Termine können bis Ende der Woche über das Sekretariat gebucht werden.',
  },
  { ago: 190, by: 'jonas', text: 'Foto von der tafel ist in den notizen 👍' },
  { ago: 260, by: 'emily', important: true, text: 'HR KRÄMER IST KRANK' },
  { ago: 330, by: 'emily', text: 'doch nicht' },
  {
    ago: 420,
    by: 'jonas',
    text: 'Umfrage Abschlussshirt: https://example.com/abstimmung-10b Farbe bitte bis sonntag, sonst wird es beige',
  },
  {
    ago: 610,
    by: 'berger',
    text: 'Die Bücherei bittet um Rückgabe aller Exemplare von „Andorra“. Aus unserer Klasse fehlen sechs.',
  },
];

/**
 * Changes to the timetable per week: 0 is this one. `lesson` is
 * `[day, slot]` of the lesson changed.
 */
export const CHANGES = [
  { week: 0, lesson: [1, 3], room: 'B207' },
  { week: 0, lesson: [2, 5], cancelled: true },
  { week: 0, lesson: [3, 3], subject: 'math', room: 'B204' },
  { week: 0, lesson: [4, 1], room: 'N101' },
  { week: 0, lesson: [5, 6], cancelled: true },
  { week: 1, lesson: [1, 5], cancelled: true },
  { week: 1, lesson: [2, 3], to: [2, 7], room: 'N012' },
  { week: 1, lesson: [3, 1], room: 'B207' },
  { week: 1, lesson: [4, 8], course: 'Informatik', cancelled: true },
  { week: 1, lesson: [5, 3], subject: 'Berufsberatung', room: 'Aula' },
  { week: -1, lesson: [1, 6], cancelled: true },
  { week: -1, lesson: [4, 4], subject: 'german' },
  { week: -2, lesson: [3, 5], cancelled: true },
  { week: -3, lesson: [2, 1], course: 'Franz (Dupont)', cancelled: true },
];
