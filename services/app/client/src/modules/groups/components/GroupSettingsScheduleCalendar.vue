<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { ChevronRight, Link, Plus } from '@lucide/vue';
import { apiErrorMessage } from '@/api/errors';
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
    toast.error(apiErrorMessage(err, t('schedule.errors.connect_calendar')));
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
      toast.error(
        apiErrorMessage(err, t('schedule.errors.disconnect_calendars')),
      ),
  });
}
</script>

<template>
  <div class="flex w-full flex-col gap-4">
    <p class="m-0 text-base/relaxed text-on-ghost-muted">
      {{ t('schedule.calendar_feed.description') }}
    </p>

    <div v-if="query.isPending.value" class="flex justify-center p-8">
      <BaseSpinner />
    </div>

    <BaseLoadError
      v-else-if="query.isLoadingError.value"
      @retry="query.refetch()"
    >
      {{ t('schedule.errors.load_calendars') }}
    </BaseLoadError>

    <template v-else>
      <div class="flex flex-col -mx-6">
        <BaseList
          :icon-width="6"
          :disabled="isChanging"
          @click="addToAppleCalendar"
        >
          <template #icon><AuthAppleIcon :size="24" /></template>
          <template #label>{{
            t('schedule.calendar_feed.apps.apple')
          }}</template>
          <component
            :is="hasAppleCalendar ? Plus : ChevronRight"
            :size="20"
            class="shrink-0 text-on-ghost-muted"
          />
        </BaseList>
        <BaseList
          :icon-width="6"
          :disabled="isChanging"
          @click="addToGoogleCalendar"
        >
          <template #icon><AuthGoogleIcon :size="22" /></template>
          <template #label>{{
            t('schedule.calendar_feed.apps.google')
          }}</template>
          <component
            :is="needsComputerForGoogle ? ChevronRight : Plus"
            :size="20"
            class="shrink-0 text-on-ghost-muted"
          />
        </BaseList>
        <BaseList
          :icon-width="6"
          :separator="false"
          :disabled="isChanging"
          @click="addToOtherApp"
        >
          <template #icon><Link :size="20" :stroke-width="1.8" /></template>
          <template #label>{{
            t('schedule.calendar_feed.apps.other')
          }}</template>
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
      :open="shownSteps === 'apple'"
      class="max-w-md!"
      @cancel="shownSteps = null"
    >
      <template #title>{{ t('schedule.calendar_feed.apps.apple') }}</template>
      <template #content>
        <p class="m-0 text-pretty text-on-ghost-muted">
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
      :open="shownSteps === 'google'"
      class="max-w-md!"
      @cancel="shownSteps = null"
    >
      <template #title>{{ t('schedule.calendar_feed.apps.google') }}</template>
      <template #content>
        <p class="mt-0 mb-4 text-on-ghost-muted">
          {{ t('schedule.calendar_feed.google_steps.description') }}
        </p>
        <ol class="m-0 flex list-decimal flex-col gap-3 pl-5">
          <li>
            {{ t('schedule.calendar_feed.google_steps.open', { site }) }}
          </li>
          <li>{{ t('schedule.calendar_feed.google_steps.select') }}</li>
          <li>{{ t('schedule.calendar_feed.google_steps.sync') }}</li>
        </ol>
      </template>
    </BaseModal>

    <BaseModal
      :open="shownSteps === 'other'"
      class="max-w-md!"
      @cancel="shownSteps = null"
    >
      <template #title>{{ t('schedule.calendar_feed.apps.other') }}</template>
      <template #content>
        <p class="mt-0 mb-6 text-on-ghost-muted">
          {{ t('schedule.calendar_feed.other_app') }}
        </p>
        <BaseButton
          type="button"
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
