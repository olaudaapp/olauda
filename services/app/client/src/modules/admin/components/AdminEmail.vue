<script setup lang="ts">
import { computed } from 'vue';

const props = defineProps<{ email: string }>();

const at = computed(() => Math.max(0, props.email.lastIndexOf('@')));
</script>

<!-- An address that breaks before its @ where a phone is too narrow for it. A
     table cuts it off instead. -->
<template>
  {{ email.slice(0, at) }}<wbr class="md:hidden" />{{ email.slice(at) }}
</template>
