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
import { useSearchPalette } from '@/modules/search/composables/useSearchPalette';
import { useSearchModal } from '@/modules/search/stores/useSearchModal';
import { optionElementId } from '@/modules/search/utils/sections';
import SearchDialog from './SearchDialog.vue';
import SearchHeaderOverlay from './SearchHeaderOverlay.vue';
import SearchResults from './SearchResults.vue';

const emit = defineEmits<{ cancel: [] }>();

const search = useSearchModal();
const listboxId = useId();
const results = useTemplateRef('results');
const shell = useTemplateRef<ComponentPublicInstance & { focus: () => void }>(
  'shell',
);

const {
  query,
  touch,
  launching,
  view,
  isNested,
  sections,
  activeItem,
  keyboard,
  setActive,
  select,
  back,
  handleKeydown,
} = useSearchPalette(
  () => emit('cancel'),
  () => results.value?.pageSize() ?? 1,
);

// A hardware keyboard can navigate even on a touch-first tablet.
const highlightedItem = computed(() =>
  touch.value && !keyboard.value ? undefined : activeItem.value,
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
    :is="touch ? SearchHeaderOverlay : SearchDialog"
    ref="shell"
    v-model="query"
    :inert="search.isPulling"
    :class="{ 'search-pull': search.isPulling }"
    :style="search.pullStyle"
    :label="view.title"
    :placeholder="view.placeholder"
    :input-attrs="inputAttrs"
    v-bind="touch ? {} : { nested: isNested, onBack: backToFullList }"
    @cancel="emit('cancel')"
  >
    <SearchResults
      :id="listboxId"
      ref="results"
      :title="view.title"
      :nested="isNested"
      :query="query"
      :sections="sections"
      :loading="view.loading"
      :launching="launching"
      :active-item="highlightedItem"
      :keyboard="keyboard"
      :touch="touch"
      @select="select"
      @activate="setActive"
      @back="backToFullList"
    />
  </component>
</template>
