<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';
import {
  CalendarDays,
  CalendarX2,
  GraduationCap,
  ListChecks,
  ListTodo,
  SquarePen,
  Unplug,
} from '@lucide/vue';
import { apiErrorMessage } from '@/api/errors';
import AuthAssistantIcon from '@/modules/auth/components/AuthAssistantIcon.vue';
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
      <div class="flex flex-col items-center gap-4">
        <AuthAssistantIcon :redirect-host="request.redirectHost" :size="40" />
        <h1 class="text-center! break-words">
          {{
            t('auth.connect_assistant.title_named', { name: request.agentName })
          }}
        </h1>
      </div>

      <BaseForm
        class="mt-8"
        :submit="() => decide(true, allowChanges)"
        :cancel="() => decide(false, false)"
        :loading="deciding"
        :error="error"
      >
        <template #content>
          <div class="flex flex-col gap-8 text-sm">
            <!-- The assistant chose its name itself; where the connection
                 goes, it can't make up. -->
            <dl class="m-0 flex flex-col gap-2">
              <div class="flex justify-between gap-6">
                <dt class="shrink-0 text-on-ghost-muted">
                  {{ t('auth.connect_assistant.fields.destination') }}
                </dt>
                <dd class="m-0 min-w-0 text-right break-words">
                  {{ request.redirectHost }}
                </dd>
              </div>
              <div class="flex justify-between gap-6">
                <dt class="shrink-0 text-on-ghost-muted">
                  {{ t('auth.connect_assistant.fields.account') }}
                </dt>
                <dd class="m-0 min-w-0 text-right break-words">
                  {{ request.email }}
                </dd>
              </div>
            </dl>

            <section>
              <h2
                class="m-0! font-sans! text-base! font-medium! tracking-normal!"
              >
                {{ t('auth.connect_assistant.read_access.title') }}
              </h2>
              <ul class="m-0 mt-3 flex list-none flex-col gap-2.5 p-0">
                <li class="flex gap-3">
                  <CalendarDays
                    :size="18"
                    class="mt-px shrink-0"
                    aria-hidden="true"
                  />
                  {{ t('auth.connect_assistant.read_access.groups') }}
                </li>
                <li class="flex gap-3">
                  <ListTodo
                    :size="18"
                    class="mt-px shrink-0"
                    aria-hidden="true"
                  />
                  {{ t('auth.connect_assistant.read_access.content') }}
                </li>
              </ul>
            </section>

            <section v-if="request.writeRequested">
              <BaseSwitchRow
                v-model="allowChanges"
                :label="t('auth.connect_assistant.allow_changes.label')"
                aria-describedby="allowed-changes"
              />
              <ul
                id="allowed-changes"
                class="m-0 mt-3 flex list-none flex-col gap-2.5 p-0 transition-colors duration-150"
                :class="{ 'text-on-ghost-muted': !allowChanges }"
              >
                <li class="flex gap-3">
                  <SquarePen
                    :size="18"
                    class="mt-px shrink-0"
                    aria-hidden="true"
                  />
                  {{ t('auth.connect_assistant.allow_changes.tasks_notes') }}
                </li>
                <li class="flex gap-3">
                  <ListChecks
                    :size="18"
                    class="mt-px shrink-0"
                    aria-hidden="true"
                  />
                  {{ t('auth.connect_assistant.allow_changes.task_state') }}
                </li>
                <li class="flex gap-3">
                  <CalendarX2
                    :size="18"
                    class="mt-px shrink-0"
                    aria-hidden="true"
                  />
                  {{
                    t('auth.connect_assistant.allow_changes.schedule_changes')
                  }}
                </li>
                <li class="flex gap-3">
                  <GraduationCap
                    :size="18"
                    class="mt-px shrink-0"
                    aria-hidden="true"
                  />
                  {{ t('auth.connect_assistant.allow_changes.courses') }}
                </li>
              </ul>
            </section>

            <p class="m-0! text-xs/relaxed! text-on-ghost-muted">
              {{ t('auth.connect_assistant.limits') }}
            </p>
          </div>
        </template>
        <template #action-text>{{ t('auth.actions.connect') }}</template>
      </BaseForm>
    </template>
  </div>
</template>
