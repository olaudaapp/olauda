<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { X } from '@lucide/vue';
import { useImpliedCourse } from '@/modules/courses/composables/useImpliedCourse';
import { formatSubjectDisplay } from '@/modules/courses/utils/subjectLabels';
import { useHomeworkQuestion } from '@/modules/overview/composables/useHomeworkQuestion';

const i18n = useI18n();
const t = i18n.t.bind(i18n);
const te = i18n.te.bind(i18n);
const titleId = useId();

const { question, canAddHomework, answer, addHomework } = useHomeworkQuestion();

// Outlives the question once it is answered, which the leave animation needs.
const shownQuestion = ref(question.value);
watch(question, (asked) => {
  if (asked) shownQuestion.value = asked;
});

const courseIsImplied = useImpliedCourse(() => ({
  subjectId: shownQuestion.value?.subjectId,
  courseId: shownQuestion.value?.courseId,
}));

const subject = computed(() => {
  const asked = shownQuestion.value;
  if (!asked) return '';
  return formatSubjectDisplay(
    asked.subjectName,
    courseIsImplied.value ? null : asked.courseName,
    t,
    te,
  );
});
</script>

<template>
  <Transition name="banner-reveal">
    <div v-if="question" class="banner-reveal">
      <div class="min-h-0">
        <section
          class="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-2 rounded-3xl border border-ghost-border bg-surface p-2 md:grid-cols-[minmax(0,max-content)_minmax(auto,1fr)_auto] md:rounded-2xl"
          :aria-labelledby="titleId"
        >
          <div
            class="col-start-1 row-start-1 ml-4 mb-4 mt-2 flex min-w-0 flex-col md:my-1 md:ml-3 md:mr-4"
          >
            <h4 :id="titleId">
              {{ t('overview.suggestions.homework.title', { subject }) }}
            </h4>
            <span class="text-base">
              {{ t('overview.suggestions.homework.description') }}
            </span>
          </div>

          <div
            class="flex flex-col gap-2 max-md:col-span-2 max-md:mx-2 max-md:mb-2 max-md:mt-1 md:col-start-2 md:row-start-1 md:w-full md:min-w-48 md:max-w-sm md:justify-self-end"
          >
            <BaseButton
              v-if="canAddHomework"
              variant="action"
              full
              @click="addHomework"
            >
              {{ t('overview.suggestions.homework.actions.new_homework') }}
            </BaseButton>
            <BaseButton surface full @click="answer('yes')">
              {{ t('overview.suggestions.homework.actions.yes') }}
            </BaseButton>
            <BaseButton surface full @click="answer('no')">
              {{ t('overview.suggestions.homework.actions.no') }}
            </BaseButton>
          </div>

          <BaseButton
            size="sm"
            :icon="X"
            class="col-start-2 row-start-1 md:col-start-3"
            :aria-label="t('overview.suggestions.homework.actions.not_sure')"
            :title="t('overview.suggestions.homework.actions.not_sure')"
            @click="answer('dismissed')"
          />
        </section>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
/* Opens from zero like BaseNotice, so the page below eases down. */
.banner-reveal {
  display: grid;
  grid-template-rows: 1fr;
}

.banner-reveal-enter-active,
.banner-reveal-leave-active {
  transition:
    grid-template-rows 500ms var(--ease-settle),
    margin 500ms var(--ease-settle),
    opacity 150ms linear;
}

.banner-reveal-enter-active > div {
  overflow: hidden;
}

.banner-reveal-enter-from,
.banner-reveal-leave-to {
  grid-template-rows: 0fr;
  margin-block: 0;
  opacity: 0;
}
</style>
