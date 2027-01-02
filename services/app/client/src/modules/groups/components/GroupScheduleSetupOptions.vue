<script setup lang="ts">
import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import type { ImportedScheduleDto } from '@/api/schema';
import { ChevronRightIcon, ScanIcon, ScheduleIcon } from '@/common/icons';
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
  <div class="flex flex-col">
    <div class="list-bleed gap-1">
      <BaseList
        :label="
          importing
            ? t('schedule.setup.analyzing.title')
            : t('schedule.setup.photo.title')
        "
        :desc="
          importing
            ? t('schedule.setup.analyzing.description')
            : t('schedule.setup.photo.description')
        "
        :separator="false"
        :aria-busy="importing"
        :class="{
          'bg-ghost-hover outline-2 -outline-offset-2 outline-accent':
            dragActive,
        }"
        @click="pickAndImport"
        @dragover="onDragOver"
        @dragleave="onDragLeave"
        @drop="onDrop"
      >
        <template #icon>
          <BaseSpinner v-if="importing" size="24" class="mr-auto" />
          <ScanIcon v-else :size="24" class="mr-auto" aria-hidden="true" />
        </template>
        <ChevronRightIcon
          v-if="!importing"
          :size="20"
          class="shrink-0 text-on-ghost-muted"
          aria-hidden="true"
        />
      </BaseList>

      <BaseList
        :label="t('schedule.setup.manual.title')"
        :desc="t('schedule.setup.manual.description')"
        :separator="false"
        :disabled="importing"
        @click="emit('manual')"
      >
        <template #icon>
          <ScheduleIcon :size="24" class="mr-auto" aria-hidden="true" />
        </template>
        <ChevronRightIcon
          :size="20"
          class="shrink-0 text-on-ghost-muted"
          aria-hidden="true"
        />
      </BaseList>
    </div>

    <p v-if="importError" role="alert" class="mt-3 text-sm text-danger">
      {{ importError }}
    </p>
  </div>
</template>
