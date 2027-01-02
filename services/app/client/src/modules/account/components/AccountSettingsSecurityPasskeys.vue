<script setup lang="ts">
import { computed, nextTick, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import {
  CheckIcon,
  CloseIcon,
  DeleteIcon,
  EditIcon,
  PlusIcon,
} from '@/common/icons';
import { passkeyIcon } from '@/modules/auth/utils/passkeyIcon';
import { usePasskeys } from '@/modules/account/composables/usePasskeys';
import { useAccountAction } from '@/modules/account/composables/useAccountAction';
import type { PasskeySummary as Passkey } from '@/api/schema';
import { PLUS_ICON_CLASSES } from '@/shell/composables/usePageActions';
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

const isEmpty = computed(
  () => !loading.value && !loadFailed.value && passkeys.value.length === 0,
);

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
    <div class="flex items-center justify-between gap-4">
      <p class="type-prose">
        {{ t('account.passkeys.description') }}
      </p>
      <BaseIconButton
        v-if="!isEmpty"
        :label="t('account.actions.add_passkey')"
        variant="action"
        :icon="PlusIcon"
        :icon-classes="PLUS_ICON_CLASSES.md"
        :loading="!!running"
        @click="run('passkey')"
      />
    </div>

    <BaseLoadError v-if="loadFailed" @retry="fetchPasskeys">
      {{ t('account.errors.load_passkeys') }}
    </BaseLoadError>

    <BaseListSkeleton v-else-if="loading" :rows="2" />

    <BaseEmptyState
      v-else-if="isEmpty"
      :icon="passkeyIcon"
      :primary-label="t('account.actions.add_passkey')"
      :primary-action="() => run('passkey')"
      :primary-loading="!!running"
    >
      {{ t('account.passkeys.empty') }}
    </BaseEmptyState>

    <div v-else class="list-bleed">
      <BaseList
        v-for="(passkey, index) in passkeys"
        :key="passkey.id"
        readonly
        :icon-width="10"
        :separator="index < passkeys.length - 1"
      >
        <template #icon>
          <component :is="passkeyIcon" :size="24" class="text-on-ghost-muted" />
        </template>

        <template v-if="editingId === passkey.id" #label>
          <form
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
            <BaseIconButton
              :label="t('common.actions.save')"
              type="submit"
              :icon="CheckIcon"
              :loading="saving"
            />
            <BaseIconButton
              :label="t('common.actions.cancel')"
              :icon="CloseIcon"
              @click="cancelRename"
            />
          </form>
        </template>
        <template v-else #label>{{ passkey.name }}</template>
        <template v-if="editingId !== passkey.id" #desc>
          <span class="flex flex-wrap gap-x-3">
            <span v-for="usage in usageOf(passkey)" :key="usage">
              {{ usage }}
            </span>
          </span>
        </template>

        <template v-if="editingId !== passkey.id">
          <BaseIconButton
            :label="t('common.actions.rename')"
            :icon="EditIcon"
            @click="startRename(passkey)"
          />
          <BaseIconButton
            :label="t('common.actions.remove')"
            :icon="DeleteIcon"
            :loading="removingId === passkey.id"
            @click="handleRemove(passkey)"
          />
        </template>
      </BaseList>
    </div>
  </div>
</template>
