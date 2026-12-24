<script setup lang="ts">
import type { DocsBlock, DocsShortcut } from '~/utils/docsContent';

defineProps<{ blocks: DocsBlock[] }>();

// The server cannot tell the platform, so a Mac swaps in its own keys after mounting.
const isMac = shallowRef(false);
onMounted(() => {
  isMac.value = /Mac|iPhone|iPad/.test(navigator.userAgent);
});

const KEYS: Record<string, { mac: string; other: string }> = {
  mod: { mac: '⌘', other: 'Ctrl' },
  alt: { mac: '⌥', other: 'Alt' },
  shift: { mac: '⇧', other: 'Shift' },
};

const keysOf = ({ keys }: DocsShortcut) =>
  keys.map((key) => KEYS[key]?.[isMac.value ? 'mac' : 'other'] ?? key);
</script>

<template>
  <div class="flex flex-col gap-6">
    <template v-for="(block, index) in blocks" :key="index">
      <p v-if="typeof block === 'string'" class="max-w-prose"><DocsText :text="block" /></p>

      <ol v-else-if="'steps' in block" class="flex flex-col gap-4">
        <li
          v-for="(step, position) in block.steps"
          :key="position"
          class="flex gap-4 text-on-ghost lg:text-lg"
        >
          <span class="w-5 shrink-0 text-on-ghost-subtle tabular" aria-hidden="true">
            {{ position + 1 }}
          </span>
          <p class="max-w-prose"><DocsText :text="step" /></p>
        </li>
      </ol>

      <ul
        v-else-if="'list' in block"
        class="flex list-disc flex-col gap-3 pl-5 marker:text-on-ghost-subtle"
      >
        <li v-for="(item, position) in block.list" :key="position">
          <p class="max-w-prose"><DocsText :text="item" /></p>
        </li>
      </ul>

      <dl v-else-if="'terms' in block" class="flex flex-col gap-6">
        <div v-for="{ term, text } in block.terms" :key="term" class="max-w-prose">
          <dt class="font-medium text-on-ghost lg:text-lg"><DocsText :text="term" /></dt>
          <dd class="mt-1"><DocsText :text="text" /></dd>
        </div>
      </dl>

      <dl v-else-if="'shortcuts' in block" class="flex flex-col gap-3">
        <div
          v-for="shortcut in block.shortcuts"
          :key="shortcut.text"
          class="grid max-w-prose grid-cols-[8.5rem_1fr] gap-4"
        >
          <dt class="text-on-ghost">
            <kbd class="font-sans font-medium">{{
              keysOf(shortcut).join(isMac ? ' ' : ' + ')
            }}</kbd>
          </dt>
          <dd>{{ shortcut.text }}</dd>
        </div>
      </dl>

      <StoreBadges v-else-if="'widget' in block" />

      <p v-else class="max-w-prose text-sm"><DocsText :text="block.note" /></p>
    </template>
  </div>
</template>
