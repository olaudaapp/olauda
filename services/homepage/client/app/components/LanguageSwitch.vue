<script setup lang="ts">
import { Check, ChevronDown, Globe } from '@lucide/vue';

const { locale, locales, t, setLocaleCookie } = useI18n();
const switchLocalePath = useSwitchLocalePath();
const menu = useTemplateRef('menu');
const toggle = useTemplateRef('toggle');
const open = ref(false);

onClickOutside(menu, () => {
  open.value = false;
});

function closeMenu() {
  open.value = false;
  toggle.value?.focus();
}
</script>

<template>
  <div
    ref="menu"
    class="relative"
    @keydown.esc.stop="closeMenu"
    @focusout="!menu?.contains($event.relatedTarget as Node) && (open = false)"
  >
    <button
      ref="toggle"
      type="button"
      class="flex h-10 cursor-pointer items-center gap-1.5 rounded-full px-3 text-sm font-medium hover:bg-ghost-hover"
      :aria-label="t('nav.language') + ' · ' + locale.toUpperCase()"
      :aria-expanded="open"
      @click="open = !open"
    >
      <Globe :size="16" aria-hidden="true" />
      <span class="uppercase">{{ locale }}</span>
      <ChevronDown
        :size="14"
        class="transition-transform"
        :class="{ 'rotate-180': open }"
        aria-hidden="true"
      />
    </button>
    <nav
      v-show="open"
      class="languages absolute z-10 w-40 rounded-lg text-on-ghost border border-ghost-border bg-surface p-1.5 shadow-menu"
      :aria-label="t('nav.language')"
    >
      <NuxtLink
        v-for="item in locales"
        :key="item.code"
        :to="switchLocalePath(item.code)"
        :lang="item.language"
        :hreflang="item.language"
        :aria-current="locale === item.code ? 'true' : undefined"
        class="flex items-center justify-between rounded-md px-3 py-2 text-sm font-medium hover:bg-ghost-hover aria-current:bg-surface-subtle focus-visible:outline-current"
        @click="
          setLocaleCookie(item.code);
          closeMenu();
        "
      >
        {{ item.name }}
        <Check v-if="locale === item.code" :size="16" aria-hidden="true" />
      </NuxtLink>
    </nav>
  </div>
</template>
<style scoped>
header .languages {
  top: calc(100% + 0.5rem);
  right: 0;
}
footer .languages {
  bottom: calc(100% + 0.5rem);
  left: 0;
}
@media (min-width: 40rem) {
  footer .languages {
    left: auto;
    right: 0;
  }
}
</style>
