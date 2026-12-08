<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useQueryClient } from '@tanstack/vue-query';
import {
  CalendarDays,
  Check,
  ChevronRight,
  Clock,
  ImageUp,
  Library,
  Sparkles,
} from '@lucide/vue';
import api, { unwrap } from '@/api/client';
import { apiErrorMessage } from '@/api/errors';
import type { ImportedScheduleDto } from '@/api/schema';
import { useSession } from '@/modules/auth/composables/useSession';
import { useScheduleImageImport } from '@/modules/groups/composables/useScheduleImageImport';
import { groupKeys } from '@/modules/groups/utils/groupQueries';
import { subjectLabel } from '@/modules/courses/utils/subjectLabels';

const MAX_VISIBLE_SUBJECTS = 10;

const props = defineProps<{
  groupId: string;
}>();

const emit = defineEmits<{
  openGroup: [];
  openSettings: [tab: 'schedule' | 'subjects'];
}>();

const i18n = useI18n();
const { t } = i18n;
const te = i18n.te.bind(i18n);
const queryClient = useQueryClient();
const { checkAuthStatus } = useSession();

const { importing, lastError, importFile, importFromImage } =
  useScheduleImageImport(() => props.groupId);

const savingSchedule = ref(false);
const errorMsg = ref('');
const dragActive = ref(false);
const importedResult = ref<ImportedScheduleDto | null>(null);

const busy = computed(() => importing.value || savingSchedule.value);

const createdSubjectLabels = computed(() =>
  (importedResult.value?.createdSubjects ?? []).map((name) =>
    subjectLabel(name, t, te),
  ),
);

const visibleSubjectLabels = computed(() =>
  createdSubjectLabels.value.slice(0, MAX_VISIBLE_SUBJECTS),
);

const extraSubjectCount = computed(() =>
  Math.max(0, createdSubjectLabels.value.length - MAX_VISIBLE_SUBJECTS),
);

const breakCount = computed(() => {
  const breaks = importedResult.value?.scheduleConfig.breaks;
  return breaks ? Object.keys(breaks).length : 0;
});

async function handleExtracted(result: ImportedScheduleDto | null) {
  if (!result) {
    if (lastError.value) errorMsg.value = lastError.value;
    return;
  }

  if (result.lessons.length === 0) {
    errorMsg.value = t('schedule.import.empty');
    return;
  }

  savingSchedule.value = true;
  errorMsg.value = '';
  try {
    await unwrap(
      api.PUT('/groups/{group_id}/admin/schedule', {
        params: { path: { group_id: props.groupId } },
        body: {
          lessons: result.lessons.map((lesson) => ({
            day: lesson.day,
            slot: lesson.slot,
            duration: lesson.duration,
            room: lesson.room ?? null,
            subjectId: lesson.isDalton ? null : (lesson.subjectId ?? null),
            courseId: lesson.isDalton ? null : (lesson.courseId ?? null),
            isDalton: lesson.isDalton,
          })),
          scheduleConfig: result.scheduleConfig,
        },
      }),
    );

    await Promise.all([
      checkAuthStatus(),
      queryClient.invalidateQueries({
        queryKey: groupKeys.topic(props.groupId, 'schedule'),
      }),
      queryClient.invalidateQueries({
        queryKey: groupKeys.topic(props.groupId, 'subjects'),
      }),
    ]);

    importedResult.value = result;
  } catch (error) {
    errorMsg.value = apiErrorMessage(error, t('schedule.errors.save'));
  } finally {
    savingSchedule.value = false;
  }
}

async function pickAndImport() {
  if (busy.value) return;
  errorMsg.value = '';
  const result = await importFromImage({ silent: true });
  await handleExtracted(result);
}

function onDragOver(event: DragEvent) {
  if (busy.value) return;
  event.preventDefault();
  dragActive.value = true;
}

function onDragLeave() {
  dragActive.value = false;
}

async function onDrop(event: DragEvent) {
  event.preventDefault();
  dragActive.value = false;
  if (busy.value) return;

  const file = event.dataTransfer?.files?.[0];
  if (!file) return;
  if (!file.type.startsWith('image/')) {
    errorMsg.value = t('schedule.errors.import_unsupported');
    return;
  }

  errorMsg.value = '';
  const result = await importFile(file, { silent: true });
  await handleExtracted(result);
}
</script>

<template>
  <div class="flex flex-col gap-5">
    <template v-if="!importedResult">
      <p class="m-0 text-sm text-on-ghost-muted leading-relaxed">
        {{ t('groups.create.schedule_step.description') }}
      </p>

      <!-- Recommended primary choice: photo-to-timetable AI setup -->
      <button
        type="button"
        :disabled="busy"
        class="group relative flex flex-col gap-3 w-full rounded-2xl border p-4 text-left transition-[border-color,background-color,box-shadow,transform] duration-200 ease-out outline-none focus-visible:shadow-focus-ring"
        :class="[
          dragActive
            ? 'border-action bg-action/12 ring-1 ring-action'
            : 'border-action/35 bg-action/6 hover:bg-action/10 hover:border-action/55',
          busy ? 'cursor-wait' : 'cursor-pointer',
        ]"
        @click="pickAndImport"
        @dragover="onDragOver"
        @dragleave="onDragLeave"
        @drop="onDrop"
      >
        <div v-if="busy" class="flex items-center gap-3.5 py-2">
          <div
            class="size-11 shrink-0 rounded-xl bg-action/15 text-action flex items-center justify-center"
          >
            <BaseSpinner />
          </div>
          <div class="min-w-0 flex flex-col gap-0.5">
            <span class="text-sm font-semibold text-on-ghost">
              {{
                savingSchedule
                  ? t('common.states.saving')
                  : t('groups.create.schedule_step.analyzing.title')
              }}
            </span>
            <span class="text-xs text-on-ghost-muted">
              {{ t('groups.create.schedule_step.analyzing.description') }}
            </span>
          </div>
        </div>

        <template v-else>
          <div class="flex items-start justify-between gap-3">
            <div class="flex items-center gap-3">
              <div
                class="size-11 shrink-0 rounded-xl bg-action text-on-action flex items-center justify-center shadow-xs"
              >
                <ImageUp :size="20" aria-hidden="true" />
              </div>
              <div class="flex flex-col gap-0.5">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="text-sm font-semibold text-on-ghost">
                    {{ t('groups.create.schedule_step.photo.title') }}
                  </span>
                  <span
                    class="inline-flex items-center gap-1 rounded-full bg-action/15 px-2 py-0.5 text-[11px] font-semibold text-action"
                  >
                    <Sparkles :size="11" aria-hidden="true" />
                    {{ t('groups.create.schedule_step.recommended') }}
                  </span>
                </div>
                <span class="text-xs text-on-ghost-muted leading-snug">
                  {{ t('groups.create.schedule_step.photo.description') }}
                </span>
              </div>
            </div>
            <ChevronRight
              :size="18"
              class="shrink-0 mt-1 text-action/70 transition-transform duration-200 group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </div>
        </template>
      </button>

      <!-- Alternative choice: redirect to manual group settings -->
      <button
        type="button"
        :disabled="busy"
        class="group flex items-center justify-between gap-3 w-full rounded-2xl border border-ghost-border bg-surface p-4 text-left transition-[border-color,background-color] duration-200 ease-out hover:bg-surface-highlight outline-none focus-visible:shadow-focus-ring disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
        @click="emit('openSettings', 'schedule')"
      >
        <div class="flex items-center gap-3 min-w-0">
          <div
            class="size-11 shrink-0 rounded-xl bg-surface-highlight text-on-ghost flex items-center justify-center"
          >
            <CalendarDays :size="20" aria-hidden="true" />
          </div>
          <div class="flex flex-col gap-0.5 min-w-0">
            <span class="text-sm font-semibold text-on-ghost">
              {{ t('groups.create.schedule_step.manual.title') }}
            </span>
            <span class="text-xs text-on-ghost-muted leading-snug">
              {{ t('groups.create.schedule_step.manual.description') }}
            </span>
          </div>
        </div>
        <ChevronRight
          :size="18"
          class="shrink-0 text-on-ghost-muted transition-transform duration-200 group-hover:translate-x-0.5"
          aria-hidden="true"
        />
      </button>

      <p
        v-if="errorMsg"
        role="alert"
        class="m-0 text-sm text-danger leading-snug"
      >
        {{ errorMsg }}
      </p>

      <div class="flex flex-col-reverse gap-2 pt-1 md:flex-row md:justify-end">
        <BaseButton
          type="button"
          surface
          variant="ghost"
          form
          :disabled="busy"
          @click="emit('openGroup')"
        >
          {{ t('common.actions.skip') }}
        </BaseButton>
      </div>
    </template>

    <!-- Imported summary view -->
    <template v-else>
      <div
        class="flex items-center gap-3.5 rounded-2xl border border-ghost-border bg-surface p-4"
      >
        <div
          class="size-10 shrink-0 rounded-full bg-action text-on-action flex items-center justify-center"
        >
          <Check :size="20" stroke-width="2.75" aria-hidden="true" />
        </div>
        <div class="min-w-0 flex flex-col gap-0.5">
          <span class="text-sm font-semibold text-on-ghost">
            {{ t('groups.create.schedule_step.summary.title') }}
          </span>
          <span class="text-xs text-on-ghost-muted leading-snug">
            {{ t('groups.create.schedule_step.summary.description') }}
          </span>
        </div>
      </div>

      <!-- Compact metrics overview -->
      <div class="grid grid-cols-2 gap-2.5">
        <div
          class="flex flex-col gap-0.5 rounded-xl border border-ghost-border bg-surface px-3.5 py-2.5"
        >
          <span class="text-xs text-on-ghost-muted">
            {{ t('schedule.editor.lessons') }}
          </span>
          <span class="text-base font-semibold tabular-nums text-on-ghost">
            {{
              t(
                'groups.create.schedule_step.summary.lessons_count',
                importedResult.lessons.length,
              )
            }}
          </span>
        </div>

        <div
          class="flex flex-col gap-0.5 rounded-xl border border-ghost-border bg-surface px-3.5 py-2.5"
        >
          <span class="text-xs text-on-ghost-muted">
            {{ t('courses.subject_list.title') }}
          </span>
          <span class="text-base font-semibold tabular-nums text-on-ghost">
            {{
              t(
                'groups.create.schedule_step.summary.subjects_count',
                importedResult.createdSubjects.length,
              )
            }}
            <span
              v-if="importedResult.createdCourses > 0"
              class="text-xs font-normal text-on-ghost-muted"
            >
              ·
              {{ t('courses.count', importedResult.createdCourses) }}
            </span>
          </span>
        </div>
      </div>

      <!-- Detected daily schedule settings -->
      <div
        class="flex items-center gap-2.5 rounded-xl border border-ghost-border bg-surface px-3.5 py-2.5 text-xs text-on-ghost-muted"
      >
        <Clock
          :size="15"
          class="shrink-0 text-on-ghost-muted"
          aria-hidden="true"
        />
        <span class="tabular-nums text-on-ghost font-medium">
          {{ importedResult.scheduleConfig.startTime }}
        </span>
        <span aria-hidden="true">·</span>
        <span class="tabular-nums">
          {{
            t('schedule.minutes', {
              minutes: importedResult.scheduleConfig.lessonDurationMins,
            })
          }}
        </span>
        <span aria-hidden="true">·</span>
        <span class="tabular-nums">
          {{
            t(
              'groups.create.schedule_step.summary.periods_count',
              importedResult.scheduleConfig.totalSlots,
            )
          }}
        </span>
        <template v-if="breakCount > 0">
          <span aria-hidden="true">·</span>
          <span class="tabular-nums">
            {{
              t('groups.create.schedule_step.summary.breaks_count', breakCount)
            }}
          </span>
        </template>
      </div>

      <!-- Created subjects preview chips -->
      <div
        v-if="visibleSubjectLabels.length > 0"
        class="flex flex-wrap gap-1.5"
      >
        <span
          v-for="label in visibleSubjectLabels"
          :key="label"
          class="inline-flex items-center rounded-full border border-ghost-border bg-surface px-2.5 py-1 text-xs font-medium text-on-ghost"
        >
          {{ label }}
        </span>
        <span
          v-if="extraSubjectCount > 0"
          class="inline-flex items-center rounded-full bg-surface-highlight px-2.5 py-1 text-xs font-medium text-on-ghost-muted"
        >
          +{{ extraSubjectCount }}
        </span>
      </div>

      <!-- Follow-up actions: edit subjects/schedule or open group -->
      <div class="flex flex-wrap items-center gap-2 pt-1">
        <BaseButton
          type="button"
          surface
          variant="ghost"
          :icon="Library"
          @click="emit('openSettings', 'subjects')"
        >
          {{ t('groups.create.schedule_step.actions.edit_subjects') }}
        </BaseButton>
        <BaseButton
          type="button"
          surface
          variant="ghost"
          :icon="CalendarDays"
          @click="emit('openSettings', 'schedule')"
        >
          {{ t('groups.create.schedule_step.actions.edit_schedule') }}
        </BaseButton>
      </div>

      <div class="flex flex-col-reverse gap-2 pt-1 md:flex-row md:justify-end">
        <BaseButton
          type="button"
          variant="action"
          form
          @click="emit('openGroup')"
        >
          {{ t('groups.create.schedule_step.actions.open_group') }}
        </BaseButton>
      </div>
    </template>
  </div>
</template>
