<script setup lang="ts">
import { useId } from 'vue';
import type { SidebarPage } from '@/shell/composables/useSidebarPages';
import AppSidebarRow from './AppSidebarRow.vue';

defineProps<{ label: string; pages: SidebarPage[] }>();

const headingId = useId();
</script>

<template>
  <!-- Rows of 0fr to 1fr animate the height without measuring it. -->
  <Transition name="sidebar-pages">
    <section
      v-if="pages.length > 0"
      :aria-labelledby="headingId"
      class="sidebar-pages grid shrink-0"
    >
      <div class="min-h-0">
        <h2
          :id="headingId"
          class="px-2.5 pt-6 pb-1.5 font-sans text-xs font-semibold tracking-normal text-on-ghost-muted"
        >
          {{ label }}
        </h2>
        <TransitionGroup tag="ul" name="sidebar-page" class="relative">
          <li v-for="page in pages" :key="page.key">
            <AppSidebarRow
              :label="page.label"
              :icon="page.icon"
              :to="page.to"
              muted
              grouped
            />
          </li>
        </TransitionGroup>
      </div>
    </section>
  </Transition>
</template>

<style scoped>
/* Fades and blurs as the site's menus do (`dissolve` in style.css). */
.sidebar-pages {
  grid-template-rows: 1fr;
}
.sidebar-pages-enter-active {
  transition:
    grid-template-rows 350ms var(--ease-settle),
    opacity 250ms linear,
    filter 250ms cubic-bezier(0.25, 0.5, 0.75, 1);
}
.sidebar-pages-leave-active {
  transition:
    grid-template-rows 350ms var(--ease-settle),
    opacity 150ms linear,
    filter 150ms cubic-bezier(0.25, 0, 0.3, 1);
}
.sidebar-pages-enter-active > *,
.sidebar-pages-leave-active > * {
  overflow: hidden;
}
.sidebar-pages-enter-from,
.sidebar-pages-leave-to {
  grid-template-rows: 0fr;
  opacity: 0;
  filter: blur(5px);
}

.sidebar-page-move {
  transition: transform 400ms var(--ease-spring);
}
.sidebar-page-enter-active {
  transition:
    transform 400ms var(--ease-spring),
    opacity 250ms linear,
    filter 250ms cubic-bezier(0.25, 0.5, 0.75, 1);
}
/* Out of the flow at once, so the rows below close the gap with it. */
.sidebar-page-leave-active {
  position: absolute;
  transition:
    transform 150ms cubic-bezier(0.5, 0, 1, 1),
    opacity 150ms linear,
    filter 150ms cubic-bezier(0.25, 0, 0.3, 1);
}
.sidebar-page-enter-from,
.sidebar-page-leave-to {
  opacity: 0;
  filter: blur(5px);
  transform: scale(0.94);
}
</style>
