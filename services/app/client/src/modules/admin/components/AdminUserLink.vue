<script setup lang="ts">
defineProps<{
  /** Without an id, the email shows as plain text. */
  userId?: string | null;
  email: string;
}>();
</script>

<template>
  <BaseLink
    v-if="userId"
    inline
    :to="{ name: 'admin-user', params: { userId } }"
    >{{ email }}</BaseLink
  >
  <span v-else>{{ email }}</span>
</template>
