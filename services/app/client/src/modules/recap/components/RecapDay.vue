<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { NotebookText } from '@lucide/vue';
import { collapseHeight } from '@/common/utils/collapse';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import NoteRow from '@/modules/notes/components/NoteRow.vue';
import {
  isRecapEmpty,
  type RecapDay,
  type RecapLesson,
} from '@/modules/recap/utils/recapContent';
import { useScheduleDisplay } from '@/modules/schedule/composables/useScheduleDisplay';
import { scheduleLessonRoute } from '@/modules/schedule/utils/routes';
import { parseIsoDate } from '@/modules/schedule/utils/weekday';
import RecapTask from './RecapTask.vue';

const props = defineProps<{
  day: RecapDay;
  /** Its schedule changes are yet to load. */
  loading?: boolean;
}>();

const emit = defineEmits<{ archiveTask: [id: string] }>();

const { t, locale } = useI18n();
const groupId = useGroupPageId();
const { getDisplayName } = useScheduleDisplay();

const heading = computed(() =>
  new Intl.DateTimeFormat(locale.value, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(parseIsoDate(props.day.date)),
);

const periodsOf = ({ firstSlot, lastSlot }: RecapLesson) =>
  firstSlot === lastSlot ? `${firstSlot}` : `${firstSlot}–${lastSlot}`;

const namesOf = ({ lessons }: RecapLesson) => [
  ...new Set(lessons.map(getDisplayName)),
];

const hasItems = ({ notes, tasks }: Pick<RecapLesson, 'notes' | 'tasks'>) =>
  notes.length > 0 || tasks.length > 0;

const isEmpty = computed(() => isRecapEmpty(props.day));

const blocks = computed(() => [
  ...props.day.lessons.map((lesson) => {
    const names = namesOf(lesson);
    return {
      key: `${lesson.firstSlot}`,
      lesson,
      name: names.join(', '),
      items: lesson,
      // Which of parallel lessons something is from still has to be said, and
      // what is from a lesson given over to another subject.
      namesSubject:
        names.length === 1 &&
        !lesson.lessons.some(
          ({ isSubstitutedSubject }) => isSubstitutedSubject,
        ),
    };
  }),
  ...(hasItems(props.day.others)
    ? [
        {
          key: 'others',
          lesson: null,
          name: t('recap.others'),
          items: props.day.others,
          namesSubject: false,
        },
      ]
    : []),
]);

const SKELETON_ROWS = 5;
</script>

<!-- One missed day: its lessons, each with what the group has from it. The
     lessons are muted, so what there is to read and do stands out. Numbers,
     checkboxes and note icons share the gutter, and every text starts on one
     line. -->
<template>
  <section class="flex flex-col pb-8">
    <h2 class="mb-2 text-xl first-letter:uppercase">{{ heading }}</h2>

    <div v-if="loading" class="flex flex-col gap-5 pt-2" aria-busy="true">
      <BaseSkeleton
        v-for="row in SKELETON_ROWS"
        :key="row"
        width="[55%]"
        height="20px"
      />
    </div>
    <ol v-else class="-mx-4 my-0 flex list-none flex-col p-0 md:-mx-3">
      <li
        v-for="{ key, lesson, name, items, namesSubject } in blocks"
        :key="key"
        :class="{ 'pb-3': hasItems(items) }"
      >
        <RouterLink
          v-if="lesson"
          :to="scheduleLessonRoute(groupId, day.date, lesson.lessons[0]!.id)"
          class="flex min-w-0 items-baseline rounded-none px-4 pt-2 text-base text-on-ghost-muted transition-hover md:rounded-xl md:px-3 [@media(hover:hover)]:hover:bg-ghost-hover active:bg-ghost-hover press:bg-ghost-press"
          :class="hasItems(items) ? 'pb-1' : 'pb-2'"
        >
          <span class="w-8 shrink-0 text-sm whitespace-nowrap tabular-nums">
            {{ periodsOf(lesson) }}
          </span>
          <span
            class="min-w-0 flex-1 truncate font-medium"
            :class="{ 'line-through': lesson.isCancelled }"
          >
            {{ name }}
          </span>
          <span
            v-if="lesson.isCancelled || lesson.homework === 'none'"
            class="shrink-0 pl-3"
          >
            {{
              lesson.isCancelled
                ? t('recap.lesson.cancelled')
                : t('recap.lesson.no_homework')
            }}
          </span>
        </RouterLink>
        <h3
          v-else-if="day.lessons.length > 0"
          class="px-4 pt-2 pb-1 pl-12 text-base font-medium text-on-ghost-muted md:px-3 md:pl-11"
        >
          {{ name }}
        </h3>

        <div v-for="note in items.notes" :key="note.id" class="relative">
          <NoteRow
            :note="note"
            :group-id="groupId"
            :show-subject="!namesSubject"
            class="pl-12! md:pl-11!"
          />
          <NotebookText
            :size="20"
            class="pointer-events-none absolute top-3.5 left-4 text-on-ghost-muted md:top-2.5 md:left-3"
            aria-hidden="true"
          />
        </div>

        <TransitionGroup
          :css="false"
          @leave="(el, done) => collapseHeight(el as HTMLElement, done)"
        >
          <RecapTask
            v-for="entry in items.tasks"
            :key="entry.task.id"
            :entry="entry"
            :hide-subject="namesSubject"
            @archive="emit('archiveTask', entry.task.id)"
          />
        </TransitionGroup>

        <p
          v-if="lesson?.homework === 'missing'"
          class="m-0 px-4 pb-2 pl-12 text-pretty text-on-ghost-muted md:px-3 md:pl-11"
        >
          {{ t('recap.lesson.homework_missing') }}
        </p>
      </li>
    </ol>

    <p
      v-if="isEmpty && !loading"
      class="m-0 pt-2 text-pretty text-on-ghost-muted"
    >
      {{ t('recap.empty') }}
    </p>
  </section>
</template>
