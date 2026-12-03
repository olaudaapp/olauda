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

const CONSEQUENCE_KEYS = [
  'groups.delete.content',
  'groups.delete.schedule',
  'groups.delete.members',
  'groups.delete.invites',
] as const;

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
    danger
    :requirement="nameMatches"
    @cancel="cancel"
  >
    <template #title>
      {{ t('groups.delete.title') }}
    </template>

    <template #content>
      <div class="bg-danger-hover border border-danger rounded-xl px-3 py-2">
        <strong class="font-sans text-lg text-danger block mb-2">{{
          t('groups.delete.warning', { name: groupName })
        }}</strong>
        <p v-if="hasCounts" class="text-sm text-on-ghost font-bold m-0 mb-2">
          {{
            t('groups.delete.affected', {
              members: t('groups.members.count', memberCount ?? 0),
              tasks: t('tasks.count', itemCount ?? 0),
            })
          }}
        </p>
        <ul class="text-sm/relaxed text-on-ghost m-0 pl-5 list-disc">
          <li v-for="key in CONSEQUENCE_KEYS" :key="key">
            {{ t(key) }}
          </li>
        </ul>
        <p class="text-sm/relaxed text-on-ghost font-bold m-0 mt-2">
          {{ t('groups.delete.irreversible') }}
        </p>
      </div>

      <BaseFormGroup id="delete-group-confirm">
        <BaseLabel for="delete-group-confirm">
          <i18n-t keypath="groups.delete.confirm_name">
            <template #name>
              <strong class="select-all">{{ groupName }}</strong>
            </template>
          </i18n-t>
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
      {{ t('groups.actions.delete_permanently') }}
    </template>
  </BaseModal>
</template>
