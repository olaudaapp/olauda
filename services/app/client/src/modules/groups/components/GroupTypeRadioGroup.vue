<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { NavItem } from '@/common/components/BaseTabs.vue';
import { GROUP_TYPES, type GroupType } from '@/modules/groups/types';

defineProps<{
  disabled?: boolean;
}>();

const groupType = defineModel<GroupType>({ required: true });

const { t } = useI18n();

const typeTabs = computed<NavItem[]>(() =>
  GROUP_TYPES.map((type) => ({
    id: type,
    label: t(`groups.settings.type.options.${type}.value`),
  })),
);
</script>

<template>
  <fieldset
    class="w-full min-w-0 transition-opacity disabled:pointer-events-none disabled:opacity-60"
    :disabled="disabled"
  >
    <legend class="block text-on-ghost-muted text-sm mb-1.5">
      {{ t('groups.settings.type.label') }}
    </legend>
    <BaseTabs
      :items="typeTabs"
      :active-id="groupType"
      :label="t('groups.settings.type.label')"
      @change="groupType = $event as GroupType"
    />
    <!-- The descriptions share one cell, so choosing a type moves nothing. -->
    <div class="mt-2 grid">
      <p
        v-for="type in GROUP_TYPES"
        :key="type"
        class="col-start-1 row-start-1 m-0 text-sm text-on-ghost-muted transition-opacity duration-200 ease-out"
        :class="{ 'opacity-0': type !== groupType }"
        :aria-hidden="type !== groupType"
      >
        {{ t(`groups.settings.type.options.${type}.description`) }}
      </p>
    </div>
  </fieldset>
</template>
