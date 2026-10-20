<script setup lang="ts">
import { useInvite } from '@/modules/groups/composables/useInvite';
import { ref, computed, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { Copy, Check, Share } from '@lucide/vue';
import { useToast } from '@/common/composables/useToast';
import { useAbsoluteUrl } from '@/common/composables/useAbsoluteUrl';
import { useQrCode } from '@/common/composables/useQrCode';
import { inviteRoute } from '@/modules/groups/utils/invites';

const { t } = useI18n();

const toast = useToast();
const { createInvite } = useInvite();
const { absoluteUrl } = useAbsoluteUrl();

const props = defineProps<{
  open: boolean;
  token: string | null;
  groupId: string;
}>();

defineEmits<{
  (e: 'cancel'): void;
}>();

const currentToken = ref<string | null>(null);
const copied = ref(false);
const creatingLink = ref(false);

watch(
  () => props.token,
  (newVal) => {
    currentToken.value = newVal;
    copied.value = false;
  },
  { immediate: true },
);

const inviteUrl = computed(() =>
  currentToken.value ? absoluteUrl(inviteRoute(currentToken.value)) : '',
);

const { qrCodeUrl } = useQrCode(inviteUrl);

const canShare = typeof navigator.share === 'function';

async function shareLink() {
  if (!inviteUrl.value) return;

  try {
    await navigator.share({ url: inviteUrl.value });
  } catch (e) {
    // Closing the share sheet is the user's choice, not a failure.
    if (e instanceof DOMException && e.name === 'AbortError') return;
    await copyLink();
  }
}

async function copyLink() {
  if (!inviteUrl.value) return;

  try {
    await navigator.clipboard.writeText(inviteUrl.value);
    copied.value = true;
    setTimeout(() => {
      copied.value = false;
    }, 3000);
  } catch {
    toast.error(t('common.errors.copy_link'));
  }
}

/** Each link works once, so the next person gets a link of their own. */
async function inviteAnotherPerson() {
  if (creatingLink.value) return;

  creatingLink.value = true;
  try {
    const res = await createInvite(
      props.groupId,
      t('groups.errors.new_invite_link'),
    );
    if (res.ok) {
      currentToken.value = res.token;
      copied.value = false;
      toast.success(t('groups.success.invite_another_member'));
    } else {
      toast.error(res.error);
    }
  } finally {
    creatingLink.value = false;
  }
}
</script>

<template>
  <BaseModal
    :open="open"
    :submit="undefined"
    :loading="false"
    :cancel="undefined"
    :close-button="false"
    header-actions
    @cancel="$emit('cancel')"
  >
    <template #title>{{ t('groups.invites.share.title') }}</template>

    <template #content>
      <p class="text-on-ghost-muted mx-2! mt-0!">
        {{ t('groups.invites.share.description') }}
      </p>

      <div v-if="qrCodeUrl" class="flex justify-center mx-auto mt-8">
        <img
          :src="qrCodeUrl"
          :alt="t('groups.invites.share.qr_code')"
          class="w-50 h-50 rounded-md"
        />
      </div>

      <div class="flex justify-center mt-4">
        <BaseButton
          v-if="canShare"
          type="button"
          surface
          variant="ghost"
          :icon="Share"
          @click="shareLink"
        >
          {{ t('groups.actions.share_link') }}
        </BaseButton>
        <BaseButton
          v-else
          type="button"
          surface
          variant="ghost"
          :icon="copied ? Check : Copy"
          @click="copyLink"
        >
          {{ t('groups.actions.copy_link') }}
        </BaseButton>
      </div>

      <BaseRow
        stack-on-mobile
        justify="start"
        class="md:flex-row-reverse! mt-8"
      >
        <BaseButton
          type="button"
          form
          variant="action"
          @click="$emit('cancel')"
        >
          {{ t('common.actions.done') }}
        </BaseButton>
        <BaseButton
          type="button"
          form
          surface
          variant="ghost"
          :disabled="creatingLink"
          @click="inviteAnotherPerson"
        >
          {{ t('groups.actions.invite_another_member') }}
        </BaseButton>
      </BaseRow>
    </template>
  </BaseModal>
</template>
