<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { useSuggestionsReset } from '@/modules/account/composables/useSuggestionsReset';

const { t } = useI18n();
const { resetSuggestions, resetting } = useSuggestionsReset();
</script>

<template>
  <div class="flex flex-col gap-8">
    <section class="flex flex-col gap-2">
      <h3>{{ t('account.settings.home.suggestions.title') }}</h3>

      <div class="flex flex-col gap-3 max-w-160">
        <p class="text-sm/relaxed text-on-ghost-muted m-0!">
          {{ t('account.settings.home.suggestions.reset.description') }}
        </p>
        <div>
          <BaseButton surface :loading="resetting" @click="resetSuggestions">
            {{ t('account.actions.reset_suggestions') }}
          </BaseButton>
        </div>
      </div>
    </section>
  </div>
</template>
