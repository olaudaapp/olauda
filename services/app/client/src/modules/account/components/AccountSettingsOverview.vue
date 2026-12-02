<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { usePageSettings } from '@/modules/account/composables/usePageSettings';
import { useSuggestionsReset } from '@/modules/account/composables/useSuggestionsReset';

const { t } = useI18n();
const { settings, updateSetting } = usePageSettings('overview');
const { resetSuggestions, resetting } = useSuggestionsReset();
</script>

<template>
  <div class="flex flex-col gap-8">
    <section class="flex flex-col gap-2">
      <h3>{{ t('account.settings.overview.header') }}</h3>

      <div class="flex flex-col max-md:-mx-6">
        <BaseList
          toggle
          :separator="false"
          :checked="settings.tagline"
          @update:checked="updateSetting('tagline', $event)"
        >
          <template #label>
            {{ t('account.settings.overview.tagline.label') }}
          </template>
          <template #desc>
            {{ t('account.settings.overview.tagline.description') }}
          </template>
        </BaseList>
      </div>
    </section>

    <section class="flex flex-col gap-2">
      <h3>{{ t('account.settings.overview.suggestions.title') }}</h3>

      <div class="flex flex-col max-md:-mx-6">
        <BaseList
          toggle
          :separator="false"
          :checked="settings.suggestions"
          @update:checked="updateSetting('suggestions', $event)"
        >
          <template #label>
            {{ t('account.settings.overview.suggestions.show.label') }}
          </template>
          <template #desc>
            {{ t('account.settings.overview.suggestions.show.description') }}
          </template>
        </BaseList>
      </div>

      <div class="flex flex-col gap-3 max-w-160">
        <p class="text-sm/relaxed text-on-ghost-muted m-0!">
          {{ t('account.settings.overview.suggestions.reset.description') }}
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
