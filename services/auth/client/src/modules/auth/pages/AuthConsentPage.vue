<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';
import { Check, Shield, Unplug } from '@lucide/vue';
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
        <p class="text-sm text-on-ghost-muted mt-1! mb-0!">
          {{ request.email }}
        </p>
        <p
          class="inline-flex items-center gap-1.5 text-xs text-on-ghost-muted mt-2! mb-0! px-2.5 py-0.5 rounded-full bg-surface border border-ghost-border"
        >
          <Shield :size="12" aria-hidden="true" />
          <span>{{ request.redirectHost }}</span>
        </p>
      </div>

      <BaseForm
        :submit="() => decide(true, allowChanges)"
        :cancel="() => decide(false, false)"
        :loading="deciding"
        :error="error"
      >
        <template #content>
          <div
            class="flex flex-col gap-2 p-3.5 rounded-xl bg-surface border border-ghost-border"
          >
            <p class="m-0! text-xs font-semibold text-on-ghost-muted">
              {{ t('auth.connect_assistant.read_access.title') }}
            </p>
            <ul class="m-0 p-0 list-none flex flex-col gap-1.5 text-sm">
              <li class="flex items-start gap-2">
                <Check
                  :size="16"
                  class="text-on-ghost-muted shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span>{{
                  t('auth.connect_assistant.read_access.groups')
                }}</span>
              </li>
              <li class="flex items-start gap-2">
                <Check
                  :size="16"
                  class="text-on-ghost-muted shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span>{{
                  t('auth.connect_assistant.read_access.content')
                }}</span>
              </li>
            </ul>
          </div>

          <div
            v-if="request.writeRequested"
            class="p-3.5 rounded-xl bg-surface border border-ghost-border"
          >
            <BaseCheckbox v-model="allowChanges">
              <span class="flex flex-col gap-1">
                <span class="font-medium">{{
                  t('auth.connect_assistant.allow_changes.label')
                }}</span>
                <ul
                  class="m-0 pl-4 text-sm text-on-ghost-muted flex flex-col gap-0.5 list-disc"
                >
                  <li>
                    {{ t('auth.connect_assistant.allow_changes.tasks_notes') }}
                  </li>
                  <li>
                    {{ t('auth.connect_assistant.allow_changes.task_state') }}
                  </li>
                  <li>
                    {{ t('auth.connect_assistant.allow_changes.courses') }}
                  </li>
                  <li>
                    {{ t('auth.connect_assistant.allow_changes.no_delete') }}
                  </li>
                </ul>
              </span>
            </BaseCheckbox>
          </div>

          <p class="m-0! text-xs/relaxed text-on-ghost-muted">
            {{ t('auth.connect_assistant.limits') }}
          </p>
        </template>
        <template #cancel-text>{{ t('auth.actions.dont_allow') }}</template>
        <template #action-text>{{ t('auth.actions.connect') }}</template>
      </BaseForm>
    </template>
  </div>
</template>
