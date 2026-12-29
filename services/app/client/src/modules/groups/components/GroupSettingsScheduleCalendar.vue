<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { ChevronRight, Link, Plus } from '@lucide/vue';
import { toastError } from '@/api/toastError';
import { useAbsoluteUrl } from '@/common/composables/useAbsoluteUrl';
import { useQrCode } from '@/common/composables/useQrCode';
import { useToast } from '@/common/composables/useToast';
import { devicePlatform } from '@/common/utils/devicePlatform';
import { useConfirmModal } from '@/shell/stores/useConfirmModal';
import AuthAppleIcon from '@/modules/auth/components/AuthAppleIcon.vue';
import AuthGoogleIcon from '@/modules/auth/components/AuthGoogleIcon.vue';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { groupScheduleSettingsRoute } from '@/modules/groups/utils/routes';
import { useScheduleCalendarFeed } from '@/modules/schedule/composables/useScheduleCalendarFeed';
import {
  googleCalendarUrl,
  webcalUrl,
} from '@/modules/schedule/utils/calendarFeed';

const { t } = useI18n();
const toast = useToast();
const confirmModal = useConfirmModal();
const { absoluteUrl } = useAbsoluteUrl();

const groupId = useGroupPageId();
const { query, feedUrl, create, remove } = useScheduleCalendarFeed(groupId);

const { isMac, isAndroid, isIos } = devicePlatform();
/** Other devices only reach it on iCloud's website, which can't subscribe. */
const hasAppleCalendar = isMac || isIos;
/*
 * Google Calendar adds a calendar by its link only in a computer's browser;
 * on a phone or tablet its page opens without subscribing.
 */
const needsComputerForGoogle = isAndroid || isIos;
const site = new URL(absoluteUrl('/')).host;

const shownSteps = ref<'apple' | 'google' | 'other' | null>(null);

/** Leads an iPhone or iPad to this page, where one tap adds the calendar. */
const { qrCodeUrl } = useQrCode(() =>
  shownSteps.value === 'apple'
    ? absoluteUrl(groupScheduleSettingsRoute(groupId, 'calendar'))
    : null,
);

const isChanging = computed(
  () => create.isPending.value || remove.isPending.value,
);

/** The member's link, created the first time a calendar needs it. */
async function ensureFeedUrl(): Promise<string | null> {
  if (feedUrl.value) return feedUrl.value;
  try {
    return (await create.mutateAsync()).url ?? null;
  } catch (err) {
    toastError(err, t('schedule.errors.connect_calendar'));
    return null;
  }
}

/** The device's calendar app takes over `webcal:` links. */
async function addToAppleCalendar() {
  if (!hasAppleCalendar) {
    shownSteps.value = 'apple';
    return;
  }
  const url = await ensureFeedUrl();
  if (url) window.location.href = webcalUrl(url);
}

async function addToGoogleCalendar() {
  if (needsComputerForGoogle) {
    shownSteps.value = 'google';
    return;
  }
  // Browsers block a tab opened only once the link is there.
  const tab = window.open('', '_blank');
  if (tab) tab.opener = null;
  const url = await ensureFeedUrl();
  if (url) (tab ?? window).location.href = googleCalendarUrl(url);
  else tab?.close();
}

async function addToOtherApp() {
  shownSteps.value = 'other';
  if (!(await ensureFeedUrl())) shownSteps.value = null;
}

async function copyLink() {
  if (!feedUrl.value) return;
  try {
    await navigator.clipboard.writeText(feedUrl.value);
    shownSteps.value = null;
    toast(t('common.success.copy_link'));
  } catch {
    toast.error(t('common.errors.copy_link'));
  }
}

async function disconnect() {
  const isConfirmed = await confirmModal.ask({
    title: t('schedule.calendar_feed.confirm_disconnect.title'),
    content: t('schedule.calendar_feed.confirm_disconnect.description'),
    submitText: t('schedule.actions.disconnect_calendars'),
    danger: true,
  });
  if (!isConfirmed) return;
  remove.mutate(undefined, {
    onError: (err) =>
      toastError(err, t('schedule.errors.disconnect_calendars')),
  });
}
</script>

<template>
  <div class="flex w-full flex-col gap-4">
    <p class="type-prose">
      {{ t('schedule.calendar_feed.description') }}
    </p>

    <BaseLoading v-if="query.isPending.value" />

    <BaseLoadError
      v-else-if="query.isLoadingError.value"
      @retry="query.refetch()"
    >
      {{ t('schedule.errors.load_calendars') }}
    </BaseLoadError>

    <template v-else>
      <div class="list-bleed">
        <BaseList
          :label="t('schedule.calendar_feed.apps.apple')"
          :icon-width="6"
          :disabled="isChanging"
          @click="addToAppleCalendar"
        >
          <template #icon><AuthAppleIcon :size="24" /></template>
          <component
            :is="hasAppleCalendar ? Plus : ChevronRight"
            :size="20"
            class="shrink-0 text-on-ghost-muted"
          />
        </BaseList>
        <BaseList
          :label="t('schedule.calendar_feed.apps.google')"
          :icon-width="6"
          :disabled="isChanging"
          @click="addToGoogleCalendar"
        >
          <template #icon><AuthGoogleIcon :size="22" /></template>
          <component
            :is="needsComputerForGoogle ? ChevronRight : Plus"
            :size="20"
            class="shrink-0 text-on-ghost-muted"
          />
        </BaseList>
        <BaseList
          :icon="Link"
          :label="t('schedule.calendar_feed.apps.other')"
          :icon-width="6"
          :separator="false"
          :disabled="isChanging"
          @click="addToOtherApp"
        >
          <ChevronRight :size="20" class="shrink-0 text-on-ghost-muted" />
        </BaseList>
      </div>

      <BaseButton
        v-if="feedUrl"
        form
        surface
        class="mt-4"
        :disabled="isChanging"
        @click="disconnect"
      >
        {{ t('schedule.actions.disconnect_calendars') }}
      </BaseButton>
    </template>

    <BaseModal
      :title="t('schedule.calendar_feed.apps.apple')"
      :open="shownSteps === 'apple'"
      narrow
      @cancel="shownSteps = null"
    >
      <template #content>
        <p class="text-pretty">
          {{ t('schedule.calendar_feed.apple_setup.description', { site }) }}
        </p>
        <div class="mx-auto mt-6 mb-2 grid size-50 place-items-center">
          <img
            v-if="qrCodeUrl"
            :src="qrCodeUrl"
            :alt="t('schedule.calendar_feed.apple_setup.qr_code')"
            class="size-50 rounded-md"
          />
          <BaseSpinner v-else />
        </div>
      </template>
    </BaseModal>

    <BaseModal
      :title="t('schedule.calendar_feed.apps.google')"
      :open="shownSteps === 'google'"
      narrow
      @cancel="shownSteps = null"
    >
      <template #content>
        <p class="mb-4">
          {{ t('schedule.calendar_feed.google_steps.description') }}
        </p>
        <ol class="flex list-decimal flex-col gap-3 pl-5">
          <li>
            {{ t('schedule.calendar_feed.google_steps.open', { site }) }}
          </li>
          <li>{{ t('schedule.calendar_feed.google_steps.select') }}</li>
          <li>{{ t('schedule.calendar_feed.google_steps.sync') }}</li>
        </ol>
      </template>
    </BaseModal>

    <BaseModal
      :title="t('schedule.calendar_feed.apps.other')"
      :open="shownSteps === 'other'"
      narrow
      @cancel="shownSteps = null"
    >
      <template #content>
        <p class="mb-6">
          {{ t('schedule.calendar_feed.other_app') }}
        </p>
        <BaseButton
          form
          variant="action"
          :loading="!feedUrl"
          :disabled="!feedUrl"
          @click="copyLink"
        >
          {{ t('common.actions.copy_link') }}
        </BaseButton>
      </template>
    </BaseModal>
  </div>
</template>
