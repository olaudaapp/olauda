<script setup lang="ts">
import { Search, X } from '@lucide/vue';
import type { HelpSearchEntry } from '~/utils/helpSearch';

defineProps<{ large?: boolean }>();

const { t, locale } = useI18n();
const localePath = useLocalePath();
const id = useId();
const root = useTemplateRef('root');
const input = useTemplateRef('input');

const query = ref('');
const open = ref(false);
const activeIndex = ref(0);
const entries = shallowRef<HelpSearchEntry[]>();

// Every article's text, loaded only once someone searches.
async function loadEntries() {
  if (entries.value) return;
  const perArticle = await Promise.all(
    HELP_ARTICLES.map(async ({ id: article }): Promise<HelpSearchEntry[]> => {
      const title = t(`help.articles.${article}.title`);
      const content = await loadHelpContent(locale.value, article);
      return [
        {
          article,
          title,
          keywords: t(`help.articles.${article}.keywords`),
          text: t(`help.articles.${article}.description`),
        },
        ...(content ?? []).map((section) => ({
          article,
          section: section.id,
          title: section.title,
          parent: title,
          text: searchTextOf(section.blocks),
        })),
      ];
    }),
  );
  entries.value = perArticle.flat();
}

const results = computed(() =>
  searchHelp(entries.value ?? [], query.value).map((entry) => ({
    ...entry,
    key: `${entry.article}-${entry.section ?? ''}`,
    to: localePath(helpRouteName(entry.article)) + (entry.section ? `#${entry.section}` : ''),
    excerpt: excerptOf(entry.text, query.value),
  })),
);
const showsResults = computed(() => open.value && !!entries.value && !!query.value.trim());

watch(query, () => {
  open.value = true;
  activeIndex.value = 0;
});

function moveActive(step: 1 | -1) {
  const count = results.value.length;
  if (!count) return;
  open.value = true;
  activeIndex.value = (activeIndex.value + step + count) % count;
}

async function openActive() {
  const result = results.value[activeIndex.value];
  if (!showsResults.value || !result) return;
  close();
  await navigateTo(result.to);
}

function close() {
  open.value = false;
  input.value?.blur();
}

function clear() {
  query.value = '';
  input.value?.focus();
}

function onEscape() {
  if (showsResults.value) open.value = false;
  else query.value = '';
}

onClickOutside(root, () => {
  open.value = false;
});

// The app opens its search with the same keys.
useEventListener('keydown', (event: KeyboardEvent) => {
  if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'k') return;
  event.preventDefault();
  input.value?.focus();
  input.value?.select();
});
</script>

<template>
  <div
    ref="root"
    role="search"
    class="relative"
    @focusout="!root?.contains($event.relatedTarget as Node) && (open = false)"
  >
    <Search
      :size="large ? 22 : 17"
      class="pointer-events-none absolute top-1/2 -translate-y-1/2 text-on-ghost-subtle"
      :class="large ? 'left-5' : 'left-3.5'"
      aria-hidden="true"
    />
    <input
      ref="input"
      v-model="query"
      type="text"
      role="combobox"
      enterkeyhint="go"
      autocomplete="off"
      autocapitalize="off"
      spellcheck="false"
      aria-autocomplete="list"
      :aria-label="t('help.search.label')"
      :aria-expanded="showsResults"
      :aria-controls="`${id}-results`"
      :aria-activedescendant="showsResults && results.length ? `${id}-${activeIndex}` : undefined"
      :placeholder="t('help.search.label')"
      class="w-full rounded-full bg-surface-subtle outline-offset-0 transition-colors duration-(--duration-hover) placeholder:text-on-ghost-subtle hover:bg-surface-raised focus:bg-surface-subtle"
      :class="large ? 'h-14 px-13 text-lg md:h-16' : 'h-11 px-10 text-base sm:text-sm'"
      @focus="
        loadEntries();
        open = true;
      "
      @keydown.down.prevent="moveActive(1)"
      @keydown.up.prevent="moveActive(-1)"
      @keydown.enter.prevent="openActive"
      @keydown.esc.prevent="onEscape"
    />
    <button
      v-if="query"
      type="button"
      :aria-label="t('help.search.clear')"
      class="absolute top-1/2 grid size-10 -translate-y-1/2 cursor-pointer place-items-center rounded-full text-on-ghost-subtle hover:text-on-ghost"
      :class="large ? 'right-3' : 'right-0.5'"
      @click="clear"
    >
      <X :size="large ? 20 : 16" aria-hidden="true" />
    </button>

    <div
      v-show="showsResults"
      class="absolute top-[calc(100%+0.5rem)] right-0 z-10 max-h-[min(32rem,65dvh)] overflow-y-auto overscroll-contain rounded-2xl border border-ghost-border bg-surface p-2 shadow-menu"
      :class="large ? 'left-0' : 'w-[min(28rem,calc(100vw-2*var(--spacing-gutter)))]'"
    >
      <div :id="`${id}-results`" role="listbox" :aria-label="t('help.search.results')">
        <NuxtLink
          v-for="(result, index) in results"
          :id="`${id}-${index}`"
          :key="result.key"
          :to="result.to"
          role="option"
          tabindex="-1"
          :aria-selected="index === activeIndex"
          class="block rounded-xl px-4 py-3 aria-selected:bg-ghost-hover"
          @mousemove="activeIndex = index"
          @click="close"
        >
          <span class="flex flex-wrap items-baseline gap-x-2">
            <span class="font-medium tracking-tight">{{ result.title }}</span>
            <span v-if="result.parent" class="text-label text-on-ghost-subtle">
              {{ result.parent }}
            </span>
          </span>
          <span class="mt-0.5 line-clamp-2 text-sm text-on-ghost-muted">{{ result.excerpt }}</span>
        </NuxtLink>
      </div>
      <p v-if="showsResults && !results.length" class="px-4 py-3 text-sm text-on-ghost-muted">
        {{ t('help.search.empty') }}
      </p>
    </div>
    <p class="sr-only" role="status">
      {{ showsResults ? t('help.search.count', results.length) : '' }}
    </p>
  </div>
</template>
