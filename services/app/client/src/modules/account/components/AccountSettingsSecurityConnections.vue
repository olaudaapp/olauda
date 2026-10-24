<script setup lang="ts">
import { ref, type Component } from 'vue';
import { useI18n } from 'vue-i18n';
import { useQuery, useQueryClient } from '@tanstack/vue-query';
import {
  useOAuth,
  type IdentityProvider,
} from '@/modules/auth/composables/useOAuth';
import { useAccountAction } from '@/modules/account/composables/useAccountAction';
import AuthAppleIcon from '@/modules/auth/components/AuthAppleIcon.vue';
import AuthGoogleIcon from '@/modules/auth/components/AuthGoogleIcon.vue';
import { useToast } from '@/common/composables/useToast';
import {
  accountKeys,
  linkedProvidersQuery,
} from '@/modules/account/utils/accountQueries';

const CONNECTIONS: {
  provider: IdentityProvider;
  name: string;
  icon: Component;
}[] = [
  { provider: 'google', name: 'Google', icon: AuthGoogleIcon },
  { provider: 'apple', name: 'Apple', icon: AuthAppleIcon },
];

const { t } = useI18n();
const toast = useToast();
const queryClient = useQueryClient();

const { unlinkAccount } = useOAuth();
const { running, run } = useAccountAction();

const { data: providers, isPending: loading } = useQuery(
  linkedProvidersQuery(),
);
const unlinking = ref<IdentityProvider | null>(null);

const linkedTo = (provider: IdentityProvider) =>
  providers.value?.find((p) => p.provider === provider);

async function handleUnlink(provider: IdentityProvider) {
  unlinking.value = provider;
  const result = await unlinkAccount(provider);
  await queryClient.invalidateQueries({ queryKey: accountKeys.all });
  unlinking.value = null;

  if (!result.ok && result.error) toast.error(result.error);
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <div v-if="loading" class="flex justify-center p-4">
      <BaseSpinner on="ghost" size="20" />
    </div>

    <template v-else>
      <div
        v-for="{ provider, name, icon } in CONNECTIONS"
        :key="provider"
        class="flex max-sm:flex-col items-center justify-between gap-4 py-3"
      >
        <div class="flex items-center max-sm:w-full gap-2">
          <div
            class="size-10 flex items-center justify-center flex-shrink-0"
            aria-hidden="true"
          >
            <component :is="icon" :size="24" />
          </div>
          <div class="flex flex-col gap-1">
            <span class="text-base/5 font-semibold text-on-ghost">{{
              name
            }}</span>
            <span
              v-if="linkedTo(provider)"
              class="text-sm/4 text-on-ghost-muted"
              >{{ linkedTo(provider)?.email }}</span
            >
          </div>
        </div>

        <BaseButton
          v-if="linkedTo(provider)"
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
