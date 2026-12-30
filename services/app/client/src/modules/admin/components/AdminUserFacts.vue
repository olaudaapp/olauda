<script setup lang="ts">
import { computed } from 'vue';
import { useMinuteClock } from '@/common/composables/useMinuteClock';
import type { AdminUserDetails } from '@/modules/admin/types';
import {
  formatDate,
  formatDateTime,
  formatNumber,
} from '@/modules/admin/utils/format';
import { signInMethods, twoFactorState } from '@/modules/admin/utils/signIn';
import AdminFacts from './AdminFacts.vue';
import AdminTime from './AdminTime.vue';

const props = defineProps<{ user: AdminUserDetails }>();

const now = useMinuteClock();
const lockedUntil = computed(() => {
  const until = props.user.signIn?.lockedUntil;
  return until && new Date(until) > now.value ? until : null;
});
</script>

<template>
  <AdminFacts>
    <BaseFact v-if="user.bannedAt" label="Banned Since">
      <span class="text-danger">{{ formatDateTime(user.bannedAt) }}</span>
    </BaseFact>
    <BaseFact v-if="lockedUntil" label="Sign-In Locked Until">
      <span class="text-danger">{{ formatDateTime(lockedUntil) }}</span>
    </BaseFact>
    <BaseFact label="Last Active">
      <AdminTime v-if="user.lastActiveAt" :at="user.lastActiveAt" />
      <template v-else>Never</template>
    </BaseFact>
    <BaseFact label="Last Sign-In">
      <AdminTime v-if="user.lastLoginAt" :at="user.lastLoginAt" />
      <template v-else>Never</template>
    </BaseFact>
    <BaseFact label="Registered">{{ formatDate(user.createdAt) }}</BaseFact>
    <template v-if="user.signIn">
      <BaseFact label="Signs In With">{{
        signInMethods(user.signIn)
      }}</BaseFact>
      <BaseFact label="Two-Factor">{{ twoFactorState(user.signIn) }}</BaseFact>
      <BaseFact v-if="user.signIn.assistantCount" label="AI Assistants">{{
        formatNumber(user.signIn.assistantCount)
      }}</BaseFact>
    </template>
    <BaseFact v-else label="Signs In With">
      <span class="text-danger">No sign-in account</span>
    </BaseFact>
    <BaseFact label="Upheld Reports">{{
      formatNumber(user.upheldReportCount)
    }}</BaseFact>
  </AdminFacts>
</template>
