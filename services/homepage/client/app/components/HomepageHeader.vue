<script setup lang="ts">
import { ArrowUpRight, Menu, X } from '@lucide/vue';

const { t } = useI18n();
const localePath = useLocalePath();
const route = useRoute();
const nav = useSiteNav();
const appLinks = useAppLinks();
const { y } = useWindowScroll();

const scrolled = computed(() => y.value > 12);
const menuOpen = ref(false);

watch(
  () => route.fullPath,
  () => {
    menuOpen.value = false;
  },
);

onKeyStroke('Escape', () => {
  menuOpen.value = false;
});

watch(menuOpen, (open) => {
  if (import.meta.client) {
    document.documentElement.style.overflow = open ? 'hidden' : '';
  }
});

onBeforeUnmount(() => {
  if (import.meta.client) {
    document.documentElement.style.overflow = '';
  }
});
</script>

<template>
  <header
    class="sticky top-0 z-(--z-header) h-(--spacing-header) border-b transition-[background-color,border-color] duration-200"
    :class="
      scrolled || menuOpen
        ? 'border-ghost-border bg-glass backdrop-blur-xl'
        : 'border-transparent bg-canvas/80 backdrop-blur-md'
    "
  >
    <div class="page flex h-full items-center justify-between gap-4">
      <NuxtLink
        :to="localePath('index')"
        class="inline-flex shrink-0 items-center gap-2.5 font-display text-[1.1875rem] font-bold tracking-[-0.03em] text-on-ghost"
      >
        <BrandLogo class="size-6.5" />
        <span>Olauda</span>
      </NuxtLink>

      <nav :aria-label="t('nav.primary')" class="hidden items-center gap-1 md:flex">
        <NuxtLink
          v-for="item in nav"
          :key="item.key"
          :to="localePath(item.route)"
          class="inline-flex h-9 items-center rounded-full px-4 text-sm font-medium transition-colors duration-(--duration-hover)"
          :class="
            route.path === localePath(item.route)
              ? 'bg-surface-raised text-on-ghost'
              : 'text-on-ghost-muted hover:bg-ghost-hover hover:text-on-ghost'
          "
        >
          {{ t(`nav.${item.key}`) }}
        </NuxtLink>
      </nav>

      <div class="hidden items-center gap-2 md:flex">
        <BaseButton :href="appLinks.login" variant="ghost" size="sm">
          {{ t('common.sign_in') }}
        </BaseButton>
        <BaseButton :href="appLinks.register" variant="primary" size="sm">
          {{ t('common.create_account') }}
        </BaseButton>
      </div>

      <div class="flex items-center gap-2 md:hidden">
        <BaseButton :href="appLinks.register" variant="primary" size="sm">
          {{ t('common.create_account') }}
        </BaseButton>
        <button
          type="button"
          class="relative inline-flex size-9 cursor-pointer items-center justify-center rounded-full border border-ghost-border bg-surface-subtle text-on-ghost transition-colors hover:bg-surface-raised touch-target"
          :aria-expanded="menuOpen"
          aria-controls="mobile-nav-sheet"
          :aria-label="menuOpen ? t('nav.close_menu') : t('nav.open_menu')"
          @click="menuOpen = !menuOpen"
        >
          <X v-if="menuOpen" :size="18" aria-hidden="true" />
          <Menu v-else :size="18" aria-hidden="true" />
        </button>
      </div>
    </div>
  </header>

  <Transition
    enter-active-class="transition-transform duration-150 ease-settle"
    enter-from-class="-translate-y-2"
    leave-active-class="transition-opacity duration-100 ease-out"
    leave-to-class="opacity-0"
  >
    <div
      v-if="menuOpen"
      id="mobile-nav-sheet"
      class="fixed inset-x-0 top-(--spacing-header) bottom-0 z-(--z-sheet) flex flex-col justify-between overflow-y-auto bg-white px-(--spacing-gutter) py-8 dark:bg-onyx md:hidden"
    >
      <div class="flex flex-col gap-6">
        <nav :aria-label="t('nav.primary')" class="flex flex-col border-t border-ghost-border">
          <NuxtLink
            v-for="item in nav"
            :key="item.key"
            :to="localePath(item.route)"
            class="flex items-center justify-between border-b border-ghost-border py-4 font-display text-2xl font-bold tracking-[-0.02em]"
            :class="route.path === localePath(item.route) ? 'text-accent' : 'text-on-ghost'"
          >
            <span>{{ t(`nav.${item.key}`) }}</span>
            <ArrowUpRight :size="20" class="text-on-ghost-subtle" aria-hidden="true" />
          </NuxtLink>
        </nav>

        <div class="grid grid-cols-2 gap-3 pt-2">
          <BaseButton :href="appLinks.login" variant="secondary" size="lg" class="w-full">
            {{ t('common.sign_in') }}
          </BaseButton>
          <BaseButton :href="appLinks.register" variant="primary" size="lg" class="w-full">
            {{ t('common.create_account') }}
          </BaseButton>
        </div>
      </div>

      <div
        class="flex flex-wrap items-center justify-between gap-4 border-t border-ghost-border pt-6"
      >
        <LanguageSwitch />
        <ThemeSwitch />
      </div>
    </div>
  </Transition>
</template>
