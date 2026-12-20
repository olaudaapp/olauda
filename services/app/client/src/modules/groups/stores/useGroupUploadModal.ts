import { defineStore } from 'pinia';
import type { Ref } from 'vue';
import type { FileDraftDto, FileDraftKind } from '@/api/schema';
import { useModalState } from '@/common/composables/useModalState';
import type { TaskFile } from '@/modules/tasks/types';

interface UploadReview {
  draft?: FileDraftDto;
  files: Ref<TaskFile[]>;
  choices: FileDraftKind[];
  choose: (kind: FileDraftKind) => void;
}

export const useGroupUploadModal = defineStore('group-upload-modal', () =>
  useModalState<UploadReview>(),
);
