<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import type { AccountActionStateDto, Provider } from '@/api/schema';
import { usePageRestore } from '@/common/composables/usePageRestore';
import { PROVIDER_ICONS } from '@/modules/auth/utils/providers';

const props = withDefaults(
  defineProps<{
    state: AccountActionStateDto;
    provider: Provider;
    autoLink?: boolean;
  }>(),
  {
    autoLink: false,
  },
);

const emit = defineEmits<{
  cancel: [];
}>();

const TEXT_KEYS: Record<
  Provider,
  { description: string; linked: string; link: string }
> = {
  google: {
    description: 'account.google.description',
    linked: 'account.google.linked',
    link: 'account.actions.link_google',
  },
  apple: {
    description: 'account.apple.description',
    linked: 'account.apple.linked',
    link: 'account.actions.link_apple',
  },
};

const { t } = useI18n();
const leaving = ref(false);

const linked = computed(() => props.state.methods[props.provider]);
const text = computed(() => TEXT_KEYS[props.provider]);

// A full navigation: the server sends the browser to the provider, and the
// provider back to this page with the result in the query.
function link(): void {
  leaving.value = true;
  window.location.assign(`/auth/account-action/${props.provider}/link`);
}
usePageRestore(() => {
  leaving.value = false;
});

onMounted(() => {
  if (props.autoLink && !linked.value) {
    link();
  }
});
</script>

<template>
  <div v-if="leaving" class="flex justify-center py-8">
    <BaseSpinner />
  </div>

  <div v-else class="flex flex-col gap-4">
    <p class="m-0! text-sm/relaxed text-on-ghost-muted">
      {{ linked ? t(text.linked) : t(text.description) }}
    </p>
    <BaseButton
      v-if="!linked"
      type="button"
      variant="action"
      full
      :icon="PROVIDER_ICONS[provider]"
      :loading="leaving"
      @click="link"
    >
      {{ t(text.link) }}
    </BaseButton>
    <BaseButton
      type="button"
      surface
      variant="ghost"
      full
      @click="emit('cancel')"
    >
      {{ t('common.actions.cancel') }}
    </BaseButton>
  </div>
</template>
