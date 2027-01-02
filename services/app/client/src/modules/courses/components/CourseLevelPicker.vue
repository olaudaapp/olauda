<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { CheckIcon, PlusIcon } from '@/common/icons';
import { useCourseTypeNames } from '@/modules/courses/composables/useCourseTypeNames';
import type { CourseLevel } from '@/modules/courses/utils/courseLevels';
import {
  normalizeSubjectCategory,
  SELECTABLE_COURSE_TYPES,
  SUBJECT_CATEGORIES,
  type CourseLevelType,
  type Subject,
  type SubjectCategory,
} from '@/modules/courses/types';
import { subjectLabel } from '@/modules/courses/utils/subjectLabels';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { haptic } from '@/common/utils/haptics';

type TakenLevel = Exclude<CourseLevel, 'no'>;

/**
 * A subject offering more than one level gets a chip per level. One with a
 * single level besides dropping it is only taken or not, so its chip is a
 * plain switch: naming the level would tell the member nothing.
 */
type LevelCell =
  | { kind: 'level'; level: CourseLevelType }
  | { kind: 'toggle'; level: TakenLevel };

const props = defineProps<{
  subjects: Subject[];
  options: ReadonlyMap<string, CourseLevel[]>;
}>();

const levels = defineModel<Record<string, CourseLevel | null>>({
  required: true,
});

const i18n = useI18n();
const { t } = i18n;
const te = i18n.te.bind(i18n);

const { courseNames, typeHint, typeName } =
  useCourseTypeNames(useGroupPageId());

/** Two words that a state does not abbreviate take more room than "GK". */
const hasWords = computed(() => courseNames.value?.levels === 'fach');

const sections = computed(() =>
  SUBJECT_CATEGORIES.abitur
    .map((category) => ({
      category,
      subjects: props.subjects.filter(
        (subject) =>
          normalizeSubjectCategory(subject.category, 'abitur') === category,
      ),
    }))
    .filter((section) => section.subjects.length > 0),
);

/**
 * The two levels keep their own column on every row, so the eye can run down
 * either one; a switch takes both, keeping every row's controls one width.
 */
function cellsOf(subjectId: string): (LevelCell | null)[] {
  const offered = props.options.get(subjectId) ?? [];
  const taken = offered.filter((level) => level !== 'no');
  if (taken.length === 1) return [{ kind: 'toggle', level: taken[0]! }];
  return SELECTABLE_COURSE_TYPES.map((level) =>
    offered.includes(level) ? { kind: 'level', level } : null,
  );
}

const canDrop = (subjectId: string) =>
  props.options.get(subjectId)?.includes('no') ?? false;

const isTaken = (subjectId: string) => {
  const level = levels.value[subjectId];
  return level != null && level !== 'no';
};

function toggle(subjectId: string, level: TakenLevel) {
  const selected = levels.value[subjectId] === level;
  if (selected && !canDrop(subjectId)) return;

  levels.value = { ...levels.value, [subjectId]: selected ? 'no' : level };
  haptic(selected ? 'toggleOff' : 'toggleOn');
}

function sectionTitle(category: SubjectCategory) {
  return t(`courses.setup.sections.${category}`);
}
</script>

<template>
  <div class="flex flex-col gap-8">
    <BaseSection
      v-for="section in sections"
      :key="section.category"
      :aria-labelledby="`level-section-${section.category}`"
      :title="sectionTitle(section.category)"
      :title-id="`level-section-${section.category}`"
    >
      <ul class="flex flex-col p-0 list-none divide-y divide-ghost-border">
        <li
          v-for="subject in section.subjects"
          :key="subject.id"
          role="group"
          :aria-labelledby="`level-${subject.id}`"
          class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2"
        >
          <span
            :id="`level-${subject.id}`"
            class="min-w-0 truncate transition-hover"
            :class="
              isTaken(subject.id) ? 'text-on-ghost' : 'text-on-ghost-muted'
            "
          >
            {{ subjectLabel(subject.name, t, te) }}
          </span>

          <div
            class="ml-auto grid shrink-0 gap-1.5"
            :class="
              hasWords
                ? 'grid-cols-[--spacing(22)_--spacing(28)]'
                : 'grid-cols-[repeat(2,--spacing(14))]'
            "
          >
            <template
              v-for="(cell, index) in cellsOf(subject.id)"
              :key="cell?.level ?? index"
            >
              <button
                v-if="cell"
                type="button"
                class="relative flex h-9 items-center justify-center rounded-full text-sm font-medium transition-hover touch-target"
                :class="[
                  cell.kind === 'toggle' && 'col-span-2',
                  levels[subject.id] === cell.level
                    ? [
                        'bg-action text-on-action',
                        !canDrop(subject.id) && 'cursor-default',
                      ]
                    : 'bg-ghost-hover hover-brighten',
                ]"
                :aria-labelledby="
                  cell.kind === 'toggle' ? `level-${subject.id}` : undefined
                "
                :aria-label="
                  cell.kind === 'level' ? typeName(cell.level) : undefined
                "
                :aria-pressed="levels[subject.id] === cell.level"
                @click="toggle(subject.id, cell.level)"
              >
                <span
                  v-if="cell.kind === 'toggle'"
                  class="grid *:col-start-1 *:row-start-1 *:size-4 *:transition-[opacity,scale] *:duration-200 *:ease-out motion-reduce:*:transition-none"
                  aria-hidden="true"
                >
                  <PlusIcon
                    :stroke-width="2.25"
                    :class="
                      levels[subject.id] === cell.level
                        ? 'scale-50 opacity-0'
                        : 'scale-100 opacity-100'
                    "
                  />
                  <CheckIcon
                    :stroke-width="2.75"
                    :class="
                      levels[subject.id] === cell.level
                        ? 'scale-100 opacity-100'
                        : 'scale-50 opacity-0'
                    "
                  />
                </span>
                <template v-else>{{ typeHint(cell.level) }}</template>
              </button>
              <span v-else aria-hidden="true"></span>
            </template>
          </div>
        </li>
      </ul>
    </BaseSection>
  </div>
</template>
