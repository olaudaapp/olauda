<script setup lang="ts">
import { CalendarRange, Ellipsis, ListFilter, Paperclip, Plus, Search } from '@lucide/vue';
import CalendarAppIcon from './CalendarAppIcon.vue';

defineProps<{ text: string }>();

const { t } = useI18n();
const localePath = useLocalePath();

/** The app's icons for its controls. */
const ICONS: Record<string, Component> = {
  'calendar-range': CalendarRange,
  'calendar-app': CalendarAppIcon,
  ellipsis: Ellipsis,
  filter: ListFilter,
  paperclip: Paperclip,
  plus: Plus,
  search: Search,
};

/** Controls the texts show by their icon alone, so screen readers need the name. */
const UNNAMED_ICONS = ['plus', 'ellipsis'];

function hrefOf(target: string) {
  if (target.startsWith('page:')) return localePath(target.slice('page:'.length));
  if (/^[a-z]+:/.test(target)) return target;
  const [article, section] = target.split('#');
  return localePath(`help-${article}`) + (section ? `#${section}` : '');
}
</script>

<template>
  <template v-for="(part, index) in parseHelpText(text)" :key="index">
    <strong v-if="part.kind === 'strong'" class="font-medium text-on-ghost">{{ part.text }}</strong>
    <NuxtLink v-else-if="part.kind === 'link'" :to="hrefOf(part.target)" class="link text-on-ghost">
      {{ part.text }}
    </NuxtLink>
    <template v-else-if="part.kind === 'icon'">
      <component
        :is="ICONS[part.name]"
        class="inline-block size-[1.15em] align-[-0.2em] text-on-ghost"
        :stroke-width="1.9"
        aria-hidden="true"
      />
      <span v-if="UNNAMED_ICONS.includes(part.name)" class="sr-only">
        {{ t(`help.icons.${part.name}`) }}
      </span>
    </template>
    <template v-else>{{ part.text }}</template>
  </template>
</template>
