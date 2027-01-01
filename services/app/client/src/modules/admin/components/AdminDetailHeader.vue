<script setup lang="ts">
import AdminCopyId from './AdminCopyId.vue';

defineProps<{
  id: string;
  name: string;
  picture?: string | null;
  /** A user, whose avatar is a drawn character where a group has its initial. */
  person?: boolean;
  /** What sets it apart, such as a ban. */
  mark?: { text: string; danger: boolean };
}>();

defineSlots<{
  /** Under the name, such as an address. */
  default(): unknown;
  actions?(): unknown;
}>();
</script>

<!-- Who or what a detail page is about, and what can be done about it. -->
<template>
  <header class="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
    <div class="flex min-w-0 items-center gap-4">
      <BaseAvatarViewer
        v-if="person"
        :name="name"
        :picture="picture"
        :person-id="id"
        :size="14"
      />
      <BaseAvatar
        v-else
        :name="name"
        :picture="picture"
        :size="14"
        aria-hidden="true"
      />
      <div class="flex min-w-0 flex-col gap-0.5">
        <div class="flex flex-wrap items-baseline gap-x-3">
          <h2 class="min-w-0 break-words">{{ name }}</h2>
          <span
            v-if="mark"
            class="text-sm font-semibold"
            :class="mark.danger ? 'text-danger' : 'text-accent'"
            >{{ mark.text }}</span
          >
        </div>
        <div class="break-words text-on-ghost-muted"><slot></slot></div>
        <AdminCopyId :id="id" />
      </div>
    </div>
    <div v-if="$slots.actions" class="flex flex-wrap items-center gap-2">
      <slot name="actions"></slot>
    </div>
  </header>
</template>
