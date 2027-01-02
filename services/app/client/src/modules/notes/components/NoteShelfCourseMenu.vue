<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useFloatingMenu } from '@/common/composables/useFloatingMenu';
import { useMenuTrigger } from '@/common/composables/useMenuTrigger';
import { ChevronDownIcon } from '@/common/icons';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { useShelfLabels } from '@/modules/notes/composables/useShelfLabels';
import { openShelf, type ShelfView } from '@/modules/notes/utils/shelves';

const props = defineProps<{ view: ShelfView }>();

const emit = defineEmits<{
  /** Null for the notes of every course. */
  (e: 'choose', courseId: string | null): void;
}>();

const { t } = useI18n();
const { shelfCourseName } = useShelfLabels(useGroupPageId());
const { isOpen, triggerRef, menuComponentRef, menuStyles, toggle, close } =
  useFloatingMenu({ offset: 4 });
const { handlers: menuTrigger } = useMenuTrigger(isOpen, toggle);

const selected = computed(() =>
  props.view.course
    ? shelfCourseName(props.view.course)
    : t('notes.courses.all'),
);

const noteCount = (courseId: string | null) =>
  t('notes.count', openShelf(props.view.shelf, courseId).notes.length);

function choose(courseId: string | null) {
  close();
  emit('choose', courseId);
}
</script>

<!-- The course whose notes a shelf shows, which opens the others on it. -->
<template>
  <button
    ref="triggerRef"
    type="button"
    class="relative -mx-2 flex min-w-0 max-w-full items-center gap-1 rounded-lg px-2 text-xl hover-brighten hover-fill touch-target"
    :class="{ 'bg-ghost-hover text-on-ghost': isOpen }"
    aria-haspopup="menu"
    :aria-expanded="isOpen"
    :aria-label="`${t('tasks.fields.course')}: ${selected}`"
    v-on="menuTrigger"
  >
    <span class="truncate">{{ selected }}</span>
    <ChevronDownIcon
      :size="20"
      class="shrink-0 transition-transform duration-200 ease-in-out"
      :class="{ 'rotate-180': isOpen }"
      aria-hidden="true"
    />
  </button>

  <Teleport to="body">
    <BaseMenu
      ref="menuComponentRef"
      :open="isOpen"
      :title="t('tasks.fields.course')"
      :style="menuStyles"
      class="min-w-60"
      @close="close"
    >
      <BaseMenuButton
        v-for="course in view.shelf.courses"
        :key="course.id"
        is-select
        :active="course.id === view.course?.id"
        @click="choose(course.id)"
      >
        {{ shelfCourseName(course) }}
        <template #value>{{ noteCount(course.id) }}</template>
      </BaseMenuButton>
      <BaseMenuDivider />
      <BaseMenuButton is-select :active="!view.course" @click="choose(null)">
        {{ t('notes.courses.all') }}
        <template #value>{{ noteCount(null) }}</template>
      </BaseMenuButton>
    </BaseMenu>
  </Teleport>
</template>
