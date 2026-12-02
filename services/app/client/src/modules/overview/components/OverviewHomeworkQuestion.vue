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
          class="rounded-2xl bg-surface border border-ghost-border p-2"
          :aria-labelledby="titleId"
        >
          <div class="flex justify-between items-start">
            <div class="flex flex-col min-w-0 grow m-2 mt-1">
              <h4 :id="titleId">
                {{ t('overview.suggestions.homework.title', { subject }) }}
              </h4>
              <span class="text-base">
                {{ t('overview.suggestions.homework.description') }}
              </span>
            </div>

            <BaseButton
              size="sm"
              :icon="X"
              :aria-label="t('overview.suggestions.homework.actions.not_sure')"
              :title="t('overview.suggestions.homework.actions.not_sure')"
              @click="answer('dismissed')"
            />
          </div>

          <BaseRow class="m-2 mt-1">
            <BaseButton surface @click="answer('no')">
              {{ t('overview.suggestions.homework.actions.no') }}
            </BaseButton>
            <BaseButton surface @click="answer('yes')">
              {{ t('overview.suggestions.homework.actions.yes') }}
            </BaseButton>
            <BaseButton
              v-if="canAddHomework"
              variant="action"
              @click="addHomework"
            >
              {{ t('overview.suggestions.homework.actions.new_homework') }}
            </BaseButton>
          </BaseRow>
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
