<script setup lang="ts">
import { defineAsyncComponent } from 'vue';
import { useRouter } from 'vue-router';
import AuthAppleIcon from '@/modules/auth/components/AuthAppleIcon.vue';
import AuthGoogleIcon from '@/modules/auth/components/AuthGoogleIcon.vue';
import { useLogin } from '@/modules/auth/composables/useLogin';
import { useProviderSignIn } from '@/modules/auth/composables/useProviderSignIn';
import { usePasskeySignIn } from '@/modules/auth/composables/usePasskeySignIn';
import { passkeyIcon } from '@/modules/auth/utils/passkeyIcon';
import { continueAuthorization } from '@/modules/auth/utils/authorization';
import { parseLastSignIn } from '@/modules/auth/utils/lastSignIn';
import { useI18n } from 'vue-i18n';

const AuthConfirmSignUpForm = defineAsyncComponent(
  () => import('@/modules/auth/components/AuthConfirmSignUpForm.vue'),
);

const router = useRouter();
const { t } = useI18n();
const { initiateSignIn } = useProviderSignIn();
const lastSignIn = parseLastSignIn(document.cookie);

const {
  email,
  password,
  submitting,
  formError,
  emailInputRef,
  errors,
  unconfirmedSignUp,
  clearFieldError,
  submit: submitLogin,
} = useLogin(continueAuthorization, async () => {
  await router.push({ name: 'verify-mfa' });
});

const {
  supported: passkeysSupported,
  signingIn: passkeySigningIn,
  signInWithPasskey,
} = usePasskeySignIn(continueAuthorization);

async function handleSubmit() {
  await submitLogin();
}
</script>

<template>
  <div class="flex w-full items-center justify-center">
    <!-- Whoever signed up but never confirmed the address can do so here
         with the password they just entered, even when the first code
         went astray. -->
    <AuthConfirmSignUpForm
      v-if="unconfirmedSignUp"
      :credentials="unconfirmedSignUp"
      @confirmed="continueAuthorization"
      @back="unconfirmedSignUp = null"
    />

    <div v-else class="w-full max-w-105">
      <div class="text-center mb-8">
        <h1 class="text-center!">
          {{ t('auth.sign_in.title') }}
        </h1>
        <p class="text-sm text-on-ghost-muted mt-2!">
          {{
            lastSignIn
              ? t(`auth.sign_in.last_method.${lastSignIn}`)
              : t('auth.sign_in.description')
          }}
        </p>
      </div>

      <div class="flex flex-col gap-2 mb-4">
        <BaseButton
          v-if="passkeysSupported"
          type="button"
          variant="action"
          class="w-full justify-center pl-5"
          :icon="passkeyIcon"
          :loading="passkeySigningIn"
          :disabled="passkeySigningIn"
          @click="signInWithPasskey"
        >
          {{ t('auth.actions.sign_in_with_passkey') }}
        </BaseButton>
        <BaseButton
          type="button"
          surface
          variant="ghost"
          class="w-full justify-center pl-5"
          :icon="AuthGoogleIcon"
          @click="initiateSignIn('google')"
        >
          {{ t('auth.actions.sign_in_with_google') }}
        </BaseButton>
        <BaseButton
          type="button"
          surface
          variant="ghost"
          class="w-full justify-center pl-5"
          :icon="AuthAppleIcon"
          @click="initiateSignIn('apple')"
        >
          {{ t('auth.actions.sign_in_with_apple') }}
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
          <BaseFormGroup id="login-email" :error="errors.email">
            <BaseLabel for="login-email">
              {{ t('auth.fields.email.label') }}
            </BaseLabel>
            <BaseInput
              id="login-email"
              ref="emailInputRef"
              v-model="email"
              :placeholder="t('auth.fields.email.placeholder')"
              type="email"
              autocomplete="username webauthn"
              required
              :aria-describedby="errors.email ? 'login-email-error' : undefined"
              @input="clearFieldError('email')"
            />
          </BaseFormGroup>

          <BaseFormGroup id="login-password" :error="errors.password">
            <BaseLabel for="login-password">
              {{ t('auth.fields.password') }}
            </BaseLabel>
            <BaseInput
              id="login-password"
              v-model="password"
              type="password"
              autocomplete="current-password"
              required
              :aria-describedby="
                errors.password ? 'login-password-error' : undefined
              "
              @input="clearFieldError('password')"
            />
          </BaseFormGroup>

          <div class="flex justify-end">
            <BaseLink :to="{ name: 'forgot-password' }">
              {{ t('auth.actions.forgot_password') }}
            </BaseLink>
          </div>
        </template>

        <template #action-text>
          {{ t('auth.actions.sign_in') }}
        </template>
      </BaseForm>
      <div class="text-center mt-8">
        <p class="text-sm text-on-ghost-muted">
          {{ t('auth.sign_in.no_account') }}
          <RouterLink
            :to="{ name: 'register' }"
            class="text-on-ghost font-medium hover:opacity-75 transition-opacity"
          >
            {{ t('auth.actions.sign_up') }}
          </RouterLink>
        </p>
      </div>
    </div>
  </div>
</template>
