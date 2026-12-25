<script setup lang="ts">
import { useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { useToast } from '@/common/composables/useToast';
import { useMfaChallenge } from '@/modules/auth/composables/useMfaChallenge';
import { continueAuthorization } from '@/modules/auth/utils/authorization';
import AuthMfaModal from '@/modules/auth/components/AuthMfaModal.vue';

const router = useRouter();
const { t } = useI18n();
const toast = useToast();
const { ready, passkeyAvailable, expire, settle } = useMfaChallenge(
  () => void handleMfaExpired(),
);

function handleMfaVerified() {
  settle();
  continueAuthorization();
}

async function handleMfaCancelled() {
  settle();
  await router.push({ name: 'login' });
}

async function handleMfaExpired() {
  toast(t('auth.errors.session_expired'));
  await router.replace({ name: 'login' });
}
</script>

<template>
  <AuthMfaModal
    v-if="ready"
    :passkey-available="passkeyAvailable"
    @verified="handleMfaVerified"
    @cancelled="handleMfaCancelled"
    @expired="expire"
  />
</template>
