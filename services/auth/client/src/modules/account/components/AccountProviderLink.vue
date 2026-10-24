<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import type { AccountActionStateDto, IdentityProvider } from '@/api/schema';
import { providerIcons } from '@/modules/auth/utils/providers';

const props = defineProps<{
  state: AccountActionStateDto;
  provider: IdentityProvider;
}>();

const emit = defineEmits<{
  cancel: [];
}>();

const TEXT_KEYS: Record<
  IdentityProvider,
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
const keys = computed(() => TEXT_KEYS[props.provider]);

// A full navigation: the server sends the browser to the provider, and the
// provider back to this page with the result in the query.
function link(): void {
  leaving.value = true;
  window.location.assign(`/auth/account-action/${props.provider}/link`);
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <p class="m-0! text-sm/relaxed text-on-ghost-muted">
      {{ linked ? t(keys.linked) : t(keys.description) }}
    </p>
    <BaseButton
      v-if="!linked"
      type="button"
      variant="action"
      full
      :icon="providerIcons[provider]"
      :loading="leaving"
      @click="link"
    >
      {{ t(keys.link) }}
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
