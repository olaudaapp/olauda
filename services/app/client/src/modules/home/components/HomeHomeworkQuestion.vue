<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useSubjectStore } from '@/modules/courses/stores/useSubjectStore';
import { courseSelectionFor } from '@/modules/courses/types';
import { subjectLabel } from '@/modules/courses/utils/subjectLabels';
import { useHomeworkQuestion } from '@/modules/home/composables/useHomeworkQuestion';

const i18n = useI18n();
const t = i18n.t.bind(i18n);
const te = i18n.te.bind(i18n);
const titleId = useId();
const subjectStore = useSubjectStore();

const { question, pendingAdd, answer, addHomework, dismissAddPrompt } =
  useHomeworkQuestion();

const visible = computed(() => !!pendingAdd.value || !!question.value);

// Outlives the prompt once it is answered or dismissed, which the leave animation needs.
const activePrompt = computed(() => pendingAdd.value ?? question.value);
const shownPrompt = ref(activePrompt.value);
const shownStep = ref<'ask' | 'add'>(pendingAdd.value ? 'add' : 'ask');

watch(
  [activePrompt, pendingAdd],
  ([prompt, adding]) => {
    if (prompt) {
      shownPrompt.value = prompt;
      shownStep.value = adding ? 'add' : 'ask';
    }
  },
  { immediate: true },
);

const subject = computed(() => {
  const asked = shownPrompt.value;
  if (!asked) return '';
  return subjectLabel(asked.subjectName, t, te);
});

const isCourseScoped = computed(() => {
  const asked = shownPrompt.value;
  if (!asked) return false;
  const matched = subjectStore.subjects.find((s) => s.id === asked.subjectId);
  if (!matched) return Boolean(asked.courseId);
  if (matched.courses.length === 0) return false;
  const selection = courseSelectionFor(matched.category);
  if (selection === 'optional') return true;
  if (selection === 'required') {
    return Boolean(asked.courseId) && matched.courses.length >= 2;
  }
  return false;
});
</script>

<template>
  <Transition name="banner-reveal">
    <div v-if="visible" class="banner-reveal">
      <div class="min-h-0">
        <section
          class="flex flex-col gap-3 rounded-3xl border border-ghost-border bg-surface p-4 md:flex-row md:items-center md:justify-between md:gap-4 md:rounded-2xl md:px-5 md:py-3.5"
          :aria-labelledby="titleId"
        >
          <div class="flex min-w-0 flex-col">
            <h4 :id="titleId">
              {{
                shownStep === 'add'
                  ? t('home.suggestions.homework.add_prompt.title')
                  : t('home.suggestions.homework.title', { subject })
              }}
            </h4>
            <span class="text-sm text-on-ghost-muted">
              {{
                shownStep === 'add'
                  ? t('home.suggestions.homework.add_prompt.description')
                  : t(
                      isCourseScoped
                        ? 'home.suggestions.homework.description_course'
                        : 'home.suggestions.homework.description',
                    )
              }}
            </span>
          </div>

          <div
            v-if="shownStep === 'add'"
            class="flex flex-wrap items-center gap-2 shrink-0"
          >
            <BaseButton variant="action" @click="addHomework">
              {{ t('home.suggestions.homework.actions.new_homework') }}
            </BaseButton>
            <BaseButton variant="ghost" @click="dismissAddPrompt">
              {{ t('home.suggestions.homework.actions.not_now') }}
            </BaseButton>
          </div>

          <div v-else class="flex flex-wrap items-center gap-2 shrink-0">
            <BaseButton surface @click="answer('yes')">
              {{ t('home.suggestions.homework.actions.yes') }}
            </BaseButton>
            <BaseButton surface @click="answer('no')">
              {{ t('home.suggestions.homework.actions.no') }}
            </BaseButton>
            <BaseButton variant="ghost" @click="answer('dismissed')">
              {{ t('home.suggestions.homework.actions.not_sure') }}
            </BaseButton>
          </div>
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

.banner-reveal-enter-active > div,
.banner-reveal-leave-active > div {
  overflow: hidden;
}

.banner-reveal-enter-from,
.banner-reveal-leave-to {
  grid-template-rows: 0fr;
  margin-block: 0;
  opacity: 0;
}
</style>
