<script setup lang="ts">
import {
  computed,
  useId,
  useTemplateRef,
  watch,
  type ComponentPublicInstance,
  type InputHTMLAttributes,
} from 'vue';
import { useOverlayLayer } from '@/common/composables/useOverlayLayer';
import { useIsMobileViewport } from '@/common/composables/useViewport';
import { useSearchPalette } from '@/modules/search/composables/useSearchPalette';
import { useSearchModal } from '@/modules/search/stores/useSearchModal';
import { optionElementId } from '@/modules/search/utils/sections';
import SearchDialog from './SearchDialog.vue';
import SearchHeaderOverlay from './SearchHeaderOverlay.vue';
import SearchResults from './SearchResults.vue';

const emit = defineEmits<{ cancel: [] }>();

const isMobile = useIsMobileViewport();
const search = useSearchModal();
const listboxId = useId();
const shell = useTemplateRef<ComponentPublicInstance & { focus: () => void }>(
  'shell',
);

const {
  query,
  view,
  isNested,
  sections,
  activeItem,
  setActive,
  select,
  back,
  handleKeydown,
} = useSearchPalette(() => emit('cancel'));

// Phones show no highlight: it and the hints that come with it are for arrow
// keys. Enter on the on-screen keyboard still picks the top result.
const highlightedItem = computed(() =>
  isMobile.value ? undefined : activeItem.value,
);

const inputAttrs = computed<InputHTMLAttributes>(() => ({
  role: 'combobox',
  'aria-expanded': true,
  'aria-controls': listboxId,
  'aria-autocomplete': 'list',
  'aria-activedescendant': highlightedItem.value
    ? optionElementId(listboxId, highlightedItem.value)
    : undefined,
  onKeydown: handleKeydown,
}));

// The back button unmounts with the view it leaves, taking focus with it.
function backToFullList() {
  back();
  shell.value?.focus();
}

// iOS needs focus in the opening tap or touchend. A preview already has a
// mounted input, but must leave the page in control until that release.
watch(
  [shell, () => search.isOpen],
  ([target, open]) => {
    if (open) target?.focus();
  },
  { flush: 'post' },
);

useOverlayLayer(() => search.isOpen, {
  dismiss: () => emit('cancel'),
  element: () => shell.value?.$el as HTMLElement | undefined,
  trapFocus: true,
});
</script>

<template>
  <component
    :is="isMobile ? SearchHeaderOverlay : SearchDialog"
    ref="shell"
    v-model="query"
    :inert="search.isPulling"
    :class="{ 'search-pull': search.isPulling }"
    :style="search.pullStyle"
    :label="view.title"
    :placeholder="view.placeholder"
    :input-attrs="inputAttrs"
    @cancel="emit('cancel')"
  >
    <SearchResults
      :id="listboxId"
      :title="view.title"
      :nested="isNested"
      :query="query"
      :sections="sections"
      :active-item="highlightedItem"
      :touch="isMobile"
      @select="select"
      @activate="setActive"
      @back="backToFullList"
    />
  </component>
</template>
