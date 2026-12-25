<script setup lang="ts">
withDefaults(
  defineProps<{
    count?: number;
  }>(),
  {
    count: 5,
  },
);

const TITLE_WIDTHS = ['60%', '75%', '50%', '68%'];
</script>

<template>
  <!-- Mirrors the list of cards, so each line sits where its text will. -->
  <div class="flex flex-col gap-0.25 max-md:-mx-4">
    <div v-for="n in count" :key="n" class="w-full p-1">
      <div class="flex gap-3 mt-2 mx-3 md:mx-2 mb-1.5">
        <span class="size-5 shrink-0"></span>
        <div class="flex flex-col gap-1 flex-1 min-w-0">
          <div class="flex items-center h-6 -my-[3px]">
            <div
              class="h-4 rounded-full bg-surface-highlight animate-pulse"
              :style="{ width: TITLE_WIDTHS[(n - 1) % TITLE_WIDTHS.length] }"
            ></div>
          </div>
          <div class="flex items-center h-6">
            <div
              class="h-3.5 w-2/5 rounded-full bg-surface-highlight animate-pulse"
            ></div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
