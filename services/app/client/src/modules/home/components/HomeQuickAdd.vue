<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { FileUp } from '@lucide/vue';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { useNoteDraft } from '@/modules/notes/composables/useNoteDraft';
import { useNotePermissions } from '@/modules/notes/composables/useNotePermissions';

const { t } = useI18n();
const groupId = useGroupPageId();

const { canCreate, canAttachFiles } = useNotePermissions(groupId);
const canUploadNotes = computed(() => canCreate.value && canAttachFiles.value);

const { busy, uploadNotes } = useNoteDraft(groupId);
</script>

<template>
  <div v-if="canUploadNotes" class="flex flex-wrap gap-2">
    <BaseButton
      form
      variant="ghost"
      surface
      :icon="FileUp"
      :loading="busy"
      :disabled="busy"
      @click="uploadNotes()"
    >
      {{ t('notes.actions.upload_notes') }}
    </BaseButton>
  </div>
</template>
