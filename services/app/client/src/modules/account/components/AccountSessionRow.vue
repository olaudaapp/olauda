<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { Laptop, Monitor, Smartphone } from '@lucide/vue';
import type { SessionInfo } from '@/api/schema';
import {
  sessionDevice,
  sessionLocation,
  type SessionDeviceKind,
} from '@/modules/account/utils/sessions';

const props = defineProps<{
  session: SessionInfo;
}>();

defineSlots<{
  /** Beside the location, such as when the session signed in. */
  meta?: () => unknown;
  /** Further details under the device. */
  default?: () => unknown;
  action?: () => unknown;
}>();

const { t } = useI18n();

const DEVICE_ICONS = {
  phone: Smartphone,
  computer: Laptop,
  unknown: Monitor,
} satisfies Record<SessionDeviceKind, unknown>;

const device = computed(() => sessionDevice(props.session, t));
const location = computed(() => sessionLocation(props.session.location, t));
</script>

<template>
  <div class="flex gap-3 items-center py-3">
    <div
      class="flex items-center justify-center size-10 text-on-ghost-muted shrink-0 self-start"
      aria-hidden="true"
    >
      <component :is="DEVICE_ICONS[device.kind]" :size="24" />
    </div>

    <div class="flex flex-col flex-1 min-w-0">
      <span class="text-base font-semibold text-on-ghost truncate">
        {{
          device.isApp
            ? t('account.sessions.app', device)
            : t('account.sessions.device', device)
        }}
      </span>
      <span class="flex flex-wrap gap-x-3 text-sm text-on-ghost-muted">
        <span>{{ location }}</span>
        <span v-if="$slots.meta"><slot name="meta" /></span>
      </span>
      <slot />
    </div>

    <slot name="action" />
  </div>
</template>
