<script setup lang="ts">
import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { CalendarDays, ChevronRight, ImageUp, Sparkles } from '@lucide/vue';
import type { ImportedScheduleDto } from '@/api/schema';
import { useScheduleImageImport } from '@/modules/groups/composables/useScheduleImageImport';

const props = defineProps<{ groupId: string }>();

const emit = defineEmits<{
  /** A schedule was read from an image, with at least one lesson. */
  imported: [schedule: ImportedScheduleDto];
  manual: [];
}>();

const { t } = useI18n();

const { importing, lastError, importFile, importFromImage } =
  useScheduleImageImport(() => props.groupId);

const importError = ref('');
const dragActive = ref(false);

function handleExtracted(result: ImportedScheduleDto | null) {
  if (!result) {
    importError.value = lastError.value;
  } else if (result.lessons.length === 0) {
    importError.value = t('schedule.import.empty');
  } else {
    emit('imported', result);
  }
}

async function pickAndImport() {
  if (importing.value) return;
  importError.value = '';
  handleExtracted(await importFromImage({ silent: true }));
}

function onDragOver(event: DragEvent) {
  if (importing.value) return;
  event.preventDefault();
  dragActive.value = true;
}

function onDragLeave() {
  dragActive.value = false;
}

async function onDrop(event: DragEvent) {
  event.preventDefault();
  dragActive.value = false;
  if (importing.value) return;

  const file = event.dataTransfer?.files?.[0];
  if (!file) return;
  if (!file.type.startsWith('image/')) {
    importError.value = t('schedule.errors.import_unsupported');
    return;
  }

  importError.value = '';
  handleExtracted(await importFile(file, { silent: true }));
}
</script>

<template>
  <div class="flex flex-col gap-5">
    <!-- Recommended primary choice: photo-to-timetable AI setup -->
    <button
      type="button"
      :disabled="importing"
      class="group relative flex flex-col gap-3 w-full rounded-2xl border p-4 text-left transition-[border-color,background-color,box-shadow,transform] duration-200 ease-out"
      :class="[
        dragActive
          ? 'border-action bg-action/12 ring-1 ring-action'
          : 'border-action/35 bg-action/6 hover:bg-action/10 hover:border-action/55',
        importing ? 'cursor-wait' : 'cursor-pointer',
      ]"
      @click="pickAndImport"
      @dragover="onDragOver"
      @dragleave="onDragLeave"
      @drop="onDrop"
    >
      <div v-if="importing" class="flex items-center gap-3.5 py-2">
        <div
          class="size-11 shrink-0 rounded-xl bg-action/15 text-action flex items-center justify-center"
        >
          <BaseSpinner />
        </div>
        <div class="min-w-0 flex flex-col gap-0.5">
          <span class="text-sm font-semibold text-on-ghost">
            {{ t('schedule.setup.analyzing.title') }}
          </span>
          <span class="text-xs text-on-ghost-muted">
            {{ t('schedule.setup.analyzing.description') }}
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
                  {{ t('schedule.setup.photo.title') }}
                </span>
                <span
                  class="inline-flex items-center gap-1 rounded-full bg-action/15 px-2 py-0.5 text-[11px] font-semibold text-action"
                >
                  <Sparkles :size="11" aria-hidden="true" />
                  {{ t('schedule.setup.recommended') }}
                </span>
              </div>
              <span class="text-xs text-on-ghost-muted leading-snug">
                {{ t('schedule.setup.photo.description') }}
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

    <!-- Alternative choice: entering everything by hand -->
    <button
      type="button"
      :disabled="importing"
      class="group flex items-center justify-between gap-3 w-full rounded-2xl border border-ghost-border bg-surface p-4 text-left transition-[border-color,background-color] duration-200 ease-out hover:bg-surface-highlight disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
      @click="emit('manual')"
    >
      <div class="flex items-center gap-3 min-w-0">
        <div
          class="size-11 shrink-0 rounded-xl bg-surface-highlight text-on-ghost flex items-center justify-center"
        >
          <CalendarDays :size="20" aria-hidden="true" />
        </div>
        <div class="flex flex-col gap-0.5 min-w-0">
          <span class="text-sm font-semibold text-on-ghost">
            {{ t('schedule.setup.manual.title') }}
          </span>
          <span class="text-xs text-on-ghost-muted leading-snug">
            {{ t('schedule.setup.manual.description') }}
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
      v-if="importError"
      role="alert"
      class="m-0 text-sm text-danger leading-snug"
    >
      {{ importError }}
    </p>
  </div>
</template>
