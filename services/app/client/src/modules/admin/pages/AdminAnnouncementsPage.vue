<script setup lang="ts">
import { ref } from 'vue';
import { DeleteIcon, EditIcon } from '@/common/icons';
import AdminLoad from '@/modules/admin/components/AdminLoad.vue';
import AdminPageControls from '@/modules/admin/components/AdminPageControls.vue';
import AdminSystemAnnouncementFormModal from '@/modules/admin/components/AdminSystemAnnouncementFormModal.vue';
import { useAdminAnnouncements } from '@/modules/admin/composables/useAdminAnnouncements';
import type { AdminSystemAnnouncement } from '@/modules/admin/types';
import { formatDateTime, plural } from '@/modules/admin/utils/format';

const { query, remove } = useAdminAnnouncements();

/** What runs, then what is planned, the next to go live first. */
const sectionsOf = (announcements: readonly AdminSystemAnnouncement[]) =>
  [
    {
      title: 'Active',
      announcements: announcements.filter(({ status }) => status === 'active'),
    },
    {
      title: 'Scheduled',
      announcements: announcements
        .filter(({ status }) => status === 'scheduled')
        .toReversed(),
    },
  ].filter((section) => section.announcements.length > 0);

/** What a row tells about an announcement besides its text. */
function detailsOf({
  status,
  startsAt,
  endsAt,
  readCount,
  authorEmail,
}: AdminSystemAnnouncement) {
  const start = `${status === 'active' ? 'Since' : 'From'} ${formatDateTime(startsAt)}`;
  return [
    endsAt ? `${start} until ${formatDateTime(endsAt)}` : `${start}, no end`,
    ...(status === 'active' ? [`Read by ${plural(readCount, 'user')}`] : []),
    ...(authorEmail ? [authorEmail] : []),
  ];
}

const formOpen = ref(false);
/** Remounts the form, so each opening starts from a fresh draft. */
const formKey = ref(0);
const editing = ref<AdminSystemAnnouncement | null>(null);

function openForm(announcement: AdminSystemAnnouncement | null) {
  editing.value = announcement;
  formKey.value += 1;
  formOpen.value = true;
}
</script>

<template>
  <AdminPageControls>
    <BaseButton variant="action" @click="openForm(null)">
      New Announcement
    </BaseButton>
  </AdminPageControls>

  <div class="max-w-page">
    <AdminLoad
      v-slot="{ data }"
      :query="query"
      error="Couldn’t load the announcements."
    >
      <BaseEmptyState
        v-if="!data.length"
        message="An announcement shows at the top of the app for every user."
      >
        No Announcements
      </BaseEmptyState>
      <div v-else class="flex flex-col gap-10">
        <BaseSection
          v-for="section in sectionsOf(data)"
          :key="section.title"
          :title="section.title"
        >
          <ul class="flex flex-col gap-5">
            <li
              v-for="announcement in section.announcements"
              :key="announcement.id"
              class="flex items-start gap-3"
            >
              <div class="flex min-w-0 flex-1 flex-col gap-1">
                <p class="break-words text-on-ghost">
                  {{ announcement.content }}
                </p>
                <div class="flex flex-wrap gap-x-4 type-secondary">
                  <span
                    v-if="announcement.important"
                    class="font-semibold text-danger"
                    >Important</span
                  >
                  <span
                    v-for="detail in detailsOf(announcement)"
                    :key="detail"
                    class="min-w-0 break-words"
                    >{{ detail }}</span
                  >
                </div>
              </div>
              <div class="-my-1.5 flex shrink-0">
                <!-- Who has read one would never see a later change to it. -->
                <BaseIconButton
                  v-if="announcement.status === 'scheduled'"
                  label="Edit"
                  :icon="EditIcon"
                  @click="openForm(announcement)"
                />
                <BaseIconButton
                  label="Delete"
                  :icon="DeleteIcon"
                  @click="remove(announcement)"
                />
              </div>
            </li>
          </ul>
        </BaseSection>
      </div>
    </AdminLoad>
  </div>

  <AdminSystemAnnouncementFormModal
    v-if="formKey"
    :key="formKey"
    :open="formOpen"
    :announcement="editing"
    @cancel="formOpen = false"
    @saved="formOpen = false"
  />
</template>
