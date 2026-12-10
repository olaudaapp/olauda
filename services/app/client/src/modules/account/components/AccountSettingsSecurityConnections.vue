<script setup lang="ts">
import { ref, type Component } from 'vue';
import { useI18n } from 'vue-i18n';
import { useQuery, useQueryClient } from '@tanstack/vue-query';
import {
  useOAuth,
  type LinkableProvider,
} from '@/modules/auth/composables/useOAuth';
import { useAccountAction } from '@/modules/account/composables/useAccountAction';
import AuthAppleIcon from '@/modules/auth/components/AuthAppleIcon.vue';
import AuthGoogleIcon from '@/modules/auth/components/AuthGoogleIcon.vue';
import { useToast } from '@/common/composables/useToast';
import { useLoadErrorToast } from '@/common/composables/useLoadErrorToast';
import { apiErrorMessage } from '@/api/errors';
import {
  accountKeys,
  linkedProvidersQuery,
} from '@/modules/account/utils/accountQueries';

// Brand names, the same in every language.
const PROVIDERS: {
  provider: LinkableProvider;
  name: string;
  icon: Component;
}[] = [
  { provider: 'google', name: 'Google', icon: AuthGoogleIcon },
  { provider: 'apple', name: 'Apple', icon: AuthAppleIcon },
];

const { t } = useI18n();
const toast = useToast();
const queryClient = useQueryClient();

const { unlinkProvider } = useOAuth();
const { running, run } = useAccountAction();

const query = useQuery(linkedProvidersQuery());
const {
  data: providers,
  isPending: loading,
  isError: loadFailed,
  refetch: fetchProviders,
} = query;

// Without the list the button would offer to link an account that may
// already be linked.
useLoadErrorToast(query, (err) =>
  apiErrorMessage(err, t('account.errors.load_connected_accounts')),
);
const unlinking = ref<LinkableProvider | null>(null);

function linkedEmail(provider: LinkableProvider): string | undefined {
  return providers.value?.find((p) => p.provider === provider)?.email;
}

async function handleUnlink(provider: LinkableProvider) {
  unlinking.value = provider;
  const result = await unlinkProvider(provider);
  await queryClient.invalidateQueries({ queryKey: accountKeys.all });
  unlinking.value = null;

  if (!result.ok && result.error) toast.error(result.error);
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <div v-if="loadFailed" class="flex justify-center">
      <BaseButton variant="ghost" @click="fetchProviders()">{{
        t('common.actions.retry')
      }}</BaseButton>
    </div>

    <div v-else-if="loading" class="flex justify-center p-4">
      <BaseSpinner on="ghost" size="20" />
    </div>

    <template v-else>
      <div
        v-for="{ provider, name, icon } in PROVIDERS"
        :key="provider"
        class="flex max-sm:flex-col items-center justify-between gap-4 py-3"
      >
        <div class="flex items-center max-sm:w-full gap-2">
          <div
            class="size-10 flex items-center justify-center flex-shrink-0 text-on-ghost"
            aria-hidden="true"
          >
            <component :is="icon" :size="24" />
          </div>
          <div class="flex flex-col gap-1">
            <span class="text-base/5 font-semibold text-on-ghost">{{
              name
            }}</span>
            <span
              v-if="linkedEmail(provider) !== undefined"
              class="text-sm/4 text-on-ghost-muted"
              >{{ linkedEmail(provider) }}</span
            >
          </div>
        </div>

        <BaseButton
          v-if="linkedEmail(provider) !== undefined"
          variant="ghost"
          :loading="unlinking === provider"
          :disabled="!!unlinking"
          class="max-sm:w-full"
          @click="handleUnlink(provider)"
        >
          {{ t('account.actions.unlink') }}
        </BaseButton>

        <BaseButton
          v-else
          variant="action"
          :loading="running === provider"
          :disabled="!!running"
          class="max-sm:w-full"
          @click="run(provider)"
        >
          {{ t('account.actions.link') }}
        </BaseButton>
      </div>
    </template>
  </div>
</template>
