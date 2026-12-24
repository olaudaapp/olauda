<script setup lang="ts">
import { ArrowUpRight, Menu, X } from '@lucide/vue';
const { t } = useI18n();
const localePath = useLocalePath();
const nav = useSiteNav();
const app = useAppLinks();
const open = ref(false);
const header = useTemplateRef('header');
const toggle = useTemplateRef('toggle');
const route = useRoute();
const routeBaseName = useRouteBaseName();
const overlay = computed(() => {
  const name = routeBaseName(route);
  return name === 'index' || name === 'features';
});
const docsArticle = useDocsArticle();

/** A help article counts as its own page and as part of the help. */
const isCurrent = (item: (typeof nav)[number]) => item.key === 'docs' && !!docsArticle.value;

watch(
  () => route.fullPath,
  () => {
    open.value = false;
  },
);
onClickOutside(header, () => {
  open.value = false;
});
function closeMenu() {
  if (!open.value) return;
  open.value = false;
  toggle.value?.focus();
}
</script>

<template>
  <header
    ref="header"
    class="z-(--z-header)"
    :class="[
      overlay ? 'absolute inset-x-0 top-0' : 'relative border-b border-ghost-border',
      overlay && !open ? 'inverse' : 'bg-canvas',
    ]"
    @keydown.esc="closeMenu"
  >
    <div
      class="page flex h-(--spacing-header) items-center justify-between gap-2 lg:grid lg:grid-cols-[1fr_auto_1fr]"
    >
      <NuxtLink :to="localePath('index')" class="wordmark lg:justify-self-start">Olauda</NuxtLink>
      <nav :aria-label="t('nav.primary')" class="hidden items-center gap-10 lg:flex">
        <NuxtLink
          v-for="item in nav"
          :key="item.key"
          :to="localePath(item.route)"
          class="nav-link"
          :class="{ active: isCurrent(item) }"
          active-class="active"
        >
          {{ t(`nav.${item.key}`) }}
        </NuxtLink>
      </nav>
      <div class="flex items-center justify-end gap-1 sm:gap-5">
        <LanguageSwitch @click="open = false" />
        <a
          :href="app.login"
          class="signin hidden min-h-11 items-center gap-3 rounded-full border px-5 text-sm font-medium sm:flex"
        >
          {{ t('common.sign_in') }} <ArrowUpRight :size="16" aria-hidden="true" />
        </a>
        <button
          ref="toggle"
          type="button"
          :aria-label="open ? t('nav.close_menu') : t('nav.open_menu')"
          aria-controls="navigation"
          :aria-expanded="open"
          class="grid size-11 cursor-pointer place-items-center lg:hidden"
          @click="open = !open"
        >
          <X v-if="open" :size="20" aria-hidden="true" /><Menu
            v-else
            :size="20"
            aria-hidden="true"
          />
        </button>
      </div>
    </div>
    <nav
      v-show="open"
      id="navigation"
      :aria-label="t('nav.primary')"
      class="absolute inset-x-0 top-full max-h-[calc(100dvh-var(--spacing-header))] overflow-auto border-y border-ghost-border bg-canvas px-gutter py-4 shadow-menu lg:hidden"
    >
      <NuxtLink
        v-for="item in nav"
        :key="item.key"
        :to="localePath(item.route)"
        active-class="active"
        class="block border-t border-ghost-border py-3 first:border-t-0 font-display text-xl tracking-tight"
        @click="open = false"
      >
        {{ t(`nav.${item.key}`) }}
      </NuxtLink>
      <a :href="app.login" class="nav-link mt-4 inline-block sm:hidden">{{
        t('common.sign_in')
      }}</a>
      <a :href="app.register" class="cta mt-4 w-full">{{ t('common.create_account') }}</a>
    </nav>
  </header>
</template>
<style scoped>
.nav-link {
  font-size: 0.965rem;
  font-weight: 500;
  letter-spacing: -0.02em;
  position: relative;
}
.nav-link::after {
  content: '';
  position: absolute;
  inset: auto 0 -0.25em;
  height: 1px;
  background: currentColor;
  opacity: 0;
}
.nav-link:is(:hover, .active)::after {
  opacity: 1;
}
.signin {
  border-color: color-mix(in srgb, currentColor 50%, transparent);
  transition:
    color 0.2s,
    background 0.2s;
}
.signin:hover {
  background: var(--color-action);
  color: var(--color-on-action);
}
</style>
