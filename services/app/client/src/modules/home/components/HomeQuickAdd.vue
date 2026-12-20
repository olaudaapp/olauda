<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { FileUp } from '@lucide/vue';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { useGroupFileUpload } from '@/modules/groups/composables/useGroupFileUpload';

const { t } = useI18n();
const groupId = useGroupPageId();
const { busy, canUpload, uploadFiles } = useGroupFileUpload(groupId);
</script>

<template>
  <div v-if="canUpload" class="flex flex-wrap gap-2">
    <BaseButton
      form
      variant="ghost"
      surface
      :icon="FileUp"
      :loading="busy"
      :disabled="busy"
      @click="uploadFiles()"
    >
      {{ t('groups.actions.upload_files') }}
    </BaseButton>
  </div>
</template>
