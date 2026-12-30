<script setup lang="ts">
import { useRouter } from 'vue-router';
import { Construction } from '@lucide/vue';
import AuthAppleIcon from '@/modules/auth/components/AuthAppleIcon.vue';
import AuthGoogleIcon from '@/modules/auth/components/AuthGoogleIcon.vue';
import AuthConfirmSignUpForm from '@/modules/auth/components/AuthConfirmSignUpForm.vue';
import AuthTermsCheckbox from '@/modules/auth/components/AuthTermsCheckbox.vue';
import { useRegister } from '@/modules/auth/composables/useRegister';
import { useProviderSignIn } from '@/modules/auth/composables/useProviderSignIn';
import { useSignInAccess } from '@/modules/auth/composables/useSignInAccess';
import { continueAuthorization } from '@/modules/auth/utils/authorization';
import { useI18n } from 'vue-i18n';

const router = useRouter();
const { t } = useI18n();
const { initiateSignIn } = useProviderSignIn();
const { registrationOpen } = useSignInAccess();

const {
  email,
  password,
  acceptedTerms,
  submitting,
  formError,
  signUp,
  emailInputRef,
  errors,
  clearFieldError,
  restartRegistration,
  submit: submitRegister,
} = useRegister();

async function handleSubmit() {
  await submitRegister();
}

function navigateToLogin() {
  void router.push({ name: 'login' });
}
</script>

<template>
  <div class="flex w-full items-center justify-center">
    <AuthConfirmSignUpForm
      v-if="signUp"
      :credentials="signUp"
      code-just-sent
      @confirmed="continueAuthorization"
      @back="restartRegistration"
    />

    <div
      v-else-if="!registrationOpen"
      class="w-full max-w-105"
      role="status"
      aria-live="polite"
    >
      <BaseEmptyState
        :icon="Construction"
        full-page
        :primary-action="navigateToLogin"
      >
        {{ t('auth.sign_up.paused.title') }}
        <template #message>
          {{ t('auth.sign_up.paused.description') }}
        </template>
        <template #primary-action-label>
          {{ t('auth.actions.go_to_sign_in') }}
        </template>
      </BaseEmptyState>
    </div>

    <div v-else class="w-full max-w-105">
      <div class="text-center mb-8">
        <h1 class="text-center!">
          {{ t('auth.sign_up.title') }}
        </h1>
        <p class="text-sm text-on-ghost-muted mt-2!">
          {{ t('auth.sign_up.description') }}
        </p>
      </div>

      <div class="flex flex-col gap-2 mb-4">
        <BaseButton
          type="button"
          surface
          variant="ghost"
          class="w-full justify-center pl-5"
          :icon="AuthGoogleIcon"
          @click="initiateSignIn('google')"
        >
          {{ t('auth.actions.sign_up_with_google') }}
        </BaseButton>
        <BaseButton
          type="button"
          surface
          variant="ghost"
          class="w-full justify-center pl-5"
          :icon="AuthAppleIcon"
          @click="initiateSignIn('apple')"
        >
          {{ t('auth.actions.sign_up_with_apple') }}
        </BaseButton>
      </div>

      <div class="flex items-center gap-2 mb-4">
        <div class="flex-1 h-px bg-ghost-border" />
        <span class="text-xs text-on-ghost-muted">
          {{ t('auth.or') }}
        </span>
        <div class="flex-1 h-px bg-ghost-border" />
      </div>

      <BaseForm :submit="handleSubmit" :loading="submitting" :error="formError">
        <template #content>
          <BaseFormGroup id="register-email" :error="errors.email">
            <BaseLabel for="register-email">
              {{ t('auth.fields.email.label') }}
            </BaseLabel>
            <BaseInput
              id="register-email"
              ref="emailInputRef"
              v-model="email"
              :placeholder="t('auth.fields.email.placeholder')"
              type="email"
              autocomplete="username"
              required
              :aria-describedby="
                errors.email ? 'register-email-error' : undefined
              "
              @input="clearFieldError('email')"
            />
          </BaseFormGroup>

          <BaseFormGroup id="register-password" :error="errors.password">
            <BaseLabel for="register-password">
              {{ t('auth.fields.password') }}
            </BaseLabel>
            <BaseInput
              id="register-password"
              v-model="password"
              :placeholder="t('auth.fields.new_password.placeholder')"
              type="password"
              autocomplete="new-password"
              required
              :aria-describedby="
                errors.password ? 'register-password-error' : undefined
              "
              @input="clearFieldError('password')"
            />
          </BaseFormGroup>

          <BaseFormGroup id="register-terms" :error="errors.terms">
            <AuthTermsCheckbox
              v-model="acceptedTerms"
              class="mt-1"
              :described-by="errors.terms ? 'register-terms-error' : undefined"
              @update:model-value="clearFieldError('terms')"
            />
          </BaseFormGroup>
        </template>

        <template #action-text>
          {{ t('auth.actions.sign_up') }}
        </template>
      </BaseForm>

      <!-- Switch to Login -->
      <div class="text-center mt-8">
        <p class="text-sm text-on-ghost-muted">
          {{ t('auth.sign_up.have_account') }}
          <RouterLink
            :to="{ name: 'login' }"
            class="text-on-ghost font-medium hover:opacity-75 transition-opacity"
          >
            {{ t('auth.actions.sign_in') }}
          </RouterLink>
        </p>
      </div>
    </div>
  </div>
</template>
