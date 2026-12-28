<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { AlertCircle } from '@lucide/vue';
import { entranceDelay } from '@/common/utils/entrance';

defineProps<{
  /** Left out while it is not known yet what the link is about. */
  title?: string;
  description?: string;
  /** The group once it is loaded. */
  group?: { name: string; avatarUrl?: string | null };
  /** A line below the group's name. */
  detail?: string;
  loading: boolean;
  /** The link no longer works, which is all there is to say. */
  broken: boolean;
}>();

defineSlots<{
  actions?(): unknown;
  'secondary-actions'?(): unknown;
}>();

const emit = defineEmits<{ (e: 'submit'): void }>();

const { t } = useI18n();

const AVATAR_SIZE = 48;

// The page chrome enters on mount; the group's details run their own wave once
// they arrive, so each order below counts from its own start.
const DESCRIPTION_ENTRANCE_ORDER = 1;
const ACTIONS_ENTRANCE_ORDER = 2;
const DETAIL_TITLE_ENTRANCE_ORDER = 1;
const DETAIL_SUBTITLE_ENTRANCE_ORDER = 2;
</script>

<!-- The page of a link that leads into a group: what it is for, the group, and
     what to do about it. -->
<template>
  <form
    novalidate
    class="flex flex-col w-full max-w-120 max-md:self-stretch md:max-h-[min(56rem,calc(100dvh-5rem))]"
    @submit.prevent="emit('submit')"
  >
    <div class="flex flex-col flex-1 justify-center gap-12">
      <div v-if="!broken && title">
        <h1 class="mb-2 text-center text-balance animate-enter">
          {{ title }}
        </h1>
        <p
          class="text-center text-balance m-0 animate-enter"
          :style="{
            '--enter-delay': entranceDelay(DESCRIPTION_ENTRANCE_ORDER),
          }"
        >
          {{ description }}
        </p>
      </div>

      <div
        v-if="!broken && (loading || group)"
        class="flex flex-col gap-4 justify-center items-center text-center"
      >
        <div class="grid place-items-center size-48">
          <div
            v-if="loading"
            role="status"
            class="loading-reveal flex flex-col items-center gap-3 text-sm font-medium text-on-ghost-muted"
          >
            <BaseSpinner size="32px" aria-hidden="true" />
            {{ t('common.states.loading') }}
          </div>
          <BaseAvatar
            v-else-if="group"
            :name="group.name"
            :picture="group.avatarUrl ?? undefined"
            :size="AVATAR_SIZE"
            class="avatar-bloom"
          />
        </div>
        <div>
          <div class="min-h-lh font-bold text-3xl text-on-ghost">
            <span
              v-if="!loading"
              class="inline-block animate-enter"
              :style="{
                '--enter-delay': entranceDelay(DETAIL_TITLE_ENTRANCE_ORDER),
              }"
            >
              {{ group?.name }}
            </span>
          </div>
          <div class="min-h-lh text-base text-on-ghost-muted">
            <span
              v-if="!loading"
              class="inline-block animate-enter"
              :style="{
                '--enter-delay': entranceDelay(DETAIL_SUBTITLE_ENTRANCE_ORDER),
              }"
            >
              {{ detail }}
            </span>
          </div>
        </div>
      </div>

      <div v-else-if="broken" class="flex flex-col items-center text-center">
        <AlertCircle class="mb-4 text-danger avatar-bloom" :size="64" />
        <h1
          class="text-center animate-enter"
          :style="{
            '--enter-delay': entranceDelay(DETAIL_TITLE_ENTRANCE_ORDER),
          }"
        >
          {{ title }}
        </h1>
        <p
          class="mt-2 mb-0 max-w-sm text-balance animate-enter"
          :style="{
            '--enter-delay': entranceDelay(DETAIL_SUBTITLE_ENTRANCE_ORDER),
          }"
        >
          {{ description }}
        </p>
      </div>
    </div>

    <BasePageActions
      v-if="$slots.actions"
      class="mt-16 animate-enter"
      :style="{ '--enter-delay': entranceDelay(ACTIONS_ENTRANCE_ORDER) }"
    >
      <slot name="actions"></slot>

      <template v-if="$slots['secondary-actions']" #secondary>
        <slot name="secondary-actions"></slot>
      </template>
    </BasePageActions>
  </form>
</template>

<style scoped>
/* Held back so a link that resolves quickly never flashes a spinner. */
.loading-reveal {
  animation: fade-in 300ms var(--ease-settle) 400ms backwards;
}

/* Focus and scale settle on separate curves, as in animate-enter, but the
   avatar grows in place instead of rising so it reads as the page's focal point. */
.avatar-bloom {
  animation:
    bloom-focus 700ms var(--ease-settle) backwards,
    bloom-grow 1000ms var(--ease-spring) backwards;
}

@keyframes bloom-focus {
  from {
    opacity: 0;
    filter: blur(16px);
  }
}

@keyframes bloom-grow {
  from {
    transform: scale(0.8);
  }
}
</style>
