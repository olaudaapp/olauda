<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { I18nT, useI18n } from 'vue-i18n';

const props = defineProps<{
  open: boolean;
  groupName: string;
  loading?: boolean;
  memberCount?: number;
  itemCount?: number;
}>();

const emit = defineEmits<{
  (e: 'cancel'): void;
  (e: 'confirm'): void;
}>();

const { t } = useI18n();

const confirmationInput = ref('');

watch(
  () => props.open,
  (open) => {
    if (open) confirmationInput.value = '';
  },
);

const nameMatches = computed(
  () => confirmationInput.value.trim() === props.groupName.trim(),
);

const hasCounts = computed(
  () => props.memberCount !== undefined && props.itemCount !== undefined,
);

function cancel() {
  if (!props.loading) emit('cancel');
}

// The submit button is disabled until the name matches, but Enter can still
// reach the form, so the check is repeated here.
function submit() {
  if (nameMatches.value && !props.loading) emit('confirm');
}
</script>

<template>
  <BaseModal
    :title="t('groups.delete.title')"
    :submit-text="t('common.actions.delete')"
    :open="open"
    :submit="submit"
    :loading="loading"
    :close-button="false"
    danger
    :requirement="nameMatches"
    @cancel="cancel"
  >
    <template #content>
      <i18n-t scope="global" keypath="groups.delete.description" tag="p">
        <template #name>
          <strong class="select-all">{{ groupName }}</strong>
        </template>
      </i18n-t>
      <p v-if="hasCounts">
        {{
          t('groups.delete.affected', {
            members: t('groups.members.count', memberCount ?? 0),
            tasks: t('tasks.count', itemCount ?? 0),
          })
        }}
      </p>

      <BaseFormGroup
        id="delete-group-confirm"
        :label="t('groups.delete.confirm_name')"
      >
        <BaseInput
          id="delete-group-confirm"
          v-model="confirmationInput"
          type="text"
          autocomplete="off"
          autocapitalize="off"
          spellcheck="false"
          :placeholder="groupName"
        />
      </BaseFormGroup>
    </template>
  </BaseModal>
</template>
