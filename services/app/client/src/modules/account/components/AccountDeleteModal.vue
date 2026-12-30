<script setup lang="ts">
import { watch } from 'vue';
import { I18nT, useI18n } from 'vue-i18n';
import { useDeleteAccount } from '@/modules/account/composables/useDeleteAccount';

const { t } = useI18n();

const props = defineProps<{
  email: string;
  open: boolean;
}>();

const emit = defineEmits<{
  (e: 'cancel'): void;
  (e: 'deleted'): void;
}>();

const { ownedGroups, understoodChecked, submitting, errorMsg, confirmDelete } =
  useDeleteAccount(emit);

watch(
  () => props.open,
  (open) => {
    if (open) {
      understoodChecked.value = false;
      errorMsg.value = '';
    }
  },
);
</script>

<template>
  <BaseModal
    :title="t('account.delete.title')"
    :submit-text="t('common.actions.delete')"
    :open="open"
    :submit="ownedGroups.length > 0 ? undefined : confirmDelete"
    :loading="submitting"
    :close-button="ownedGroups.length > 0"
    danger
    :requirement="understoodChecked"
    :error="errorMsg"
    @cancel="$emit('cancel')"
  >
    <template v-if="ownedGroups.length > 0" #content>
      <p>{{ t('account.errors.owns_group') }}</p>

      <div class="list-bleed mt-4 [--list-inset:--spacing(4)]">
        <BaseList
          v-for="(group, index) in ownedGroups"
          :key="group.id"
          :label="group.name"
          :icon-width="8"
          :separator="index !== ownedGroups.length - 1"
          :to="{ name: 'group-admin', params: { groupId: group.id } }"
          @click="$emit('cancel')"
        >
          <template #icon>
            <BaseAvatar
              :name="group.name"
              :picture="group.avatarUrl"
              :size="8"
            />
          </template>
        </BaseList>
      </div>
    </template>

    <template v-else #content>
      <i18n-t scope="global" keypath="account.delete.description" tag="p">
        <template #email>
          <strong>{{ email }}</strong>
        </template>
      </i18n-t>

      <BaseCheckbox v-model="understoodChecked">
        {{ t('account.delete.confirm') }}
      </BaseCheckbox>
    </template>
  </BaseModal>
</template>
