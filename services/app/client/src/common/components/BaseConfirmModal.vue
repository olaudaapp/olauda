<script setup lang="ts">
defineEmits<{
  confirm: [];
  cancel: [];
}>();

defineProps<{
  title: string;
  submitText?: string;
  danger?: boolean;
  open: boolean;
  /**
   * Opens the dialog above a fullscreen overlay such as the image viewer;
   * see BaseSheet's own `elevated`.
   */
  elevated?: boolean;
}>();
</script>

<template>
  <BaseModal
    :open="open"
    :title="title"
    :submit-text="submitText"
    :elevated="elevated"
    :submit="() => $emit('confirm')"
    :danger="danger"
    :close-button="false"
    @cancel="$emit('cancel')"
  >
    <template #content>
      <p><slot></slot></p>
    </template>
  </BaseModal>
</template>
