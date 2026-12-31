<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { getAvatarData } from '@/common/utils/avatarColor';
import { portraitOf } from '@/common/utils/portraits';

const { t } = useI18n();

const props = withDefaults(
  defineProps<{
    name?: string;
    picture?: string | null;
    /**
     * Whose it is, for people: without a picture they get a drawn character,
     * where a group shows its initial.
     */
    personId?: string;
    size?: number;
  }>(),
  {
    size: 8,
  },
);

const shownPicture = computed(
  () => props.picture || (props.personId && portraitOf(props.personId)),
);

const generated = computed(() => getAvatarData(props.name ?? ''));

const px = computed(() => props.size * 4);

const avatarStyle = computed(() => ({
  width: `${px.value}px`,
  height: `${px.value}px`,
}));

const generatedStyle = computed(() => ({
  ...avatarStyle.value,
  fontSize: `${px.value * 0.6}px`,
  background: generated.value.background,
}));
</script>

<template>
  <div
    class="flex items-center justify-center overflow-hidden shrink-0"
    :style="avatarStyle"
  >
    <img
      v-if="shownPicture"
      :src="shownPicture"
      :alt="t('common.profile_picture')"
      class="size-full object-cover rounded-full"
    />

    <div
      v-else
      class="flex items-center justify-center font-bold text-white select-none rounded-full shrink-0"
      :style="generatedStyle"
    >
      {{ generated.letter }}
    </div>
  </div>
</template>
