import { ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';

/**
 * Which of the group's timetables a settings page shows: today's, unless
 * another was picked. The address keeps it, so a reload does too.
 */
export function useShownTimetable() {
  const route = useRoute();
  const router = useRouter();

  const { timetable } = route.query;
  // Not read from the route later on: a page sliding away keeps what it shows.
  const shownId = ref(typeof timetable === 'string' ? timetable : undefined);

  function show(id: string) {
    shownId.value = id;
    void router.replace({ query: { ...route.query, timetable: id } });
  }

  return { shownId, show };
}
