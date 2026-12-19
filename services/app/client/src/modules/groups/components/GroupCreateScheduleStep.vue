<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useQueryClient } from '@tanstack/vue-query';
import { CalendarDays, ChevronRight, ImageUp, Sparkles } from '@lucide/vue';
import api, { unwrap } from '@/api/client';
import { apiErrorMessage } from '@/api/errors';
import type { ImportedScheduleDto } from '@/api/schema';
import { useSession } from '@/modules/auth/composables/useSession';
import { useScheduleImageImport } from '@/modules/groups/composables/useScheduleImageImport';
import { groupKeys } from '@/modules/groups/utils/groupQueries';

const props = defineProps<{
  groupId: string;
}>();

const emit = defineEmits<{
  openGroup: [];
  openEditor: [];
  saved: [schedule: ImportedScheduleDto];
}>();

const { t } = useI18n();
const queryClient = useQueryClient();
const { checkAuthStatus } = useSession();

const { importing, lastError, importFile, importFromImage } =
  useScheduleImageImport(() => props.groupId);

const savingSchedule = ref(false);
const errorMsg = ref('');
const dragActive = ref(false);

const busy = computed(() => importing.value || savingSchedule.value);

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

    emit('saved', result);
    await Promise.all([
      checkAuthStatus(),
      queryClient.invalidateQueries({
        queryKey: groupKeys.topic(props.groupId, 'schedule'),
      }),
      queryClient.invalidateQueries({
        queryKey: groupKeys.topic(props.groupId, 'subjects'),
      }),
    ]);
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
      @click="emit('openEditor')"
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
  </div>
</template>
