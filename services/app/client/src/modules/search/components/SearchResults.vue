<script setup lang="ts">
import { useId, useTemplateRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { ChevronLeft, Search } from '@lucide/vue';
import { optionElementId } from '@/modules/search/utils/sections';
import type { SearchItem, SearchSection } from '@/modules/search/types';
import SearchLauncher from './SearchLauncher.vue';
import SearchMatch from './SearchMatch.vue';
import SearchOption from './SearchOption.vue';

const props = defineProps<{
  /** The listbox's id, which the search input points at. */
  id: string;
  title: string;
  /** Offers a way back to the full list, under the view's title. */
  nested: boolean;
  query: string;
  sections: SearchSection[];
  loading?: boolean;
  launching: boolean;
  /** Highlighted, and scrolled to as it moves. */
  activeItem?: SearchItem;
  keyboard: boolean;
  touch: boolean;
  /** Offers to clear the list, beside its title. */
  clearable: boolean;
}>();

const emit = defineEmits<{
  select: [item: SearchItem];
  activate: [item: SearchItem];
  back: [];
  clear: [];
}>();

const { t } = useI18n();
const sectionIdPrefix = useId();
const results = useTemplateRef('results');

// Measure only on Page Up/Down. An attached keyboard can also be used in a
// tablet's split view, where just a couple of rows might fit.
function pageSize() {
  const scroller = results.value?.parentElement;
  const row = results.value?.querySelector<HTMLElement>('[role="option"]');
  if (!scroller || !row?.offsetHeight) return 1;
  const { paddingTop, paddingBottom } = getComputedStyle(scroller);
  const space =
    scroller.clientHeight - parseFloat(paddingTop) - parseFloat(paddingBottom);
  return Math.max(1, Math.floor(space / row.offsetHeight) - 1);
}

defineExpose({ pageSize });

// Only real mouse movement highlights: pointerenter also fires when the list
// scrolls under a resting cursor, and would steal the keyboard's highlight.
function activateOnMouseMove(event: PointerEvent, item: SearchItem) {
  if (
    !props.touch &&
    event.pointerType === 'mouse' &&
    item !== props.activeItem
  ) {
    emit('activate', item);
  }
}

watch(
  [() => props.query, () => props.nested],
  () => {
    const scroller = results.value?.parentElement;
    if (scroller) scroller.scrollTop = 0;
  },
  { flush: 'post' },
);

watch(
  [() => props.activeItem, () => props.sections],
  () => {
    const item = props.activeItem;
    if (!props.keyboard || !item) return;
    document
      .getElementById(optionElementId(props.id, item))
      ?.scrollIntoView({ block: 'nearest' });
  },
  { flush: 'post' },
);
</script>

<!-- Pressing an item must not take focus from the input: arrow keys and typing
     go on working, and on phones the keyboard stays up. -->
<template>
  <div ref="results" class="relative" @mousedown.prevent>
    <BaseRow v-if="nested && touch" class="m-2">
      <BaseButton
        :icon="ChevronLeft"
        size="sm"
        :aria-label="t('common.actions.back')"
        @click="emit('back')"
      />
      <span class="text-sm text-on-ghost-muted font-medium">{{ title }}</span>
    </BaseRow>

    <div
      :id="id"
      :key="launching ? 'launcher' : title"
      role="listbox"
      :aria-label="title"
      :aria-orientation="launching ? 'horizontal' : 'vertical'"
      :aria-busy="loading"
      :class="{ 'search-options': !touch }"
    >
      <SearchLauncher
        v-if="launching"
        :listbox-id="id"
        :sections="sections"
        :active-item="activeItem"
        @activate="emit('activate', $event)"
        @select="emit('select', $event)"
      />
      <template v-else>
        <div
          v-for="(section, sectionIndex) in sections"
          :key="section.title ?? sectionIndex"
          role="group"
          :aria-labelledby="
            section.title && touch
              ? `${sectionIdPrefix}-${sectionIndex}`
              : undefined
          "
          class="not-first:mt-2"
          :class="{ 'px-1 py-2': !touch }"
        >
          <div
            v-if="section.title && touch"
            :id="`${sectionIdPrefix}-${sectionIndex}`"
            role="presentation"
            class="px-4 py-1.5 text-sm text-on-ghost-muted font-medium"
          >
            {{ section.title }}
          </div>
          <component
            :is="touch ? SearchOption : SearchMatch"
            v-for="(item, index) in section.items"
            :id="optionElementId(id, item)"
            :key="item.id"
            :item="item"
            :active="item === activeItem"
            v-bind="touch ? { separated: index > 0 } : {}"
            @click="emit('select', item)"
            @pointermove="activateOnMouseMove($event, item)"
          />
        </div>
      </template>
    </div>

    <!-- Not within the listbox, which may hold only options. -->
    <BaseButton
      v-if="clearable"
      class="absolute! top-0 right-1"
      size="sm"
      @click="emit('clear')"
    >
      {{ t('common.actions.clear') }}
    </BaseButton>

    <div
      v-if="!sections.length && loading && query.trim()"
      class="flex items-center justify-center h-40"
    >
      <BaseSpinner size="24px" />
    </div>
    <BaseEmptyState
      v-else-if="!sections.length && query.trim()"
      :icon="touch ? Search : undefined"
      class="px-4 wrap-anywhere"
      :class="{ 'pb-8!': !touch }"
      role="status"
    >
      {{ t('common.search.empty.title', { query: query.trim() }) }}
      <template #message>{{ t('common.search.empty.description') }}</template>
    </BaseEmptyState>

    <div v-if="touch" class="h-2" aria-hidden="true"></div>
  </div>
</template>

<style scoped>
/* Change surfaces once when typing starts or a picker opens. Subsequent
   keystrokes update the same list without replaying the entrance. */
.search-options {
  animation: reveal-options 280ms var(--ease-settle);
}

/* Let the page soften for a frame before drawing text over it, then uncover
   the rows from the top as SearchDialog's blur grows down behind them. */
.search-options[aria-orientation='vertical'] {
  animation:
    reveal-options 280ms var(--ease-settle),
    fade-in-results 115ms 24ms ease-out backwards,
    uncover-results var(--search-grow);
}

@keyframes fade-in-results {
  from {
    opacity: 0;
  }
}

/* Ends taller than the list ever shows, past the gradient's soft end. */
@keyframes uncover-results {
  from {
    mask: linear-gradient(black 75%, transparent) top / 100% 7rem no-repeat;
  }
  to {
    mask: linear-gradient(black 75%, transparent) top / 100% 45rem no-repeat;
  }
}

@keyframes reveal-options {
  from {
    translate: 0 -0.375rem;
  }
}
</style>
