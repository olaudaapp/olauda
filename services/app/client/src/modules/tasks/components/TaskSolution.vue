<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useTaskSolution } from '@/modules/tasks/composables/useTaskSolution';
import { parseSolutionMarkdown } from '@/modules/tasks/utils/solutionMarkdown';

const STAGGER_STEP_MS = 55;
const STAGGER_MAX_MS = 385;

const props = defineProps<{
  groupId: string;
  taskId: string;
  solution: string | null | undefined;
  canGenerate: boolean;
}>();

const { t } = useI18n();

const { phase, displayedText, staggerReveal, open } = useTaskSolution({
  groupId: () => props.groupId,
  taskId: () => props.taskId,
  solution: () => props.solution,
});

const blocks = computed(() =>
  displayedText.value ? parseSolutionMarkdown(displayedText.value) : [],
);

function blockDelay(index: number): string {
  if (!staggerReveal.value) return '0ms';
  return `${Math.min(index * STAGGER_STEP_MS, STAGGER_MAX_MS)}ms`;
}
</script>

<template>
  <div v-if="solution || canGenerate">
    <Transition name="solution-morph" mode="out-in">
      <div v-if="phase === 'idle'" key="idle">
        <BaseButton variant="ghost" surface form @click="open">
          {{ t('tasks.actions.generate_solution') }}
        </BaseButton>
      </div>

      <section
        v-else-if="phase === 'loading'"
        key="loading"
        class="flex flex-col gap-2.5 rounded-xl bg-surface px-4 py-3.5"
        aria-busy="true"
      >
        <span class="text-sm font-medium text-on-ghost-subtle">
          {{ t('tasks.solution.generating') }}
        </span>
        <div class="h-1.5 w-full overflow-hidden rounded-full bg-ghost-hover">
          <div
            class="solution-loader-bar h-full w-2/5 rounded-full bg-accent"
          />
        </div>
      </section>

      <section
        v-else
        key="solution"
        class="flex flex-col gap-3 rounded-xl bg-surface px-4 py-3.5"
        :aria-busy="phase === 'streaming'"
      >
        <div
          class="solution-block text-on-ghost text-base font-bold"
          :style="{ animationDelay: '0ms' }"
        >
          {{ t('tasks.solution.title') }}
        </div>

        <div class="flex flex-col gap-3 select-text text-on-ghost text-base">
          <template v-for="(block, index) in blocks" :key="index">
            <h3
              v-if="block.type === 'heading'"
              class="solution-block text-lg! font-bold text-on-ghost mt-1 first:mt-0"
              :style="{ animationDelay: blockDelay(index + 1) }"
            >
              {{ block.text }}
            </h3>

            <ul
              v-else-if="block.type === 'list' && !block.ordered"
              class="solution-block m-0 pl-5 list-disc flex flex-col gap-1"
              :style="{ animationDelay: blockDelay(index + 1) }"
            >
              <li
                v-for="(item, itemIndex) in block.items"
                :key="itemIndex"
                class="whitespace-pre-wrap break-words [overflow-wrap:anywhere]"
              >
                {{ item }}
              </li>
            </ul>

            <ol
              v-else-if="block.type === 'list' && block.ordered"
              class="solution-block m-0 pl-5 list-decimal flex flex-col gap-1"
              :style="{ animationDelay: blockDelay(index + 1) }"
            >
              <li
                v-for="(item, itemIndex) in block.items"
                :key="itemIndex"
                class="whitespace-pre-wrap break-words [overflow-wrap:anywhere]"
              >
                {{ item }}
              </li>
            </ol>

            <BaseTableWrapper
              v-else-if="block.type === 'table'"
              class="solution-block"
              :style="{ animationDelay: blockDelay(index + 1) }"
            >
              <table>
                <thead>
                  <tr>
                    <th
                      v-for="(header, headerIndex) in block.headers"
                      :key="headerIndex"
                    >
                      {{ header }}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="(row, rowIndex) in block.rows" :key="rowIndex">
                    <td v-for="(cell, cellIndex) in row" :key="cellIndex">
                      {{ cell }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </BaseTableWrapper>

            <div
              v-else-if="block.type === 'paragraph'"
              class="solution-block whitespace-pre-wrap break-words [overflow-wrap:anywhere]"
              :style="{ animationDelay: blockDelay(index + 1) }"
            >
              {{ block.text }}
            </div>
          </template>
        </div>

        <p
          v-if="phase === 'revealed'"
          class="solution-block m-0! text-xs text-on-ghost-subtle!"
          :style="{ animationDelay: blockDelay(blocks.length + 1) }"
        >
          {{ t('tasks.solution.notice') }}
        </p>
      </section>
    </Transition>
  </div>
</template>

<style scoped>
.solution-morph-enter-active {
  transition:
    opacity 280ms cubic-bezier(0.22, 1, 0.36, 1),
    transform 320ms cubic-bezier(0.22, 1, 0.36, 1);
}

.solution-morph-leave-active {
  transition:
    opacity 180ms ease-out,
    transform 180ms ease-out;
}

.solution-morph-enter-from {
  opacity: 0;
  transform: translateY(6px);
}

.solution-morph-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}

.solution-block {
  animation: solution-reveal 440ms cubic-bezier(0.22, 1, 0.36, 1) both;
}

@keyframes solution-reveal {
  from {
    opacity: 0;
    transform: translateY(6px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.solution-loader-bar {
  animation: solution-loader-slide 1.35s cubic-bezier(0.4, 0, 0.2, 1) infinite;
}

@keyframes solution-loader-slide {
  0% {
    transform: translateX(-110%);
  }
  100% {
    transform: translateX(280%);
  }
}

@media (prefers-reduced-motion: reduce) {
  .solution-morph-enter-active,
  .solution-morph-leave-active,
  .solution-block,
  .solution-loader-bar {
    animation: none;
    transition: none;
  }
}
</style>
