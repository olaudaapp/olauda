<script setup lang="ts">
defineProps<{
  error?: string;
  /** What the control's `aria-describedby` names. */
  id?: string;
  /** The room above the text. It opens and closes with it, unlike a margin. */
  spacing: 'field' | 'form';
}>();
</script>

<!-- What is wrong with a field or a form. The styles are in style.css. -->
<template>
  <Transition name="form-error" appear>
    <div v-if="error" class="form-error">
      <div>
        <div
          :id="id"
          class="form-error-message font-sans text-sm text-danger"
          :class="spacing === 'field' ? 'pt-1.5' : 'pt-4'"
          role="alert"
          aria-live="polite"
        >
          <Transition name="form-error-swap">
            <span :key="error">{{ error }}</span>
          </Transition>
        </div>
      </div>
    </div>
  </Transition>
</template>
