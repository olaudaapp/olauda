<script setup lang="ts">
import { nextTick, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { Check, Pencil, Plus, Trash2, X } from '@lucide/vue';
import { passkeyIcon } from '@/modules/auth/utils/passkeyIcon';
import { usePasskeys } from '@/modules/account/composables/usePasskeys';
import { useAccountAction } from '@/modules/account/composables/useAccountAction';
import type { PasskeySummary as Passkey } from '@/api/schema';
import { useConfirmModal } from '@/shell/stores/useConfirmModal';
import { useToast } from '@/common/composables/useToast';
import { formatDate } from '@/common/utils/formatDate';

/** Mirrors the server's PASSKEY_NAME_MAX_CHARS. */
const NAME_MAX_LENGTH = 64;

const { t } = useI18n();
const toast = useToast();
const confirmModal = useConfirmModal();

const {
  passkeys,
  loading,
  loadFailed,
  fetchPasskeys,
  renamePasskey,
  removePasskey,
} = usePasskeys();
const { running, run } = useAccountAction();

const editingId = ref<string | null>(null);
const draftName = ref('');
const saving = ref(false);
const removingId = ref<string | null>(null);

let renameInput: { focus: () => void; select: () => void } | null = null;

function setRenameInput(el: unknown) {
  renameInput = el as typeof renameInput;
}

async function startRename(passkey: Passkey) {
  editingId.value = passkey.id;
  draftName.value = passkey.name;
  await nextTick();
  renameInput?.focus();
  renameInput?.select();
}

function cancelRename() {
  editingId.value = null;
  draftName.value = '';
}

async function saveRename(passkey: Passkey) {
  const name = draftName.value.trim();
  if (!name || name === passkey.name) {
    cancelRename();
    return;
  }

  saving.value = true;
  const result = await renamePasskey(passkey, name);
  saving.value = false;

  if (result.ok) {
    cancelRename();
  } else if (!result.dismissed) {
    toast.error(result.error);
  }
}

async function handleRemove(passkey: Passkey) {
  const confirmed = await confirmModal.ask({
    title: t('account.passkeys.confirm_remove.title'),
    content: t('account.passkeys.confirm_remove.description', {
      name: passkey.name,
    }),
    submitText: t('common.actions.remove'),
    danger: true,
  });
  if (!confirmed) return;

  removingId.value = passkey.id;
  const result = await removePasskey(passkey);
  removingId.value = null;

  if (!result.ok && !result.dismissed) toast.error(result.error);
}

function usageOf(passkey: Passkey): string[] {
  const added = t('account.passkeys.added', {
    date: formatDate(passkey.createdAt),
  });
  const used = passkey.lastUsedAt
    ? t('account.last_used', {
        date: formatDate(passkey.lastUsedAt),
      })
    : t('account.passkeys.never_used');
  return [added, used];
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <p class="text-sm/relaxed text-on-ghost-muted m-0">
      {{ t('account.passkeys.description') }}
    </p>

    <div v-if="loadFailed" class="flex justify-center">
      <BaseButton variant="ghost" @click="fetchPasskeys">
        {{ t('common.actions.retry') }}
      </BaseButton>
    </div>

    <div v-else-if="loading" class="flex flex-col">
      <template v-for="i in 2" :key="i">
        <div v-if="i > 1" class="separator ml-13"></div>
        <div class="flex gap-3 items-center py-3">
          <BaseSkeleton width="10" height="10" class="shrink-0" />
          <div class="flex flex-col gap-2 flex-1">
            <BaseSkeleton height="4" class="max-w-32" />
            <BaseSkeleton height="3" class="max-w-48" />
          </div>
        </div>
      </template>
    </div>

    <template v-else>
      <p
        v-if="passkeys.length === 0"
        class="text-sm text-on-ghost-muted text-center m-0 py-2"
      >
        {{ t('account.passkeys.empty') }}
      </p>

      <div v-else class="flex flex-col">
        <template v-for="(passkey, index) in passkeys" :key="passkey.id">
          <div v-if="index > 0" class="separator ml-13"></div>
          <div class="flex gap-3 items-center py-3">
            <div
              class="flex items-center justify-center size-10 text-on-ghost-muted shrink-0"
              aria-hidden="true"
            >
              <component :is="passkeyIcon" :size="24" />
            </div>

            <form
              v-if="editingId === passkey.id"
              class="flex flex-1 min-w-0 items-center gap-2"
              @submit.prevent="saveRename(passkey)"
            >
              <BaseInput
                :id="`passkey-name-${passkey.id}`"
                :ref="setRenameInput"
                v-model="draftName"
                :maxlength="NAME_MAX_LENGTH"
                :aria-label="t('account.passkeys.name')"
                required
                @keydown.esc.prevent="cancelRename"
              />
              <BaseTooltip
                :content="t('common.actions.save')"
                placement="bottom"
              >
                <BaseButton
                  type="submit"
                  variant="ghost"
                  :icon="Check"
                  :loading="saving"
                  :aria-label="t('common.actions.save')"
                />
              </BaseTooltip>
              <BaseTooltip
                :content="t('common.actions.cancel')"
                placement="bottom"
              >
                <BaseButton
                  variant="ghost"
                  :icon="X"
                  :aria-label="t('common.actions.cancel')"
                  @click="cancelRename"
                />
              </BaseTooltip>
            </form>

            <template v-else>
              <div class="flex flex-col flex-1 min-w-0">
                <span class="text-base font-semibold text-on-ghost truncate">
                  {{ passkey.name }}
                </span>
                <span
                  class="flex flex-wrap gap-x-3 text-sm text-on-ghost-muted"
                >
                  <span v-for="usage in usageOf(passkey)" :key="usage">
                    {{ usage }}
                  </span>
                </span>
              </div>

              <BaseTooltip
                :content="t('common.actions.rename')"
                placement="bottom"
              >
                <BaseButton
                  variant="ghost"
                  :icon="Pencil"
                  :aria-label="t('common.actions.rename')"
                  @click="startRename(passkey)"
                />
              </BaseTooltip>
              <BaseTooltip
                :content="t('common.actions.remove')"
                placement="bottom"
              >
                <BaseButton
                  variant="ghost"
                  :icon="Trash2"
                  :loading="removingId === passkey.id"
                  :aria-label="t('common.actions.remove')"
                  @click="handleRemove(passkey)"
                />
              </BaseTooltip>
            </template>
          </div>
        </template>
      </div>

      <BaseButton
        variant="action"
        full
        :icon="Plus"
        :loading="!!running"
        :disabled="!!running"
        @click="run('passkey')"
      >
        {{ t('account.actions.add_passkey') }}
      </BaseButton>
    </template>
  </div>
</template>
