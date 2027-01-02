/* One group with its subjects, timetable and members, and what they add. */
import {
  addDays,
  atMinute,
  currentMonday,
  isoDay,
  occurrences,
  slotStart,
} from './calendar.mjs';
import { between, chance, id, pick } from './random.mjs';

const HOUR_MS = 3_600_000;
const ROLES = { admin: 2, moderator: 3, user: 4 };

export class GroupSeed {
  /**
   * `members` are `{ user, role }`; the first is the owner. `files` stores
   * what tasks and notes carry. `timetable` is the one in effect now;
   * `earlier` and `next` are `{ timetable, weeks }` before and after it.
   */
  constructor(
    rows,
    { key, now, files, members, timetable, earlier, next, ageDays, ...group },
  ) {
    this.rows = rows;
    this.key = key;
    this.id = id('group', key);
    this.now = now;
    this.files = files;
    this.members = members;
    this.timetable = timetable ?? { subjects: [], lessons: [] };
    this.lessonIds = new Set();
    this.createdAt = new Date(now.getTime() - ageDays * 24 * HOUR_MS);
    // The week people look at is an A week, whenever the data is filled in.
    this.abWeeks = this.timetable.lessons.some(({ abWeek }) => abWeek)
      ? [{ from: isoDay(currentMonday(now)), week: 'A' }]
      : null;

    rows.add('groups', {
      id: this.id,
      owner_id: members[0].user.id,
      created_at: this.createdAt,
      holiday_country: 'DE',
      holiday_subdivision: 'DE-NW',
      ab_weeks: this.abWeeks,
      ...group,
    });
    this.#addSubjects();
    const mondayIn = (weeks) => addDays(currentMonday(now), weeks * 7);
    const daysBefore = (date, days) => addDays(date, -days);
    if (earlier) {
      const start = mondayIn(-earlier.weeks);
      this.#addTimetable(earlier.timetable, null, this.createdAt);
      this.#addTimetable(this.timetable, start, daysBefore(start, 3));
    } else {
      this.#addTimetable(this.timetable, null, this.createdAt);
    }
    if (next) {
      this.#addTimetable(
        next.timetable,
        mondayIn(next.weeks),
        daysBefore(now, 2),
      );
    }
    this.#addMembers();
  }

  #addSubjects() {
    for (const { name, category, courses } of this.timetable.subjects) {
      this.rows.add('subjects', {
        id: this.subjectId(name),
        name,
        category,
        tenant_id: this.id,
      });
      for (const course of courses ?? []) {
        this.rows.add('courses', {
          id: this.courseId(name, course.name),
          name: course.name,
          subject_id: this.subjectId(name),
          tenant_id: this.id,
          course_type: course.type ?? null,
        });
      }
    }
  }

  /** `start` is null for the group's first. */
  #addTimetable({ config, schoolDays, lessons }, start, enteredAt) {
    const timetableId = id('timetable', this.key, start ? isoDay(start) : '');
    this.rows.add('timetables', {
      id: timetableId,
      tenant_id: this.id,
      starts_on: start && isoDay(start),
      ...(config && { schedule_config: config }),
      ...(schoolDays && { school_days: schoolDays }),
      has_ab_weeks: Boolean(this.abWeeks),
      created_at: enteredAt,
    });
    for (const lesson of lessons) {
      const lessonId = this.lessonId(lesson);
      if (!this.lessonIds.has(lessonId)) {
        this.lessonIds.add(lessonId);
        this.rows.add('lessons', {
          id: lessonId,
          tenant_id: this.id,
          day: lesson.day,
          subject_id: lesson.subject && this.subjectId(lesson.subject),
          course_id:
            lesson.course && this.courseId(lesson.subject, lesson.course),
          is_dalton: Boolean(lesson.dalton),
        });
      }
      this.rows.add('timetable_lessons', {
        timetable_id: timetableId,
        lesson_id: lessonId,
        tenant_id: this.id,
        slot: lesson.slot,
        duration: lesson.duration,
        room: lesson.room,
        ab_week: lesson.abWeek ?? null,
      });
    }
  }

  #addMembers() {
    this.members.forEach(({ user, role = 'user', setUp = true, muted }, i) => {
      // Nearly everyone joins in the evening of the first days.
      const joined = new Date(
        Math.min(
          this.createdAt.getTime() +
            (i === 0 ? 0 : 1 + chance(this.key, i, 'joined') ** 4 * 900) *
              HOUR_MS,
          this.now.getTime() - HOUR_MS,
        ),
      );
      this.rows.add('user_roles', {
        user_id: user.id,
        tenant_id: this.id,
        role_id: i === 0 ? ROLES.admin : ROLES[role],
        assigned_at: joined,
        done_course_setup: setUp,
        personalized:
          Boolean(user.for) || chance(user.id, 'personalized') < 0.85,
      });
      if (muted) {
        this.rows.add('group_mutes', {
          tenant_id: this.id,
          user_id: user.id,
          muted_by: this.members[0].user.id,
        });
      }
      if (setUp) this.#pickCourses(user);
    });
  }

  #pickCourses(user) {
    const enroll = (subject, course) =>
      this.rows.add('user_courses', {
        user_id: user.id,
        subject_id: this.subjectId(subject),
        course_id: this.courseId(subject, course),
      });
    if (this.timetable.bars) {
      const taken = new Set();
      this.timetable.bars.forEach(({ courses }, bar) => {
        const offered = courses.filter(([subject]) => !taken.has(subject));
        const [subject, course] = pick(offered, this.key, user.id, bar) ?? [];
        // Some keep a bar free.
        if (!subject || (bar > 5 && chance(user.id, bar, 'free') < 0.2)) return;
        taken.add(subject);
        enroll(subject, course);
      });
      return;
    }
    for (const { name, category, courses } of this.timetable.subjects) {
      const skips = category === 'extra' && chance(user.id, name) < 0.6;
      if (!courses || skips) continue;
      enroll(name, pick(courses, this.key, user.id, name).name);
    }
  }

  subjectId = (name) => id('subject', this.key, name.toLowerCase());
  courseId = (subject, course) =>
    id('course', this.key, subject.toLowerCase(), course.toLowerCase());
  /** `sameAs` is the slot of the lesson it was under the timetable of now. */
  lessonId = ({ day, slot, sameAs, subject, course }) =>
    id(
      'lesson',
      this.key,
      day,
      sameAs ?? slot,
      subject ?? 'dalton',
      course ?? '',
    );

  lessonsOf(subject, course) {
    return this.timetable.lessons.filter(
      (lesson) =>
        lesson.subject === subject && (!course || lesson.course === course),
    );
  }

  #occurrences(lessons, count, options) {
    return occurrences(lessons, this.now, count, {
      abWeeks: this.abWeeks,
      ...options,
    });
  }

  memberIds(...seed) {
    return this.members
      .filter((_, i) => chance(this.key, ...seed, i) < 0.6)
      .map(({ user }) => user.id);
  }

  author(key, ...seed) {
    const named = this.members.find(({ user }) => user.key === key);
    // A few write most of what a group has.
    const active = this.members.slice(0, 12).filter(({ muted }) => !muted);
    return (named ?? pick(active, this.key, ...seed, 'author')).user.id;
  }

  /**
   * `due`: `{ date, time }`, the time in minutes, else the start of the
   * lesson when `lesson` is set.
   */
  addTask(name, task) {
    const taskId = id('task', this.key, name);
    const createdBy = this.author(task.by, name);
    this.rows.add('items', {
      id: taskId,
      tenant_id: this.id,
      category: task.category ?? 'assignment',
      type: task.type ?? null,
      title: task.title,
      description: task.description ?? '',
      subject_id: task.subject ? this.subjectId(task.subject) : null,
      course_id: task.course ? this.courseId(task.subject, task.course) : null,
      custom_subject: task.custom ?? null,
      due_date: task.due,
      due_time_kind: task.time ? 'time' : task.atLesson ? 'lesson' : null,
      due_time_mins: task.time ?? null,
      due_latest_date: task.range
        ? isoDay(addDays(task.due, task.range))
        : null,
      individual_in_lessons: task.range ? Boolean(task.inLessons) : null,
      length_mins: task.length ?? null,
      solvable: Boolean(task.solvable),
      created_by: createdBy,
      visible_to: task.private ? createdBy : null,
      created_at: task.createdAt,
      updated_at: task.createdAt,
    });
    this.rows.add('user_activity', {
      user_id: createdBy,
      type: 'item:create',
      meta: {
        id: taskId,
        category: task.category ?? 'assignment',
        type: task.type ?? null,
      },
      created_at: task.createdAt,
    });
    if (task.solution) {
      this.rows.add('item_solutions', {
        item_id: taskId,
        length: 'standard',
        solution: task.solution,
        generated_at: new Date(task.createdAt.getTime() + HOUR_MS),
      });
    }
    (task.files ?? []).forEach((file, i) => {
      this.rows.add('item_attachments', {
        item_id: taskId,
        asset_id: this.files.add(
          file,
          `${taskId}/${i}`,
          createdBy,
          task.createdAt,
        ),
        created_by: createdBy,
        created_at: task.createdAt,
      });
    });
    return { id: taskId, due: task.due, createdAt: task.createdAt };
  }

  /** Who ticked the task off, pinned it or put it away. */
  addMarks(task, share) {
    const end = Math.min(this.now.getTime(), task.due.getTime() + 8 * HOUR_MS);
    const span = end - task.createdAt.getTime();
    if (span <= 0) return;
    for (const { user } of this.members) {
      const luck = (what) => chance(task.id, user.id, what);
      if (luck('done') < share) {
        this.rows.add('keep_checked', {
          item_id: task.id,
          user_id: user.id,
          // Most things get done the evening before.
          checked_at: new Date(
            task.createdAt.getTime() + span * luck('when') ** 0.3,
          ),
        });
      } else if (luck('pinned') < 0.05 && task.due > this.now) {
        this.rows.add('pinned_items', { item_id: task.id, user_id: user.id });
      } else if (luck('archived') < 0.03) {
        this.rows.add('user_item_visibility', {
          item_id: task.id,
          user_id: user.id,
          status: 'archived',
        });
      }
    }
  }

  /** Tasks ahead, due in one of their subject's next lessons. */
  addUpcoming(tasks) {
    tasks.forEach((task, i) => {
      const lessons = task.subject
        ? this.lessonsOf(task.subject, task.course)
        : [];
      const due = task.subject
        ? (this.#occurrences(lessons, task.lesson).at(-1)?.date ??
          addDays(this.now, task.lesson * 3))
        : addDays(this.now, task.days);
      const hoursAgo = between(2, 90, this.key, i, task.title);
      const added = this.addTask(`ahead/${i}`, {
        ...task,
        due,
        atLesson: lessons.length > 0 && !task.time && !task.range,
        createdAt: new Date(this.now.getTime() - hoursAgo * HOUR_MS),
      });
      if (!task.private) this.addMarks(added, 0.16);
    });
  }

  /** Exams taken in one of their subject's past lessons. */
  addPastExams(exams) {
    exams.forEach((exam, i) => {
      const { date: due } = this.#occurrences(
        this.lessonsOf(exam.subject, exam.course),
        exam.lesson,
        { past: true },
      ).at(-1);
      const added = this.addTask(`past-exam/${i}`, {
        ...exam,
        category: 'exam',
        due,
        atLesson: true,
        createdAt: atMinute(addDays(due, -14), 15 * 60),
      });
      this.addMarks(added, 0.9);
    });
  }

  /** Homework of the past `weeks`, from `[title, description]` per subject. */
  addPastHomework(pool, weeks) {
    for (const [subject, tasks] of Object.entries(pool)) {
      const courses = this.timetable.subjects.find(
        (s) => s.name === subject,
      )?.courses;
      for (const course of courses?.map((c) => c.name) ?? [undefined]) {
        const lessons = this.lessonsOf(subject, course);
        const past = this.#occurrences(
          lessons,
          weeks * new Set(lessons.map((l) => l.day)).size,
          { past: true },
        );
        past.slice(1).forEach(({ date, lesson }, i) => {
          const seed = [this.key, subject, course, i];
          const start = atMinute(
            date,
            slotStart(this.timetable.config, lesson.day, lesson.slot),
          );
          const gaveHomework =
            chance(...seed, 'given') < (courses ? 0.3 : 0.48);
          this.#recordHomework({
            subject,
            course,
            date,
            lesson,
            start,
            gaveHomework,
            next: past[i].date,
          });
          if (!gaveHomework) return;
          const [title, description] = pick(tasks, ...seed, 'text').map(
            (text) =>
              text
                .replace(/\{p\}/g, () => between(12, 188, ...seed, 'page'))
                .replace(/\{u\}/g, () => between(2, 7, ...seed, 'unit'))
                .replace(/\{n\}/g, (_, at) => between(1, 14, ...seed, at)),
          );
          const createdAt = new Date(
            start.getTime() + between(40, 460, ...seed, 'minutes') * 60_000,
          );
          const task = this.addTask(
            `past/${subject}/${course}/${isoDay(date)}`,
            {
              subject,
              course,
              title,
              description,
              type: chance(...seed, 'type') < 0.7 ? 'homework' : null,
              due: past[i].date,
              atLesson: true,
              createdAt,
            },
          );
          // What nobody ticked off in time gets cleared up weeks later.
          this.addMarks(task, i > 6 ? 0.97 : 0.7);
        });
      }
    }
  }

  /** What suggestions learned from the lesson: whether it gave homework. */
  #recordHomework({
    subject,
    course,
    date,
    lesson,
    start,
    gaveHomework,
    next,
  }) {
    const recordId = id(
      'homework',
      this.key,
      this.lessonId(lesson),
      isoDay(date),
    );
    this.rows.add('homework_lessons', {
      id: recordId,
      tenant_id: this.id,
      lesson_id: this.lessonId(lesson),
      lesson_date: isoDay(date),
      subject_id: this.subjectId(subject),
      course_id: course ? this.courseId(subject, course) : null,
      starts_at: start,
      next_lesson_at: next,
      outcome: gaveHomework ? 'homework' : 'none',
      settled_at: next,
    });
    for (const { user } of this.members.slice(0, 12)) {
      if (chance(recordId, user.id) > 0.12) continue;
      const right = chance(recordId, user.id, 'right') < 0.85;
      this.rows.add('homework_answers', {
        homework_lesson_id: recordId,
        user_id: user.id,
        answer: gaveHomework === right ? 'yes' : 'no',
        answered_at: new Date(start.getTime() + 2 * HOUR_MS),
      });
    }
  }

  addNotes(notes) {
    notes.forEach((note, i) => {
      const noteId = id('note', this.key, i);
      const createdBy = this.author(note.by, 'note', i);
      const about = note.subject
        ? this.#occurrences(
            this.lessonsOf(note.subject, note.course),
            note.ahead ?? note.lesson ?? 1 + (i % 7),
            { past: !note.ahead },
          ).at(-1)
        : undefined;
      const createdAt =
        about && !note.ahead
          ? atMinute(about.date, between(560, 1290, noteId))
          : new Date(
              this.now.getTime() -
                (note.ahead ? between(2, 20, noteId) : (i + 1) * 31) * HOUR_MS,
            );
      this.rows.add('notes', {
        id: noteId,
        tenant_id: this.id,
        subject_id: note.subject ? this.subjectId(note.subject) : null,
        course_id: note.course
          ? this.courseId(note.subject, note.course)
          : null,
        custom_subject: note.custom ?? null,
        title: note.title,
        content: note.content,
        lesson_id: about ? this.lessonId(about.lesson) : null,
        lesson_date: about ? isoDay(about.date) : null,
        created_by: createdBy,
        created_at: createdAt,
        updated_at: createdAt,
      });
      this.rows.add('user_activity', {
        user_id: createdBy,
        type: 'note:create',
        meta: { id: noteId },
        created_at: createdAt,
      });
      (note.files ?? []).forEach((file, n) => {
        this.rows.add('note_attachments', {
          note_id: noteId,
          asset_id: this.files.add(
            file,
            `${noteId}/${n}`,
            createdBy,
            createdAt,
          ),
          created_by: createdBy,
          created_at: createdAt,
        });
      });
    });
  }

  addAnnouncements(announcements) {
    announcements.forEach(({ ago, by, important = false, text }, i) => {
      const announcementId = id('announcement', this.key, i);
      const createdAt = new Date(this.now.getTime() - ago * HOUR_MS);
      const createdBy = this.author(by, 'announcement', i);
      this.rows.add('announcements', {
        id: announcementId,
        tenant_id: this.id,
        content: text,
        important,
        created_by: createdBy,
        created_at: createdAt,
        updated_at: createdAt,
      });
      for (const { user } of this.members) {
        // The longer ago, the more have read it. Of the personas only Ben has
        // unread ones, so that they do not cover every page after a reset.
        const read = user.for
          ? user.key !== 'ben' || ago > 60
          : user.id === createdBy ||
            chance(announcementId, user.id) < 0.9 - 3 / (ago + 3);
        if (!read) continue;
        this.rows.add('user_announcement_read_status', {
          user_id: user.id,
          announcement_id: announcementId,
        });
      }
    });
  }

  /** Days with shorter lessons, counted from the Monday of this week. */
  addShortDays(days) {
    for (const day of days) {
      const date = isoDay(addDays(currentMonday(this.now), day));
      this.rows.add('short_days', {
        tenant_id: this.id,
        start_date: date,
        end_date: date,
      });
    }
  }

  addChanges(changes) {
    const monday = currentMonday(this.now);
    for (const {
      week,
      lesson: [day, slot],
      course,
      to,
      ...change
    } of changes) {
      const lesson = this.timetable.lessons.find(
        (l) =>
          l.day === day && l.slot === slot && (!course || l.course === course),
      );
      this.rows.add('schedule_subs', {
        lesson_id: this.lessonId(lesson),
        tenant_id: this.id,
        course_id: course ? this.courseId(lesson.subject, course) : null,
        week_start: isoDay(addDays(monday, week * 7)),
        day: to ? String(to[0]) : null,
        slot: to?.[1] ?? null,
        duration: to ? lesson.duration : null,
        subject: change.subject ?? null,
        room: change.room ?? null,
        cancelled: change.cancelled ?? false,
        created_at: new Date(
          this.now.getTime() - between(1, 30, week, day, slot) * HOUR_MS,
        ),
      });
    }
  }
}
