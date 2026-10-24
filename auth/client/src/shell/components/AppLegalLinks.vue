<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useLegalLinks } from '@/shell/composables/useLegalLinks';

const { t } = useI18n();
const { imprintUrl, privacyPolicyUrl, termsUrl } = useLegalLinks();

const links = computed(() => [
  { label: t('shell.legal.imprint'), url: imprintUrl.value },
  { label: t('shell.legal.privacy'), url: privacyPolicyUrl.value },
  { label: t('shell.legal.terms'), url: termsUrl.value },
]);
</script>

<template>
  <nav
    :aria-label="t('shell.legal.label')"
    class="flex flex-wrap justify-center gap-x-6 gap-y-2"
  >
    <BaseLink
      v-for="link in links"
      :key="link.url"
      :to="link.url"
      class="text-sm text-on-ghost-muted"
    >
      {{ link.label }}
    </BaseLink>
  </nav>
</template>
