<script setup lang="ts">
import { ref, computed } from 'vue';
import {
  useFieldDescription,
  useFieldInvalid,
} from '@/common/composables/useFormField';
import {
  BULLET_MARKER,
  bulletListEdit,
  type BulletListKey,
  type TextEdit,
} from '@/common/utils/bullets';

const props = withDefaults(
  defineProps<{
    id: string;
    rows?: string | number;
    maxRows?: string | number;
  }>(),
  {
    rows: '4',
  },
);

defineOptions({
  inheritAttrs: false,
});

const model = defineModel<string>();
const isInvalid = useFieldInvalid(() => props.id);
const describedBy = useFieldDescription(() => props.id);
const textareaRef = ref<HTMLTextAreaElement | null>(null);
const backdropRef = ref<HTMLDivElement | null>(null);

// Splitting on the captured marker puts the bullets at the odd indices.
const segments = computed(() => {
  const text = model.value || '';
  // A trailing newline collapses in the backdrop without a character after it
  return (text.endsWith('\n') ? `${text}\u200B` : text).split(BULLET_MARKER);
});

const handleScroll = (e: Event) => {
  const textarea = e.target as HTMLTextAreaElement;
  if (backdropRef.value) {
    backdropRef.value.scrollTop = textarea.scrollTop;
    backdropRef.value.scrollLeft = textarea.scrollLeft;
  }
};

function listKeyOf(event: KeyboardEvent): BulletListKey | null {
  if (event.isComposing || event.altKey || event.ctrlKey || event.metaKey) {
    return null;
  }
  if (event.key === 'Tab') return event.shiftKey ? 'ShiftTab' : 'Tab';
  if (event.shiftKey) return null;
  if (event.key === 'Enter' || event.key === 'Backspace') return event.key;
  return null;
}

// Inserting through the editing commands keeps the browser's undo history,
// which assigning the model would wipe.
function applyEdit(textarea: HTMLTextAreaElement, edit: TextEdit) {
  textarea.setSelectionRange(edit.start, edit.end);
  const applied = edit.text
    ? document.execCommand('insertText', false, edit.text)
    : edit.start === edit.end || document.execCommand('delete');
  if (!applied) {
    textarea.setRangeText(edit.text, edit.start, edit.end);
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
  }
  textarea.setSelectionRange(edit.caret, edit.caret);
}

const handleListKeys = (event: KeyboardEvent) => {
  const key = listKeyOf(event);
  const textarea = textareaRef.value;
  if (!key || !textarea) return;
  const edit = bulletListEdit(
    textarea.value,
    textarea.selectionStart,
    textarea.selectionEnd,
    key,
  );
  if (!edit) return;
  event.preventDefault();
  applyEdit(textarea, edit);
};

defineExpose({
  focus: () => textareaRef.value?.focus(),
  blur: () => textareaRef.value?.blur(),
  select: () => textareaRef.value?.select(),
});
</script>

<template>
  <div class="relative w-full field-surface focus-within:field-focused">
    <!-- Backdrop rendering the text with bullets (placed behind the transparent
         textarea), which a screen reader already reads from the field -->
    <div
      ref="backdropRef"
      aria-hidden="true"
      class="backdrop-div absolute inset-0 text-on-ghost pointer-events-none overflow-y-auto whitespace-pre-wrap break-words select-none scrollbar-hide"
    >
      <template v-for="(segment, index) in segments" :key="index">
        <span v-if="index % 2" class="bullet-marker">{{ segment }}</span>
        <template v-else>{{ segment }}</template>
      </template>
    </div>

    <!-- Textarea input overlay (placed in front of the backdrop) -->
    <textarea
      :id="props.id"
      ref="textareaRef"
      v-model="model"
      class="custom-textarea resize-y block! w-full bg-transparent outline-none shadow-none"
      :class="{ 'auto-grow': props.maxRows }"
      :style="props.maxRows ? { '--max-rows': props.maxRows } : undefined"
      :rows="props.rows"
      :aria-invalid="isInvalid"
      :aria-describedby="describedBy"
      v-bind="$attrs"
      @scroll="handleScroll"
      @keydown="handleListKeys"
    ></textarea>
  </div>
</template>

<style scoped>
/* Strict structural resets to guarantee 100% identical dimensions, spacing and text rendering */
.custom-textarea,
.backdrop-div {
  margin: 0 !important;
  border: 0 !important;
  /* BaseInput's py-2 plus the pixel its min-h-10 centers the line in, so one
     line is as tall as an input and the text sits at the same height */
  padding: 9px 12px !important;
  font-family: var(--font-sans), sans-serif !important;
  font-size: 1rem !important;
  line-height: 1.25rem !important;
  letter-spacing: normal !important;
  word-spacing: normal !important;
  text-transform: none !important;
  text-indent: 0px !important;
  box-sizing: border-box !important;
  white-space: pre-wrap !important;
  overflow-wrap: break-word !important;
  word-break: break-word !important;
  font-variant-ligatures: none !important;
  font-feature-settings:
    'liga' 0,
    'clig' 0,
    'dlig' 0,
    'hlig' 0,
    'calt' 0 !important;
  font-kerning: none !important;
}

.backdrop-div {
  position: absolute !important;
  z-index: 1 !important;
  top: 0 !important;
  left: 0 !important;
  right: 0 !important;
  bottom: 0 !important;
}

.custom-textarea {
  position: relative !important;
  z-index: 2 !important;
  color: transparent;
  caret-color: var(--color-on-ghost) !important;
}

/* Browsers without field-sizing keep the fixed `rows` height */
@supports (field-sizing: content) {
  .custom-textarea.auto-grow {
    field-sizing: content;
    min-height: calc(1lh + 18px);
    max-height: calc(var(--max-rows) * 1lh + 18px);
    resize: none;
  }
}

.custom-textarea::placeholder {
  color: var(--color-on-ghost-subtle) !important;
  opacity: 1 !important;
}

/* Selected text in the textarea becomes visible with standard theme selection colors, overlaying the backdrop */
.custom-textarea::selection {
  background-color: var(--color-action) !important;
  color: var(--color-on-action) !important;
}

.custom-textarea::-moz-selection {
  background-color: var(--color-action) !important;
  color: var(--color-on-action) !important;
}

/* The marker keeps its own width, so the caret stays aligned with the textarea */
.bullet-marker {
  color: transparent;
  position: relative;
}

.bullet-marker::before {
  content: '•';
  position: absolute;
  inset-inline: 0;
  text-align: center;
  color: var(--color-on-ghost);
  font-weight: bold;
}
</style>
