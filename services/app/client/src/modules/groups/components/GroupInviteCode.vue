<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { useQrCode } from '@/common/composables/useQrCode';
import type { GroupInviteLog } from '@/modules/groups/types';
import { timeUntil } from '@/modules/groups/utils/timeAgo';

const props = defineProps<{
  /** Empty until there is a link. */
  url: string;
  /** How many people joined with it so far. */
  joined: number;
  /** The link, if it lets in everyone. */
  groupLink?: GroupInviteLog | null;
  now: Date;
}>();

const { t, locale } = useI18n();
const { qrCodeUrl } = useQrCode(() => props.url);
</script>

<!-- An invite link for others to scan, with how long it works and who came. -->
<template>
  <div class="flex flex-col items-center gap-3">
    <div class="grid size-50 place-items-center">
      <img
        v-if="qrCodeUrl"
        :src="qrCodeUrl"
        :alt="t('groups.invites.share.qr_code')"
        class="size-50 rounded-md"
      />
      <BaseSpinner v-else size="24px" />
    </div>

    <!-- As tall for both kinds of link, so switching moves nothing. -->
    <div class="flex min-h-11 flex-col items-center gap-1 text-center text-sm">
      <span v-if="groupLink" class="text-on-ghost-muted">
        {{
          t('groups.invites.group_link.expires', {
            time: timeUntil(new Date(groupLink.expiresAt), now, locale),
            max: groupLink.maxUses,
          })
        }}
      </span>
      <slot v-else />
      <span role="status" class="font-semibold tabular-nums">
        <BaseNumericText
          v-if="joined"
          :value="t('groups.invites.joined', joined)"
        />
      </span>
    </div>
  </div>
</template>
