<script setup lang="ts">
import AdminAccessControls from '@/modules/admin/components/AdminAccessControls.vue';
import AdminSystemAnnouncements from '@/modules/admin/components/AdminSystemAnnouncements.vue';
</script>

<template>
  <div class="flex flex-col gap-7">
    <AdminAccessControls />
    <AdminSystemAnnouncements />
  </div>
</template>
