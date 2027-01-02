<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { SessionInfo } from '@/api/schema';
import { ComputerIcon, LaptopIcon, PhoneIcon } from '@/common/icons';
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
  phone: PhoneIcon,
  computer: LaptopIcon,
  unknown: ComputerIcon,
} satisfies Record<SessionDeviceKind, unknown>;

const device = computed(() => sessionDevice(props.session, t));
const location = computed(() => sessionLocation(props.session.location, t));
</script>

<template>
  <BaseList
    readonly
    :label="t(`account.sessions.${device.isApp ? 'app' : 'device'}`, device)"
  >
    <template #icon>
      <component
        :is="DEVICE_ICONS[device.kind]"
        :size="24"
        class="text-on-ghost-muted"
      />
    </template>
    <template #desc>
      <span class="flex flex-wrap gap-x-3">
        <span>{{ location }}</span>
        <span v-if="$slots.meta"><slot name="meta" /></span>
      </span>
      <slot />
    </template>
    <slot name="action" />
  </BaseList>
</template>
