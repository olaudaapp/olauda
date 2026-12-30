<script setup lang="ts">
import {
  computed,
  onMounted,
  reactive,
  useTemplateRef,
  watchPostEffect,
} from 'vue';
import { useI18n } from 'vue-i18n';
import type { AccountActionStateDto } from '@/api/schema';
import { useChangePassword } from '@/modules/account/composables/useChangePassword';
import { useSetPassword } from '@/modules/account/composables/useSetPassword';
import AuthUsernameField from '@/modules/auth/components/AuthUsernameField.vue';

const props = defineProps<{
  state: AccountActionStateDto;
  handleFailure: (err: unknown) => Promise<boolean>;
}>();

const emit = defineEmits<{
  done: [];
  cancel: [];
}>();

const { t } = useI18n();

// Read once: setting the first password flips it, and the form must not
// swap to the change form while it is leaving.
const isChange = props.state.methods.password;

const changeForm = reactive(
  useChangePassword(() => emit('done'), props.handleFailure),
);
const setForm = reactive(
  useSetPassword(() => emit('done'), props.handleFailure),
);
const form = isChange ? changeForm : setForm;

const waitingForCode = computed(() => !isChange && !setForm.codeSent);

onMounted(() => {
  if (!isChange) {
    void setForm.sendCode(false);
  }
});

const description = computed(() => {
  if (isChange) return t('account.password.change.description');
  return t('account.password.set_up.code_sent', { email: props.state.email });
});

const submitLabel = computed(() =>
  isChange
    ? t('account.password.change.title')
    : t('account.password.set_up.title'),
);

const firstInput = useTemplateRef<{ focus: () => void }>('firstInput');
watchPostEffect(() => firstInput.value?.focus());
</script>

<template>
  <div v-if="waitingForCode" class="flex flex-col gap-4">
    <div v-if="setForm.sendingCode" class="flex justify-center py-6">
      <BaseSpinner />
    </div>
    <template v-else>
      <BaseFormContent :error="setForm.error" />
      <BaseRow justify="end">
        <BaseButton surface variant="ghost" @click="emit('cancel')">
          {{ t('common.actions.cancel') }}
        </BaseButton>
        <BaseButton variant="action" @click="setForm.sendCode(false)">
          {{ t('auth.actions.send_code') }}
        </BaseButton>
      </BaseRow>
    </template>
  </div>

  <div v-else class="flex flex-col gap-4">
    <!-- Keyed, so the next step's description enters like the page did. -->
    <p :key="description" class="m-0! text-sm/relaxed text-on-ghost-muted">
      {{ description }}
    </p>

    <BaseForm
      :submit="form.submit"
      :cancel="() => emit('cancel')"
      :loading="form.submitting"
      :error="form.error"
    >
      <template #content>
        <AuthUsernameField :email="state.email" />
        <BaseFormGroup
          v-if="isChange"
          id="current-password"
          :error="changeForm.errors.current"
        >
          <BaseLabel for="current-password">
            {{ t('account.fields.current_password') }}
          </BaseLabel>
          <BaseInput
            id="current-password"
            ref="firstInput"
            v-model="changeForm.currentPassword"
            type="password"
            autocomplete="current-password"
            :aria-describedby="
              changeForm.errors.current ? 'current-password-error' : undefined
            "
            @input="changeForm.clearFieldError('current')"
          />
        </BaseFormGroup>

        <template v-else>
          <BaseFormGroup id="set-password-code" :error="setForm.errors.code">
            <BaseCodeInput
              id="set-password-code"
              ref="firstInput"
              v-model="setForm.code"
              :aria-label="t('auth.fields.code')"
              :invalid="!!setForm.errors.code"
              :aria-describedby="
                setForm.errors.code ? 'set-password-code-error' : undefined
              "
              @input="setForm.clearFieldError('code')"
            />
          </BaseFormGroup>

          <div class="flex justify-center">
            <BaseButton
              type="button"
              variant="ghost"
              size="sm"
              :loading="setForm.sendingCode"
              :disabled="setForm.sendingCode || setForm.resendCooldown > 0"
              @click="setForm.sendCode(true)"
            >
              {{
                setForm.resendCooldown > 0
                  ? t('auth.actions.resend_code_in', {
                      seconds: setForm.resendCooldown,
                    })
                  : t('auth.actions.resend_code')
              }}
            </BaseButton>
          </div>
        </template>

        <BaseFormGroup id="new-password" :error="form.errors.new">
          <BaseLabel for="new-password">
            {{ t('auth.fields.new_password.label') }}
          </BaseLabel>
          <BaseInput
            id="new-password"
            v-model="form.newPassword"
            type="password"
            autocomplete="new-password"
            :placeholder="t('auth.fields.new_password.placeholder')"
            :aria-describedby="
              form.errors.new ? 'new-password-error' : undefined
            "
            @input="form.clearFieldError('new')"
          />
        </BaseFormGroup>
      </template>

      <template #action-text>{{ submitLabel }}</template>
    </BaseForm>
  </div>
</template>
