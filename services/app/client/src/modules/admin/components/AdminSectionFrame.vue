<script setup lang="ts">
import { computed, useId, watchEffect } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ChevronLeft } from '@lucide/vue';
import { useBackButton } from '@/common/composables/useBackButton';
import { useIsSidebarViewport } from '@/common/composables/useViewport';
import type { AdminSection, AdminSectionGroup } from '@/modules/admin/types';

const props = defineProps<{
  /** The tab's name, which titles its list and its navigation. */
  label: string;
  groups: readonly AdminSectionGroup[];
  /** The tab's own route, which lists its sections. */
  indexName: string;
}>();

const route = useRoute();
const router = useRouter();
const isWide = useIsSidebarViewport();
const idBase = useId();
const labelId = (group: AdminSectionGroup) =>
  group.label ? `${idBase}-${group.id}` : undefined;

const isIndex = computed(() => route.name === props.indexName);
// Beside no sidebar, a section leads back to the index.
useBackButton(() => !isWide.value && !isIndex.value);
const firstSection = computed(() => props.groups[0]?.sections[0]);

// Wide screens show the list beside a section, so the list alone has no page
// there; this also covers a window widened while it shows the list.
watchEffect(() => {
  if (isWide.value && isIndex.value && firstSection.value) {
    void router.replace({ name: firstSection.value.name });
  }
});

const isCurrent = (section: AdminSection) => route.name === section.name;

const countClass = (section: AdminSection) =>
  section.urgent ? 'bg-danger text-on-danger' : 'bg-ghost-border text-on-ghost';
</script>

<template>
  <div
    :class="isWide && 'grid grid-cols-[13rem_minmax(0,1fr)] items-start gap-10'"
  >
    <nav v-if="isWide" :aria-label="label" class="flex flex-col gap-5">
      <div v-for="group in groups" :key="group.id" class="flex flex-col gap-1">
        <p
          v-if="group.label"
          :id="labelId(group)"
          class="m-0! px-3 text-sm font-medium text-on-ghost-muted"
        >
          {{ group.label }}
        </p>
        <ul class="flex flex-col gap-0.5" :aria-labelledby="labelId(group)">
          <li v-for="section in group.sections" :key="section.name">
            <RouterLink
              :to="{ name: section.name }"
              :aria-current="isCurrent(section) ? 'page' : undefined"
              class="flex h-9 items-center gap-3 rounded-full px-3 text-sm text-on-ghost-muted outline-none transition-hover hover:bg-ghost-hover hover:text-on-ghost focus-visible:ring-2 focus-visible:ring-focus aria-[current=page]:bg-ghost-hover aria-[current=page]:font-medium aria-[current=page]:text-on-ghost"
            >
              <component
                :is="section.icon"
                class="shrink-0"
                :size="16"
                aria-hidden="true"
              />
              <span class="min-w-0 flex-1 truncate">{{ section.label }}</span>
              <span
                v-if="section.count"
                class="shrink-0 rounded-full px-2 text-xs/5 font-semibold tabular-nums"
                :class="countClass(section)"
                >{{ section.count }}</span
              >
            </RouterLink>
          </li>
        </ul>
      </div>
    </nav>

    <nav v-else-if="isIndex" :aria-label="label">
      <BasePageHeader>{{ label }}</BasePageHeader>
      <div class="flex flex-col gap-6">
        <div v-for="group in groups" :key="group.id" class="flex flex-col">
          <p
            v-if="group.label"
            :id="labelId(group)"
            class="mt-0! mb-1! text-sm font-medium text-on-ghost-muted max-md:px-2"
          >
            {{ group.label }}
          </p>
          <div
            role="group"
            :aria-labelledby="labelId(group)"
            class="flex flex-col -mx-4 md:-mx-3.5"
          >
            <BaseList
              v-for="(section, index) in group.sections"
              :key="section.name"
              :to="{ name: section.name }"
              :separator="index < group.sections.length - 1"
            >
              <template #icon>
                <component :is="section.icon" :size="20" :stroke-width="1.8" />
              </template>
              <template #label>{{ section.label }}</template>
              <template v-if="section.count" #value>
                <span
                  class="rounded-full px-2 text-sm font-semibold tabular-nums"
                  :class="countClass(section)"
                  >{{ section.count }}</span
                >
              </template>
            </BaseList>
          </div>
        </div>
      </div>
    </nav>

    <BaseButton
      v-else
      variant="ghost"
      :icon="ChevronLeft"
      class="-ml-3 mb-2"
      @click="router.push({ name: indexName })"
    >
      {{ label }}
    </BaseButton>

    <!-- Rendered in one place for every layout, so a page keeps its state
         when the window is resized across the breakpoint. The list's own
         route has no page to show, not even for the moment a wide screen
         takes to move on to the first section. -->
    <div v-if="!isIndex" class="min-w-0">
      <slot />
    </div>
  </div>
</template>
