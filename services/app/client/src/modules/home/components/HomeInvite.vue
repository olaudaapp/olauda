<script lang="ts">
/** Kept while the app is open, so coming back to home asks differently. */
let previousTitleKey: string | null = null;
</script>

<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { useGroupMenuActions } from '@/modules/groups/composables/useGroupMenuActions';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { useLineKeys } from '@/modules/home/composables/useLineKeys';
import { pickLine } from '@/modules/home/utils/greetings';

const { t } = useI18n();
const groupId = useGroupPageId();
const { findGroup } = useGroups();
const { inviteMembers } = useGroupMenuActions();
const keysOf = useLineKeys();

// A standard group is a class, an Abitur group a whole year.
const groupType = findGroup(groupId)?.groupType ?? 'regular';
const titleKey =
  pickLine(
    [
      keysOf('home.invite.titles.any'),
      keysOf(`home.invite.titles.${groupType}`),
    ],
    previousTitleKey,
  ) ?? '';
previousTitleKey = titleKey;
</script>

<!-- Asks whoever is alone in their group to bring the others in. -->
<template>
  <section
    class="flex flex-col gap-4 md:flex-row md:items-center md:justify-between"
  >
    <div class="min-w-0">
      <h2 class="text-balance">{{ t(titleKey) }}</h2>
      <p class="m-0 mt-1 text-pretty text-on-ghost-muted">
        {{ t('home.invite.description') }}
      </p>
    </div>
    <BaseButton
      form
      variant="action"
      class="shrink-0"
      @click="inviteMembers(groupId)"
    >
      {{ t('groups.actions.invite') }}
    </BaseButton>
  </section>
</template>
