<script setup lang="ts">
const { t, locale } = useI18n();

const THURSDAY = new Date(Date.UTC(2026, 11, 10));
const weekday = computed(() =>
  new Intl.DateTimeFormat(locale.value, { weekday: 'long', timeZone: 'UTC' }).format(THURSDAY),
);
/** The lessons the photographed timetable has on this day. */
const lessons = [
  { subject: 'biology', time: '8:00', room: 'N204' },
  { subject: 'language', time: '9:50', room: 'A108' },
  { subject: 'math', time: '10:35', room: 'A112', newRoom: 'B204' },
  { subject: 'chemistry', time: '11:35', room: 'N105' },
] as const;

/**
 * The page arrives with the room already changed. In the browser the change waits until the day
 * is on screen, so it happens in front of the reader.
 */
const day = useTemplateRef('day');
const changed = ref(true);
onMounted(() => {
  if (!day.value || day.value.getBoundingClientRect().top < innerHeight) return;
  changed.value = false;
  const { stop } = useIntersectionObserver(
    day,
    ([entry]) => {
      if (!entry?.isIntersecting) return;
      stop();
      changed.value = true;
    },
    { threshold: 0.9 },
  );
});
</script>

<template>
  <section class="overflow-x-clip pt-section">
    <div class="frame page">
      <h2 class="text-hero">
        <HomeFitTitle class="title" :text="t('home.sheet.title')" />
      </h2>
      <div class="stage">
        <img
          :src="`/images/timetable-${locale}.webp`"
          :srcset="`/images/timetable-${locale}-small.webp 1300w, /images/timetable-${locale}.webp 2200w`"
          sizes="(max-width: 59.99rem) 112vw, (max-width: 100rem) 68vw, 68rem"
          :alt="t('home.sheet.image')"
          width="2200"
          height="1672"
          loading="lazy"
          class="sheet"
        />
        <div class="side">
          <p class="text-lede text-on-ghost-muted">{{ t('home.sheet.description') }}</p>
          <div ref="day" class="day" :class="{ changed }">
            <h3 class="first-letter:uppercase">{{ weekday }}</h3>
            <ol>
              <li v-for="{ subject, time, room, ...lesson } in lessons" :key="subject">
                <span class="time tabular">{{ time }}</span>
                <span>{{ t(`home.sheet.subjects.${subject}`) }}</span>
                <span v-if="'newRoom' in lesson" class="rooms">
                  <s>{{ room }}</s>
                  <span class="new-room"
                    ><ins>{{ lesson.newRoom }}</ins></span
                  >
                </span>
                <span v-else class="rooms">{{ room }}</span>
              </li>
            </ol>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
/* Everything below scales with the content's width, which stops growing on very wide screens. */
.frame {
  container-type: inline-size;
}
.title {
  --fit-max-size: 13rem;
}
/* The picture is wider than the sheet, whose shadow fades out around it. */
.sheet {
  width: 112vw;
  max-width: none;
  margin: -1rem 0 0 calc(-6vw - var(--spacing-gutter));
}
.side {
  display: grid;
  gap: 2.5rem 3rem;
}
.day {
  font-size: clamp(1.25rem, 6.6vw, 1.625rem);
  font-weight: 500;
  line-height: 1.2;
  letter-spacing: -0.04em;
}
h3 {
  font-size: inherit;
  letter-spacing: inherit;
  color: var(--color-on-ghost-subtle);
}
ol {
  display: grid;
  gap: 0.42em;
  margin-top: 0.42em;
}
li {
  display: grid;
  grid-template-columns: 3.25rem 1fr auto;
  align-items: baseline;
}
.time {
  font-size: 0.9375rem;
  font-weight: 400;
  letter-spacing: -0.01em;
  color: var(--color-on-ghost-subtle);
}
.rooms {
  display: flex;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
s {
  position: relative;
  text-decoration: none;
  transition: color 0.4s 0.7s;
}
s::after {
  content: '';
  position: absolute;
  inset: 54% -0.06em auto;
  height: 0.075em;
  background: currentColor;
  transform: scaleX(0);
  transform-origin: left;
  transition: transform 0.5s 0.5s var(--ease-settle);
}
.new-room {
  display: grid;
  grid-template-columns: 0fr;
  opacity: 0;
  transition:
    grid-template-columns 0.8s 0.9s var(--ease-settle),
    opacity 0.4s 1.05s;
}
ins {
  overflow: hidden;
  text-decoration: none;
}
ins::before {
  content: '';
  display: inline-block;
  width: 0.4em;
}
.changed s {
  color: var(--color-on-ghost-subtle);
}
.changed s::after {
  transform: none;
}
.changed .new-room {
  grid-template-columns: 1fr;
  opacity: 1;
}
@media (max-width: 47.99rem) {
  .title :deep(.fit-text) {
    font-size: clamp(2.75rem, 13.2vw, 5rem);
  }
}
@media (min-width: 44rem) and (max-width: 59.99rem) {
  .side {
    grid-template-columns: 1fr 1fr;
  }
  .day {
    font-size: clamp(1.25rem, 3cqi, 1.625rem);
  }
}
@media (min-width: 48rem) {
  .title {
    --fit-white-space: pre-line;
  }
}
@media (min-width: 60rem) {
  .stage {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 33cqi;
    margin-top: -2.25cqi;
  }
  .sheet {
    justify-self: end;
    width: 76.5cqi;
    margin: 0 -1.8cqi 0 0;
  }
  /* The text runs from the sheet's upper edge down to its lower one. */
  .side {
    align-content: space-between;
    padding-block: 8.3cqi 7.4cqi;
  }
  .day {
    font-size: clamp(1.25rem, 2.9cqi - 0.3rem, 2.25rem);
  }
}
</style>
