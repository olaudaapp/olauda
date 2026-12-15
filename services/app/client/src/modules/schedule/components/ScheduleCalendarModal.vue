<script setup lang="ts">
import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { CalendarPlus, Check, Copy } from '@lucide/vue';
import { apiErrorMessage } from '@/api/errors';
import { useLoadErrorToast } from '@/common/composables/useLoadErrorToast';
import { useToast } from '@/common/composables/useToast';
import { devicePlatform } from '@/common/utils/devicePlatform';
import { useConfirmModal } from '@/shell/stores/useConfirmModal';
import { useScheduleCalendarFeed } from '@/modules/schedule/composables/useScheduleCalendarFeed';
import {
  googleCalendarUrl,
  webcalUrl,
} from '@/modules/schedule/utils/calendarFeed';

const props = defineProps<{
  open: boolean;
  groupId: string;
}>();

defineEmits<{
  (e: 'cancel'): void;
}>();

const { t } = useI18n();
const toast = useToast();
const confirmModal = useConfirmModal();

const { query, feedUrl, renew, remove } = useScheduleCalendarFeed(
  props.groupId,
  () => props.open,
);

useLoadErrorToast(query, (err) =>
  apiErrorMessage(err, t('schedule.errors.load_calendar_link')),
);

const copied = ref(false);

/*
 * Android has no calendar app that takes `webcal:` links, so its calendar
 * subscribes through Google Calendar, which syncs to the device.
 */
const { isAndroid } = devicePlatform();

function createLink() {
  renew.mutate(undefined, {
    onError: (err) =>
      toast.error(
        apiErrorMessage(err, t('schedule.errors.create_calendar_link')),
      ),
  });
}

/** Calendar apps on the device take over `webcal:` links. */
function addToCalendar() {
  if (feedUrl.value) window.location.href = webcalUrl(feedUrl.value);
}

function addToGoogleCalendar() {
  if (feedUrl.value) {
    window.open(googleCalendarUrl(feedUrl.value), '_blank', 'noopener');
  }
}

async function copyLink() {
  if (!feedUrl.value) return;
  try {
    await navigator.clipboard.writeText(feedUrl.value);
    copied.value = true;
    setTimeout(() => {
      copied.value = false;
    }, 3000);
  } catch {
    toast.error(t('common.errors.copy_link'));
  }
}

async function resetLink() {
  const isConfirmed = await confirmModal.ask({
    title: t('schedule.calendar_feed.confirm_reset.title'),
    content: t('schedule.calendar_feed.confirm_reset.description'),
    submitText: t('schedule.actions.reset_calendar_link'),
    danger: true,
  });
  if (!isConfirmed) return;
  copied.value = false;
  renew.mutate(undefined, {
    onError: (err) =>
      toast.error(
        apiErrorMessage(err, t('schedule.errors.reset_calendar_link')),
      ),
  });
}

async function deleteLink() {
  const isConfirmed = await confirmModal.ask({
    title: t('schedule.calendar_feed.confirm_delete.title'),
    content: t('schedule.calendar_feed.confirm_delete.description'),
    submitText: t('common.actions.delete'),
    danger: true,
  });
  if (!isConfirmed) return;
  remove.mutate(undefined, {
    onError: (err) =>
      toast.error(
        apiErrorMessage(err, t('schedule.errors.delete_calendar_link')),
      ),
  });
}
</script>

<template>
  <BaseModal
    :open="open"
    :submit="undefined"
    :loading="false"
    :cancel="undefined"
    :close-button="false"
    header-actions
    @cancel="$emit('cancel')"
  >
    <template #title>{{ t('schedule.calendar_feed.title') }}</template>

    <template #content>
      <p class="text-on-ghost-muted mx-2! mt-0!">
        {{ t('schedule.calendar_feed.description') }}
      </p>

      <div v-if="query.isPending.value" class="flex justify-center mt-6">
        <BaseSpinner />
      </div>

      <div v-else-if="feedUrl" class="flex flex-wrap justify-center gap-2 mt-6">
        <BaseButton
          v-if="!isAndroid"
          surface
          variant="ghost"
          :icon="CalendarPlus"
          @click="addToCalendar"
        >
          {{ t('schedule.actions.add_to_calendar') }}
        </BaseButton>
        <BaseButton
          surface
          variant="ghost"
          :icon="isAndroid ? CalendarPlus : undefined"
          @click="addToGoogleCalendar"
        >
          {{ t('schedule.actions.add_to_google_calendar') }}
        </BaseButton>
        <BaseButton
          surface
          variant="ghost"
          :icon="copied ? Check : Copy"
          @click="copyLink"
        >
          {{ t('common.actions.copy_link') }}
        </BaseButton>
      </div>

      <div v-else-if="query.isError.value" class="flex justify-center mt-6">
        <BaseButton variant="ghost" @click="query.refetch()">
          {{ t('common.actions.retry') }}
        </BaseButton>
      </div>

      <div v-else class="flex justify-center mt-6">
        <BaseButton
          variant="action"
          :icon="CalendarPlus"
          :loading="renew.isPending.value"
          @click="createLink"
        >
          {{ t('schedule.actions.create_calendar_link') }}
        </BaseButton>
      </div>

      <p
        v-if="feedUrl && isAndroid"
        class="text-sm/relaxed text-on-ghost-muted mx-2! mt-6! mb-0!"
      >
        {{ t('schedule.calendar_feed.google_sync') }}
      </p>

      <p
        v-if="feedUrl"
        class="text-sm/relaxed text-on-ghost-muted mx-2! mt-6! mb-0!"
      >
        {{ t('schedule.calendar_feed.privacy') }}
      </p>

      <BaseRow
        stack-on-mobile
        justify="start"
        class="md:flex-row-reverse! mt-8"
      >
        <BaseButton
          type="button"
          form
          variant="action"
          @click="$emit('cancel')"
        >
          {{ t('common.actions.done') }}
        </BaseButton>
        <template v-if="feedUrl">
          <BaseButton
            type="button"
            form
            surface
            variant="ghost"
            :disabled="renew.isPending.value || remove.isPending.value"
            @click="resetLink"
          >
            {{ t('schedule.actions.reset_calendar_link') }}
          </BaseButton>
          <BaseButton
            type="button"
            form
            surface
            variant="ghost"
            :disabled="renew.isPending.value || remove.isPending.value"
            @click="deleteLink"
          >
            {{ t('schedule.actions.delete_calendar_link') }}
          </BaseButton>
        </template>
      </BaseRow>
    </template>
  </BaseModal>
</template>
