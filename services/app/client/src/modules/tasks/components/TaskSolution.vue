<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useSolutionMorph } from '@/modules/tasks/composables/useSolutionMorph';
import { useTaskSolution } from '@/modules/tasks/composables/useTaskSolution';
import {
  parseSolutionMarkdown,
  tokenizeRevealText,
  trimIncompleteMarkdownTail,
  type SolutionBlock,
} from '@/modules/tasks/utils/solutionMarkdown';

/*
 * Cached solutions cascade with exponential deceleration so the first blocks
 * your eye scans arrive briskly (~45 ms apart) while longer solutions still
 * settle within a beat instead of dragging on linearly.
 */
const BASE_REVEAL_DELAY_MS = 35;
const MAX_STAGGER_SPREAD_MS = 380;
const STAGGER_DECAY = 7;

/** Outlives the 360 ms token reveal so the last streamed words finish smoothly. */
const STREAM_TOKEN_SETTLE_MS = 420;

const props = defineProps<{
  groupId: string;
  taskId: string;
  solution: string | null | undefined;
  canGenerate: boolean;
}>();

const { t } = useI18n();

const hostRef = useTemplateRef<HTMLElement>('host');
const shellRef = useTemplateRef<HTMLElement>('shell');
const stageRef = useTemplateRef<HTMLElement>('stage');

const { phase, displayedText, staggerReveal, open } = useTaskSolution({
  groupId: () => props.groupId,
  taskId: () => props.taskId,
  solution: () => props.solution,
});

useSolutionMorph({
  host: hostRef,
  shell: shellRef,
  stage: stageRef,
  phase,
  taskId: () => props.taskId,
});

const isIdle = computed(() => phase.value === 'idle');

// Keeps word spans mounted briefly after streaming finishes so the trailing
// words complete their optical focus-clear before collapsing to plain text.
const streamingTokensActive = ref(false);
const curtainActive = ref(false);
let tokenSettleTimer: ReturnType<typeof setTimeout> | null = null;

function clearTokenSettleTimer() {
  if (tokenSettleTimer !== null) {
    clearTimeout(tokenSettleTimer);
    tokenSettleTimer = null;
  }
}

watch(phase, (next, prev) => {
  clearTokenSettleTimer();

  if (next === 'streaming') {
    streamingTokensActive.value = true;
    curtainActive.value = false;
    return;
  }

  if (next === 'revealed') {
    if (staggerReveal.value) {
      streamingTokensActive.value = false;
      curtainActive.value = true;
    } else if (prev === 'streaming') {
      tokenSettleTimer = setTimeout(() => {
        tokenSettleTimer = null;
        streamingTokensActive.value = false;
      }, STREAM_TOKEN_SETTLE_MS);
    }
    return;
  }

  streamingTokensActive.value = false;
  curtainActive.value = false;
});

onBeforeUnmount(clearTokenSettleTimer);

const parsedBlocks = computed(() => {
  if (!displayedText.value) return [];
  const source =
    phase.value === 'streaming'
      ? trimIncompleteMarkdownTail(displayedText.value)
      : displayedText.value;
  return source ? parseSolutionMarkdown(source) : [];
});

interface RenderedBlock {
  block: SolutionBlock;
  order: number;
}

const renderedLayout = computed(() => {
  let cursor = 1;
  const items: RenderedBlock[] = [];
  for (const block of parsedBlocks.value) {
    items.push({ block, order: cursor });
    cursor += block.type === 'list' ? Math.max(1, block.items.length) : 1;
  }
  return { items, noticeOrder: cursor };
});

function revealDelay(order: number): string {
  if (!staggerReveal.value) return '0ms';
  const offset = Math.round(
    MAX_STAGGER_SPREAD_MS * (1 - Math.exp(-order / STAGGER_DECAY)),
  );
  return `${BASE_REVEAL_DELAY_MS + offset}ms`;
}

function revealClass() {
  return staggerReveal.value ? 'solution-reveal-item' : 'solution-stream-block';
}

function onCurtainEnd(event: AnimationEvent) {
  if (event.target === event.currentTarget) {
    curtainActive.value = false;
  }
}

// Pin leaving layers to their pre-transition box and pull them out of flow so
// the incoming layer establishes the target height immediately without shifting
// the dissolving button label sideways as the shell widens.
function onTriggerBeforeLeave(el: Element) {
  const target = el as HTMLElement;
  target.style.width = `${target.offsetWidth}px`;
  target.style.height = `${target.offsetHeight}px`;
}

function onTriggerResetBox(el: Element) {
  const target = el as HTMLElement;
  target.style.width = '';
  target.style.height = '';
}

function onStageBeforeLeave(el: Element) {
  const target = el as HTMLElement;
  target.style.width = `${target.offsetWidth}px`;
}

function onStageResetBox(el: Element) {
  const target = el as HTMLElement;
  target.style.width = '';
}

function onLayerBeforeLeave(el: Element) {
  const target = el as HTMLElement;
  target.style.position = 'absolute';
  target.style.top = '0';
  target.style.left = '0';
  target.style.right = '0';
  target.style.pointerEvents = 'none';
}

function onLayerReset(el: Element) {
  const target = el as HTMLElement;
  target.style.position = '';
  target.style.top = '';
  target.style.left = '';
  target.style.right = '';
  target.style.pointerEvents = '';
}
</script>

<template>
  <div v-if="solution || canGenerate" ref="host" class="w-full">
    <div
      ref="shell"
      class="solution-shell relative bg-ghost-hover"
      :class="
        isIdle
          ? 'solution-shell--idle max-md:w-full md:w-fit min-h-10 rounded-full hover-overlay'
          : 'solution-shell--card w-full rounded-xl'
      "
    >
      <Transition
        name="solution-trigger"
        @before-enter="onTriggerResetBox"
        @before-leave="onTriggerBeforeLeave"
        @after-leave="onTriggerResetBox"
      >
        <button
          v-if="isIdle"
          type="button"
          class="relative flex min-h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-[inherit] px-5 py-2 text-sm/4 font-medium text-on-ghost whitespace-nowrap select-none outline-none focus-visible:shadow-focus-ring touch-target after:min-w-12 after:min-h-12 transition-hover press:scale-99"
          @click="open"
        >
          {{ t('tasks.actions.show_solution') }}
        </button>
      </Transition>

      <Transition
        name="solution-stage"
        @before-enter="onStageResetBox"
        @before-leave="onStageBeforeLeave"
        @after-leave="onStageResetBox"
      >
        <div v-if="!isIdle" ref="stage" class="relative w-full">
          <Transition
            name="solution-layer"
            @before-enter="onLayerReset"
            @before-leave="onLayerBeforeLeave"
            @after-leave="onLayerReset"
          >
            <section
              v-if="phase === 'loading'"
              key="loading"
              class="solution-stage-enter flex items-center px-4 py-3.5"
              aria-busy="true"
            >
              <span class="solution-shimmer-text w-fit text-sm/5 font-medium">
                {{ t('tasks.solution.generating') }}
              </span>
            </section>

            <section
              v-else
              key="solution"
              class="flex flex-col gap-3 px-4 py-3.5"
              :aria-busy="phase === 'streaming'"
            >
              <div
                class="w-fit text-base font-bold"
                :class="revealClass()"
                :style="{ animationDelay: revealDelay(0) }"
              >
                <span class="relative inline-block">
                  <span
                    class="solution-title-base text-on-ghost"
                    :class="{ 'opacity-45': phase === 'streaming' }"
                  >
                    {{ t('tasks.solution.title') }}
                  </span>
                  <Transition name="solution-gleam">
                    <span
                      v-if="phase === 'streaming'"
                      class="solution-title-gleam pointer-events-none absolute inset-0 select-none"
                      aria-hidden="true"
                    >
                      {{ t('tasks.solution.title') }}
                    </span>
                  </Transition>
                </span>
              </div>

              <div
                class="flex flex-col gap-3 select-text text-base text-on-ghost"
                :class="{ 'solution-curtain': curtainActive }"
                @animationend="onCurtainEnd"
              >
                <template
                  v-for="({ block, order }, index) in renderedLayout.items"
                  :key="index"
                >
                  <h3
                    v-if="block.type === 'heading'"
                    class="mt-1 text-lg! font-bold text-on-ghost first:mt-0"
                    :class="revealClass()"
                    :style="{ animationDelay: revealDelay(order) }"
                  >
                    <template v-if="streamingTokensActive">
                      <template
                        v-for="(token, tokenIndex) in tokenizeRevealText(
                          block.text,
                        )"
                        :key="tokenIndex"
                      >
                        <template v-if="token.whitespace">{{
                          token.text
                        }}</template>
                        <span
                          v-else
                          :class="
                            token.inline
                              ? 'solution-token-inline'
                              : 'solution-token'
                          "
                          >{{ token.text }}</span
                        >
                      </template>
                    </template>
                    <template v-else>{{ block.text }}</template>
                  </h3>

                  <ul
                    v-else-if="block.type === 'list' && !block.ordered"
                    class="m-0 flex list-disc flex-col gap-1 pl-5"
                  >
                    <li
                      v-for="(item, itemIndex) in block.items"
                      :key="itemIndex"
                      class="whitespace-pre-wrap break-words [overflow-wrap:anywhere]"
                      :class="revealClass()"
                      :style="{
                        animationDelay: revealDelay(order + itemIndex),
                      }"
                    >
                      <template v-if="streamingTokensActive">
                        <template
                          v-for="(token, tokenIndex) in tokenizeRevealText(
                            item,
                          )"
                          :key="tokenIndex"
                        >
                          <template v-if="token.whitespace">{{
                            token.text
                          }}</template>
                          <span
                            v-else
                            :class="
                              token.inline
                                ? 'solution-token-inline'
                                : 'solution-token'
                            "
                            >{{ token.text }}</span
                          >
                        </template>
                      </template>
                      <template v-else>{{ item }}</template>
                    </li>
                  </ul>

                  <ol
                    v-else-if="block.type === 'list' && block.ordered"
                    class="m-0 flex list-decimal flex-col gap-1 pl-5"
                  >
                    <li
                      v-for="(item, itemIndex) in block.items"
                      :key="itemIndex"
                      class="whitespace-pre-wrap break-words [overflow-wrap:anywhere]"
                      :class="revealClass()"
                      :style="{
                        animationDelay: revealDelay(order + itemIndex),
                      }"
                    >
                      <template v-if="streamingTokensActive">
                        <template
                          v-for="(token, tokenIndex) in tokenizeRevealText(
                            item,
                          )"
                          :key="tokenIndex"
                        >
                          <template v-if="token.whitespace">{{
                            token.text
                          }}</template>
                          <span
                            v-else
                            :class="
                              token.inline
                                ? 'solution-token-inline'
                                : 'solution-token'
                            "
                            >{{ token.text }}</span
                          >
                        </template>
                      </template>
                      <template v-else>{{ item }}</template>
                    </li>
                  </ol>

                  <BaseTableWrapper
                    v-else-if="block.type === 'table'"
                    :class="revealClass()"
                    :style="{ animationDelay: revealDelay(order) }"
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
                        <tr
                          v-for="(row, rowIndex) in block.rows"
                          :key="rowIndex"
                          :class="{
                            'solution-stream-block': streamingTokensActive,
                          }"
                        >
                          <td v-for="(cell, cellIndex) in row" :key="cellIndex">
                            {{ cell }}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </BaseTableWrapper>

                  <div
                    v-else-if="block.type === 'paragraph'"
                    class="whitespace-pre-wrap break-words [overflow-wrap:anywhere]"
                    :class="revealClass()"
                    :style="{ animationDelay: revealDelay(order) }"
                  >
                    <template v-if="streamingTokensActive">
                      <template
                        v-for="(token, tokenIndex) in tokenizeRevealText(
                          block.text,
                        )"
                        :key="tokenIndex"
                      >
                        <template v-if="token.whitespace">{{
                          token.text
                        }}</template>
                        <span
                          v-else
                          :class="
                            token.inline
                              ? 'solution-token-inline'
                              : 'solution-token'
                          "
                          >{{ token.text }}</span
                        >
                      </template>
                    </template>
                    <template v-else>{{ block.text }}</template>
                  </div>
                </template>
              </div>

              <p
                v-if="phase === 'revealed'"
                class="solution-reveal-item m-0! text-xs text-on-ghost-subtle!"
                :style="{
                  animationDelay: revealDelay(renderedLayout.noticeOrder),
                }"
              >
                {{ t('tasks.solution.notice') }}
              </p>
            </section>
          </Transition>
        </div>
      </Transition>
    </div>
  </div>
</template>

<style scoped>
.solution-shell--idle {
  transition: scale 140ms cubic-bezier(0.2, 0, 0, 1);

  &:active {
    scale: 0.97;
  }
}

/* Trigger label dissolves in place while the shell expands past it. */
.solution-trigger-leave-active {
  position: absolute;
  top: 0;
  left: 0;
  pointer-events: none;
  transition:
    opacity 150ms ease-out,
    transform 180ms var(--ease-settle),
    filter 160ms ease-out;
}

.solution-trigger-leave-to {
  opacity: 0;
  transform: translateY(-3px) scale(0.96);
  filter: blur(4px);
}

.solution-trigger-enter-active {
  transition:
    opacity 220ms ease-out 70ms,
    transform 260ms var(--ease-settle) 70ms,
    filter 220ms ease-out 70ms;
}

.solution-trigger-enter-from {
  opacity: 0;
  transform: translateY(3px) scale(0.96);
  filter: blur(4px);
}

/* Active stage dissolves softly if an error rolls back to the idle button. */
.solution-stage-leave-active {
  position: absolute;
  top: 0;
  left: 0;
  pointer-events: none;
  transition:
    opacity 160ms ease-out,
    filter 160ms ease-out;
}

.solution-stage-leave-to {
  opacity: 0;
  filter: blur(4px);
}

/* Initial entrance when morphing straight out of the pill into loading. */
.solution-stage-enter {
  animation:
    solution-focus-in 300ms var(--ease-settle) 65ms backwards,
    solution-rise-in 380ms var(--ease-settle) 65ms backwards;
}

/* Simultaneous crossfade between the loading block and the solution block. */
.solution-layer-enter-active {
  transition:
    opacity 280ms ease-out 45ms,
    transform 340ms var(--ease-settle) 45ms,
    filter 280ms ease-out 45ms;
}

.solution-layer-leave-active {
  transition:
    opacity 170ms ease-out,
    transform 180ms ease-out,
    filter 170ms ease-out;
}

.solution-layer-enter-from {
  opacity: 0;
  transform: translateY(6px);
  filter: blur(5px);
}

.solution-layer-leave-to {
  opacity: 0;
  transform: translateY(-4px);
  filter: blur(4px);
}

/* Cached reveal: feathered top-to-bottom curtain + staggered optical focus-clear. */
.solution-curtain {
  -webkit-mask-image: linear-gradient(
    180deg,
    #000 0%,
    #000 34%,
    transparent 66%,
    transparent 100%
  );
  mask-image: linear-gradient(
    180deg,
    #000 0%,
    #000 34%,
    transparent 66%,
    transparent 100%
  );
  -webkit-mask-size: 100% 300%;
  mask-size: 100% 300%;
  -webkit-mask-repeat: no-repeat;
  mask-repeat: no-repeat;
  animation: solution-curtain-unveil 680ms cubic-bezier(0.22, 1, 0.36, 1) 40ms
    backwards;
}

@keyframes solution-curtain-unveil {
  from {
    -webkit-mask-position: 0% 100%;
    mask-position: 0% 100%;
  }
  to {
    -webkit-mask-position: 0% 0%;
    mask-position: 0% 0%;
  }
}

.solution-reveal-item {
  animation:
    solution-focus-in 520ms var(--ease-settle) backwards,
    solution-rise-in 600ms var(--ease-settle) backwards;
}

.solution-stream-block {
  animation:
    solution-stream-focus 300ms var(--ease-settle) backwards,
    solution-stream-rise 340ms var(--ease-settle) backwards;
}

/* Word-by-word optical crystallization while tokens stream in. */
.solution-token {
  display: inline-block;
  animation:
    solution-token-focus 340ms var(--ease-settle) backwards,
    solution-token-rise 360ms var(--ease-settle) backwards;
}

.solution-token-inline {
  animation: solution-token-focus 340ms var(--ease-settle) backwards;
}

@keyframes solution-focus-in {
  from {
    opacity: 0;
    filter: blur(6px);
  }
  to {
    opacity: 1;
    filter: blur(0);
  }
}

@keyframes solution-rise-in {
  from {
    transform: translateY(10px);
  }
  to {
    transform: translateY(0);
  }
}

@keyframes solution-stream-focus {
  from {
    opacity: 0;
    filter: blur(3px);
  }
  to {
    opacity: 1;
    filter: blur(0);
  }
}

@keyframes solution-stream-rise {
  from {
    transform: translateY(4px);
  }
  to {
    transform: translateY(0);
  }
}

@keyframes solution-token-focus {
  from {
    opacity: 0;
    filter: blur(4px);
  }
  to {
    opacity: 1;
    filter: blur(0);
  }
}

@keyframes solution-token-rise {
  from {
    transform: translateY(3px);
  }
  to {
    transform: translateY(0);
  }
}

/* Subtle metallic gleam across status and streaming heading text. */
.solution-shimmer-text {
  background-image: linear-gradient(
    105deg,
    var(--color-on-ghost-subtle) 35%,
    var(--color-on-ghost) 50%,
    var(--color-on-ghost-subtle) 65%
  );
  background-size: 240% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  animation: solution-shimmer 2.1s ease-in-out infinite;
}

.solution-title-base {
  transition: opacity 350ms ease-out;
}

/* Layered over the dimmed title so streaming finishes with a smooth fade
   rather than snapping mid-sweep. */
.solution-title-gleam {
  background-image: linear-gradient(
    105deg,
    transparent 28%,
    var(--color-on-ghost) 50%,
    transparent 72%
  );
  background-size: 240% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  animation: solution-shimmer 2.1s ease-in-out infinite;
}

.solution-gleam-enter-active,
.solution-gleam-leave-active {
  transition: opacity 350ms ease-out;
}

.solution-gleam-enter-from,
.solution-gleam-leave-to {
  opacity: 0;
}

@keyframes solution-shimmer {
  0% {
    background-position: 115% 0;
  }
  100% {
    background-position: -15% 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .solution-shell--idle,
  .solution-trigger-leave-active,
  .solution-trigger-enter-active,
  .solution-stage-leave-active,
  .solution-layer-enter-active,
  .solution-layer-leave-active,
  .solution-title-base,
  .solution-gleam-enter-active,
  .solution-gleam-leave-active {
    transition: none;
  }

  .solution-stage-enter,
  .solution-curtain,
  .solution-reveal-item,
  .solution-stream-block,
  .solution-token,
  .solution-token-inline {
    animation: none;
    -webkit-mask-image: none;
    mask-image: none;
  }

  .solution-shimmer-text {
    animation: none;
    background-image: none;
    color: var(--color-on-ghost-subtle);
  }

  .solution-title-base {
    opacity: 1 !important;
  }

  .solution-title-gleam {
    display: none;
  }
}
</style>
