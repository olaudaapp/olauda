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
    :open="open"
    :submit="submit"
    :loading="loading"
    :close-button="false"
    danger
    :requirement="nameMatches"
    @cancel="cancel"
  >
    <template #title>
      {{ t('groups.delete.title') }}
    </template>

    <template #content>
      <i18n-t keypath="groups.delete.description" tag="p" class="m-0">
        <template #name>
          <strong class="select-all">{{ groupName }}</strong>
        </template>
      </i18n-t>
      <p v-if="hasCounts" class="m-0">
        {{
          t('groups.delete.affected', {
            members: t('groups.members.count', memberCount ?? 0),
            tasks: t('tasks.count', itemCount ?? 0),
          })
        }}
      </p>

      <BaseFormGroup id="delete-group-confirm">
        <BaseLabel for="delete-group-confirm">
          {{ t('groups.delete.confirm_name') }}
        </BaseLabel>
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

    <template #action-text>
      {{ t('common.actions.delete') }}
    </template>
  </BaseModal>
</template>
