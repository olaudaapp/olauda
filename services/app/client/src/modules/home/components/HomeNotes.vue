<script setup lang="ts">
import { computed } from 'vue';
import { storeToRefs } from 'pinia';
import { useI18n } from 'vue-i18n';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import NoteRow from '@/modules/notes/components/NoteRow.vue';
import { useNoteLibrary } from '@/modules/notes/composables/useNoteLibrary';
import { noteLibraryRoute } from '@/modules/notes/utils/routes';
import { addedByOthersSince } from '@/modules/home/utils/news';
import HomeSection from './HomeSection.vue';

const props = defineProps<{ since: Date }>();

const NOTE_COUNT = 3;

const { t } = useI18n();
const groupId = useGroupPageId();
const { user } = storeToRefs(useUserStore());
const library = useNoteLibrary(groupId);

const newNotes = computed(() =>
  addedByOthersSince(library.notes.value, props.since, user.value?.id)
    .filter(({ takesCourse }) => takesCourse)
    .slice(0, NOTE_COUNT),
);
</script>

<!-- What classmates wrote down in the member's courses lately. -->
<template>
  <HomeSection
    v-if="newNotes.length > 0"
    :heading="t('home.new_notes.title')"
    :to="noteLibraryRoute(groupId)"
  >
    <div class="-mx-4 flex flex-col md:-mx-3">
      <template v-for="(note, index) in newNotes" :key="note.id">
        <div v-if="index > 0" class="separator mx-4 md:mx-3"></div>
        <NoteRow :note="note" :group-id="groupId" show-subject />
      </template>
    </div>
  </HomeSection>
</template>
