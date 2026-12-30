<script setup lang="ts">
import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import type { SessionInfo } from '@/api/schema';
import {
  sessionDevice,
  sessionLocation,
} from '@/modules/account/utils/sessions';
import { formatDateTime } from '@/modules/admin/utils/format';
import AdminLink from './AdminLink.vue';
import AdminRows from './AdminRows.vue';
import AdminTime from './AdminTime.vue';

defineProps<{
  sessions: readonly SessionInfo[];
  /** Superadmins end their own sessions. */
  canSignOut: boolean;
  signingOutId?: string | null;
}>();

const emit = defineEmits<{ signOut: [session: SessionInfo] }>();

const { t } = useI18n();

const COLUMNS = [
  { label: 'Device' },
  { label: 'Location' },
  { label: 'IP Address' },
  { label: 'Signed In' },
  { label: 'Last Active' },
];

/** The one whose user agent is shown. */
const openId = ref<string | null>(null);

function toggle({ familyId }: SessionInfo) {
  openId.value = openId.value === familyId ? null : familyId;
}

function deviceOf(session: SessionInfo) {
  const device = sessionDevice(session, t);
  return device.isApp
    ? `Olauda app on ${device.os}`
    : `${device.browser} on ${device.os}`;
}

const logRoute = ({ ipAddress }: SessionInfo) => ({
  name: 'admin-log',
  query: { ip: ipAddress },
});
</script>

<template>
  <p v-if="!sessions.length" class="type-secondary">Signed in on no device.</p>
  <AdminRows
    v-else
    :items="sessions"
    :item-key="({ familyId }) => familyId"
    :columns="COLUMNS"
    wide
  >
    <template #name="{ item }">
      <button
        type="button"
        class="text-left hover:underline max-lg:after:absolute max-lg:after:inset-0"
        title="Its user agent"
        :aria-expanded="openId === item.familyId"
        @click="toggle(item)"
      >
        {{ deviceOf(item) }}
      </button>
    </template>
    <template #mark="{ item }">
      <span
        v-if="item.app?.version"
        class="ml-1.5 type-secondary font-normal tabular-nums"
        >{{ item.app.version }}</span
      >
      <!-- As wide as the column already is, instead of widening it. -->
      <code
        v-if="openId === item.familyId"
        class="relative block w-0 min-w-full pt-1 font-mono type-caption font-normal break-words whitespace-normal"
        >{{ item.userAgent ?? 'Unknown' }}</code
      >
    </template>
    <template #cells="{ item }">
      <td>{{ sessionLocation(item.location, t) }}</td>
      <td class="font-mono text-xs!">
        <RouterLink
          v-if="item.ipAddress"
          :to="logRoute(item)"
          class="hover:underline"
          title="Log entries from this address"
          >{{ item.ipAddress }}</RouterLink
        >
      </td>
      <td class="text-on-ghost-muted">{{ formatDateTime(item.issuedAt) }}</td>
      <td class="text-on-ghost-muted"><AdminTime :at="item.lastUsedAt" /></td>
    </template>
    <template #summary="{ item }">
      <div>
        {{ sessionLocation(item.location, t)
        }}<template v-if="item.ipAddress"
          >,
          <AdminLink :to="logRoute(item)">{{
            item.ipAddress
          }}</AdminLink></template
        >
      </div>
      <div>Active <AdminTime :at="item.lastUsedAt" /></div>
      <div>Signed in {{ formatDateTime(item.issuedAt) }}</div>
    </template>
    <template v-if="canSignOut" #action="{ item }">
      <BaseButton
        surface
        size="sm"
        :loading="signingOutId === item.familyId"
        @click="emit('signOut', item)"
      >
        Sign Out
      </BaseButton>
    </template>
  </AdminRows>
</template>
