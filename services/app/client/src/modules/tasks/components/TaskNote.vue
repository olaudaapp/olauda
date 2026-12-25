<script setup lang="ts">
import { ref, watch, nextTick } from 'vue';
import { Pencil, Trash2 } from '@lucide/vue';
import { useI18n } from 'vue-i18n';

const props = defineProps<{
  note: string | null;
  editing: boolean;
  saving: boolean;
  canEdit: boolean;
  modelValue: string;
}>();

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void;
  (e: 'edit-start'): void;
  (e: 'edit-cancel'): void;
  (e: 'edit-save'): void;
  (e: 'delete'): void;
}>();

const { t } = useI18n();

const textareaRef = ref<HTMLTextAreaElement | null>(null);

function adjustHeight() {
  if (textareaRef.value) {
    textareaRef.value.style.height = 'auto';
    textareaRef.value.style.height = `${textareaRef.value.scrollHeight}px`;
  }
}

function handleInput(event: Event) {
  const target = event.target as HTMLTextAreaElement;
  emit('update:modelValue', target.value);
  adjustHeight();
}

watch(
  () => props.editing,
  async (isEditing) => {
    if (isEditing) {
      await nextTick();
      adjustHeight();
      textareaRef.value?.focus();
    }
  },
  { immediate: true },
);
</script>

<template>
  <div
    class="note-section px-3 py-2 bg-ghost-hover rounded-xl flex justify-between gap-3"
  >
    <div class="w-full">
      <div class="text-on-ghost text-base font-bold">
        {{ t('tasks.remark.title') }}
      </div>

      <div
        v-if="!editing"
        class="text-on-ghost text-base whitespace-pre-wrap break-words"
      >
        {{ note }}
      </div>

      <div v-else>
        <textarea
          id="editor-note-input"
          ref="textareaRef"
          :value="modelValue"
          rows="1"
          :aria-label="t('tasks.remark.title')"
          :placeholder="t('tasks.remark.placeholder')"
          maxlength="2000"
          class="w-full pb-1 border-b-2 shadow-none outline-none border-on-ghost-subtle focus:border-focus transition-colors duration-200 resize-none overflow-hidden"
          @input="handleInput"
        />
        <BaseRow justify="end" class="mt-2 mb-1">
          <BaseButton
            :disabled="saving"
            variant="ghost"
            @click.stop="$emit('edit-cancel')"
          >
            {{ t('common.actions.cancel') }}
          </BaseButton>
          <BaseButton
            :disabled="saving"
            variant="action"
            :loading="saving"
            @click.stop="$emit('edit-save')"
          >
            {{ t('common.actions.save') }}
          </BaseButton>
        </BaseRow>
      </div>
    </div>

    <div v-if="!editing && canEdit" class="flex gap-1 items-start -mr-2 -my-1">
      <BaseTooltip :content="t('common.actions.edit')" placement="bottom">
        <BaseButton
          variant="ghost"
          :icon="Pencil"
          size="sm"
          :aria-label="t('common.actions.edit')"
          @click.stop="$emit('edit-start')"
        />
      </BaseTooltip>

      <BaseTooltip
        v-if="note"
        :content="t('common.actions.delete')"
        placement="bottom"
      >
        <BaseButton
          variant="ghost"
          :icon="Trash2"
          size="sm"
          :aria-label="t('common.actions.delete')"
          @click.stop="$emit('delete')"
        />
      </BaseTooltip>
    </div>
  </div>
</template>
