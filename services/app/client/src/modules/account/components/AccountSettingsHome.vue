<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { useSuggestionsReset } from '@/modules/account/composables/useSuggestionsReset';

const { t } = useI18n();
const { resetSuggestions, resetting } = useSuggestionsReset();
</script>

<template>
  <div class="flex flex-col gap-8">
    <BaseSection
      :title="t('account.settings.home.suggestions.title')"
      :description="t('account.settings.home.suggestions.reset.description')"
    >
      <BaseButton surface :loading="resetting" @click="resetSuggestions">
        {{ t('account.actions.reset_suggestions') }}
      </BaseButton>
    </BaseSection>
  </div>
</template>
