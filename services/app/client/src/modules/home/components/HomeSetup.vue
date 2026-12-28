<script lang="ts">
/** Kept while the app is open, so coming back to home asks differently. */
let previousTitleKey: string | null = null;
</script>

<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import type { useGroupSetup } from '@/modules/groups/composables/useGroupSetup';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { groupScheduleSetupRoute } from '@/modules/groups/utils/routes';
import { useLineKeys } from '@/modules/home/composables/useLineKeys';
import { pickLine } from '@/modules/home/utils/greetings';

const props = defineProps<{ setup: ReturnType<typeof useGroupSetup> }>();

const { t } = useI18n();
const router = useRouter();
const groupId = useGroupPageId();
const { findGroup } = useGroups();
const keysOf = useLineKeys();

const { steps, nextStep: step } = props.setup;

function pickInviteTitle() {
  // A standard group is a class, an Abitur group a whole year.
  const groupType = findGroup(groupId)?.groupType ?? 'regular';
  previousTitleKey = pickLine(
    [
      keysOf('home.invite.titles.any'),
      keysOf(`home.invite.titles.${groupType}`),
    ],
    previousTitleKey,
  );
  return previousTitleKey ?? '';
}
const inviteTitleKey = pickInviteTitle();

const texts = computed(() => {
  if (!step.value) return null;
  if (step.value === 'invite') {
    return {
      title: t(inviteTitleKey),
      description: t('home.invite.description'),
      action: t('groups.actions.invite'),
    };
  }
  return {
    title: t('home.setup.title'),
    description: t(`home.setup.descriptions.${step.value}`),
    action: t('common.actions.continue'),
  };
});

const stepNumber = computed(() =>
  step.value ? steps.value.indexOf(step.value) + 1 : 0,
);

const openSetup = () => void router.push(groupScheduleSetupRoute(groupId));
</script>

<!-- Goes on with setting up the group where it was left. -->
<template>
  <section
    v-if="texts"
    class="flex flex-col gap-4 md:flex-row md:items-center md:justify-between"
  >
    <div class="min-w-0">
      <div class="flex items-baseline justify-between gap-3 md:justify-start">
        <h2 class="min-w-0 text-balance">{{ texts.title }}</h2>
        <BaseStepCount :current="stepNumber" :total="steps.length" />
      </div>
      <p class="m-0 mt-1 text-pretty text-on-ghost-muted">
        {{ texts.description }}
      </p>
    </div>
    <BaseButton form variant="action" class="shrink-0" @click="openSetup">
      {{ texts.action }}
    </BaseButton>
  </section>
</template>
