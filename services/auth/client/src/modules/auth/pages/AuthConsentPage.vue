<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';
import { Unplug } from '@lucide/vue';
import { apiErrorMessage } from '@/api/errors';
import { useConsent } from '@/modules/auth/composables/useConsent';

const { t } = useI18n();
const route = useRoute();

const requestId =
  typeof route.query.request === 'string' ? route.query.request : '';
const {
  request,
  loading,
  loadFailed,
  reload,
  expired,
  deciding,
  decideError,
  decide,
} = useConsent(requestId);

const allowChanges = ref(false);

const error = computed(() =>
  decideError.value && !expired.value
    ? apiErrorMessage(decideError.value, t('auth.errors.connect_assistant'))
    : '',
);
</script>

<template>
  <div class="w-full max-w-105">
    <BaseEmptyState v-if="expired || !requestId" :icon="Unplug" full-page>
      {{ t('auth.connect_assistant.expired.title') }}
      <template #message>
        {{ t('auth.connect_assistant.expired.description') }}
      </template>
    </BaseEmptyState>

    <div v-else-if="loading" class="flex justify-center py-12">
      <BaseSpinner />
    </div>

    <BaseEmptyState v-else-if="loadFailed" :primary-action="reload">
      {{ t('auth.errors.load_connection') }}
      <template #primary-action-label>{{ t('common.actions.retry') }}</template>
    </BaseEmptyState>

    <template v-else-if="request">
      <div class="text-center mb-6">
        <h1 class="text-center! break-words">
          {{
            t('auth.connect_assistant.title_named', { name: request.agentName })
          }}
        </h1>
        <p class="text-sm text-on-ghost-muted mt-1!">
          {{ t('auth.connect_assistant.host', { host: request.redirectHost }) }}
        </p>
      </div>

      <BaseForm
        :submit="() => decide(true, allowChanges)"
        :cancel="() => decide(false, false)"
        :loading="deciding"
        :error="error"
      >
        <template #content>
          <p class="m-0! text-sm/relaxed">
            {{
              t('auth.connect_assistant.description', {
                name: request.agentName,
                email: request.email,
              })
            }}
          </p>
          <BaseCheckbox v-if="request.writeRequested" v-model="allowChanges">
            <span class="flex flex-col">
              <span>{{ t('auth.connect_assistant.allow_changes.label') }}</span>
              <span class="text-sm text-on-ghost-muted">
                {{
                  t('auth.connect_assistant.allow_changes.description', {
                    name: request.agentName,
                  })
                }}
              </span>
            </span>
          </BaseCheckbox>
          <p class="m-0! text-sm/relaxed text-on-ghost-muted">
            {{ t('auth.connect_assistant.limits') }}
          </p>
        </template>
        <template #cancel-text>{{ t('auth.actions.dont_allow') }}</template>
        <template #action-text>{{ t('auth.actions.connect') }}</template>
      </BaseForm>
    </template>
  </div>
</template>
