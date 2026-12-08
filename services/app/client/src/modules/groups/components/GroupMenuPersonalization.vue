<script setup lang="ts">
import { computed } from 'vue';
import { Filter, LayoutGrid } from '@lucide/vue';
import { useI18n } from 'vue-i18n';
import { usePersonalization } from '@/modules/courses/composables/usePersonalization';
import { useGroups } from '@/modules/groups/composables/useGroups';

const props = defineProps<{
  groupId: string;
}>();

const { t } = useI18n();
const { findGroup } = useGroups();
const { setPersonalization } = usePersonalization();

const current = computed(() => findGroup(props.groupId)?.personalized ?? true);

const dropdownValue = computed({
  get: () => (current.value ? 'yes' : 'no'),
  set: (value: string) => {
    const personalized = value === 'yes';
    if (personalized !== current.value) {
      void setPersonalization(props.groupId, personalized);
    }
  },
});

const options = computed(() => [
  {
    value: 'yes',
    label: t('account.settings.personalization.options.mine'),
    icon: Filter,
  },
  {
    value: 'no',
    label: t('account.settings.personalization.options.all'),
    icon: LayoutGrid,
  },
]);
</script>

<template>
  <BaseMenuSelect
    v-model="dropdownValue"
    :options="options"
    :prefix="t('account.settings.personalization.label')"
  />
</template>
