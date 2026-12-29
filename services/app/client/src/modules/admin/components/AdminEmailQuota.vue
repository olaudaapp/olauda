<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useAdminFormat } from '@/modules/admin/composables/useAdminFormat';
import type { EmailQuota } from '@/modules/admin/types';
import {
  EMAIL_QUOTA_WARNING_SHARE,
  emailQuotaShare,
} from '@/modules/admin/utils/emailQuota';

const props = defineProps<{
  quota: EmailQuota;
}>();

const { t, n } = useI18n();
const { fmtDate } = useAdminFormat();

const share = computed(() => emailQuotaShare(props.quota));
</script>

<template>
  <div>
    <div class="text-base font-medium text-on-ghost-muted">
      {{ t('admin.email.quota.title') }}
    </div>
    <div class="flex items-baseline gap-1.5 mt-1 tabular-nums">
      <span class="type-figure">{{ n(quota.used) }}</span>
      <span class="text-base text-on-ghost-muted">
        {{
          quota.limit == null
            ? t('admin.email.quota.unlimited')
            : t('admin.email.quota.of_limit', { limit: n(quota.limit) })
        }}
      </span>
    </div>

    <BaseProgressBar
      v-if="share !== null"
      class="mt-4"
      :value="share"
      :tone="share >= EMAIL_QUOTA_WARNING_SHARE ? 'danger' : 'accent'"
    />
    <div class="mt-1.5 type-secondary">
      {{ t('admin.email.quota.resets', { date: fmtDate(quota.resetsAt) }) }}
    </div>
  </div>
</template>
