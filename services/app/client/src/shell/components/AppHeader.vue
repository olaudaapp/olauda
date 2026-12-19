<script setup lang="ts">
import AppLogo from './AppLogo.vue';
import {
  ref,
  shallowRef,
  computed,
  useTemplateRef,
  watchEffect,
  type ComponentPublicInstance,
} from 'vue';
import {
  onClickOutside,
  useCssVar,
  useElementSize,
  useWindowScroll,
} from '@vueuse/core';
import { storeToRefs } from 'pinia';
import { useRoute, useRouter } from 'vue-router';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { useGroups } from '@/modules/groups/composables/useGroups';
import {
  ChevronLeft,
  ChevronDown,
  Plus,
  LogOut,
  UserRoundPlus,
  Settings,
  ArrowLeftRight,
  Search,
  Megaphone,
} from '@lucide/vue';
import { useI18n } from 'vue-i18n';
import { useAnnouncementListModal } from '@/modules/announcements/stores/useAnnouncementListModal';
import { useCreateGroupModal } from '@/modules/groups/stores/useCreateGroupModal';
import { useSearchModal } from '@/modules/search/stores/useSearchModal';
import { useTouchSearch } from '@/modules/search/composables/useTouchSearch';
import { useAnnouncementFeed } from '@/modules/announcements/composables/useAnnouncementFeed';
import AccountMenu from '@/modules/account/components/AccountMenu.vue';
import GroupMenuPersonalization from '@/modules/groups/components/GroupMenuPersonalization.vue';
import { useLogout } from '@/modules/auth/composables/useLogout';
import type { HeaderOverlay } from '@/shell/composables/useHeaderOverlay';
import {
  useIsMobileViewport,
  useIsPhoneViewport,
  useIsSidebarViewport,
} from '@/common/composables/useViewport';
import { useGroupMenuActions } from '@/modules/groups/composables/useGroupMenuActions';
import { usePageActionsHost } from '@/shell/composables/usePageActions';
import { useHeaderNoticeHost } from '@/shell/composables/useHeaderNotice';
import { useMenuTrigger } from '@/common/composables/useMenuTrigger';
import { useSplitDetailScroll } from '@/common/composables/useSplitDetailScroll';

defineProps<{
  /** Shown in place of the group's name, or of the brand outside a group. */
  title?: string;
  /** Replaces the whole row, account menu included. */
  overlay?: HeaderOverlay;
}>();

const userStore = useUserStore();
const { user } = storeToRefs(userStore);
const { t } = useI18n();
const performLogout = useLogout();
const isMobile = useIsMobileViewport();
const hasSidebar = useIsSidebarViewport();
const searchModal = useSearchModal();
const pageActions = usePageActionsHost();
const headerNotice = useHeaderNoticeHost();
const { y: scrollY } = useWindowScroll();
const { isDetailScrolled } = useSplitDetailScroll();
const isScrolled = computed(() => scrollY.value > 0 || isDetailScrolled.value);
const route = useRoute();
const isPhone = useIsPhoneViewport();
const pageHasHeaderBackdrop = computed(
  () =>
    route.meta.headerBackdrop === true ||
    (route.meta.headerBackdrop === 'phone' && isPhone.value),
);
const showsFade = computed(
  () => isScrolled.value && !pageHasHeaderBackdrop.value,
);
// A page's fade continues the header's where the header is see-through, so it
// reaches up under it; under the opaque header it would only show its weakest
// part at the header's edge.
const headerFadeOverlap = useCssVar('--header-fade-overlap');
watchEffect(() => {
  headerFadeOverlap.value = pageHasHeaderBackdrop.value
    ? '0px'
    : 'var(--header-height)';
});

const {
  groupName,
  activeGroup,
  activeGroupId,
  activeGroupAvatarUrl,
  activeGroupOwnerId,
  checkPermission,
} = useGroups();
const router = useRouter();

const createGroupModal = useCreateGroupModal();
const announcementsModal = useAnnouncementListModal();
const { groupAnnouncements } = useAnnouncementFeed();

// Only the layout without a sidebar has a search button to grow out of.
const touchSearch = useTouchSearch();
const replacesHeader = computed(() => touchSearch.value && !hasSidebar.value);
const isSearching = computed(() => replacesHeader.value && searchModal.isOpen);
const pulling = computed(() => replacesHeader.value && searchModal.isPulling);

// Timed against the search backdrop's blur: gone while it is still faint on
// the way in, and back only once it has nearly cleared on the way out.
// Returning under strong blur, they would bloom into a bright smudge. Not a
// time-reversed exit, though: that would accelerate into place and land with a
// thud, so they return easing out, settling after the backdrop is gone.
const searchHandoverTiming = computed(() =>
  isSearching.value
    ? 'duration-200 ease-out'
    : 'duration-250 delay-200 ease-[cubic-bezier(0.33,1,0.68,1)]',
);
const searchHandoverClasses = computed(() => [
  'search-handover',
  searchHandoverTiming.value,
  { 'opacity-0 pointer-events-none': isSearching.value },
]);

const groupMenuOpen = ref(false);
const groupMenuRef = ref<HTMLElement | null>(null);
const groupButtonRef = ref<HTMLElement | null>(null);

const { handlers: groupMenuTrigger } = useMenuTrigger(groupMenuOpen, () => {
  groupMenuOpen.value = !groupMenuOpen.value;
});

function openGroupsPage() {
  groupMenuOpen.value = false;
  void router.push({ name: 'groups' });
}

onClickOutside(groupMenuRef, () => {
  if (!isMobile.value) groupMenuOpen.value = false;
});

const { pending, inviteMember, openGroupSettings, leaveGroup } =
  useGroupMenuActions();

function leaveActiveGroup() {
  if (!activeGroupId.value || !groupName.value) return;
  void leaveGroup({
    id: activeGroupId.value,
    name: groupName.value,
    ownerId: activeGroupOwnerId.value,
  });
}

function openActiveGroupSettings() {
  groupMenuOpen.value = false;
  if (activeGroupId.value) openGroupSettings(activeGroupId.value);
}

function inviteToActiveGroup() {
  groupMenuOpen.value = false;
  if (activeGroupId.value) void inviteMember(activeGroupId.value);
}

function openAnnouncements() {
  groupMenuOpen.value = false;
  announcementsModal.show();
}

const HEADER_NOTICE_GAP = 16;
const rowRef = useTemplateRef('rowRef');
const leadingEl = shallowRef<HTMLElement | null>(null);
function setLeadingEl(el: Element | ComponentPublicInstance | null) {
  if (el instanceof HTMLElement) {
    leadingEl.value = el;
  } else if (el && '$el' in el && el.$el instanceof HTMLElement) {
    leadingEl.value = el.$el;
  } else {
    leadingEl.value = null;
  }
}
function setGroupMenuEl(el: Element | ComponentPublicInstance | null) {
  groupMenuRef.value = el instanceof HTMLElement ? el : null;
  setLeadingEl(el);
}
const { width: rowWidth } = useElementSize(rowRef);
const { width: leadingWidth } = useElementSize(leadingEl, undefined, {
  box: 'border-box',
});
const { width: trailingWidth } = useElementSize(
  pageActions.headerTarget,
  undefined,
  { box: 'border-box' },
);
watchEffect(() => {
  const noticeWidth = headerNotice.contentWidth.value;
  if (!hasSidebar.value || noticeWidth <= 0) {
    headerNotice.fits.value = false;
    return;
  }
  const needed =
    Math.max(leadingWidth.value, trailingWidth.value) * 2 +
    noticeWidth +
    HEADER_NOTICE_GAP * 2;
  headerNotice.fits.value = rowWidth.value >= needed;
});

defineExpose({ groupButton: groupButtonRef });
</script>

<template>
  <header
    class="relative flex w-full justify-center items-center overflow-x-clip text-on-ghost font-display p-0 pt-[env(safe-area-inset-top,0px)] h-(--header-height) z-(--z-header)"
    :class="{ 'bg-canvas': !showsFade, 'search-pull': pulling }"
    :style="replacesHeader ? searchModal.pullStyle : undefined"
  >
    <!-- Stays within the header, so it never covers the announcement bar
         docked below. The x-clip trims the fade's sideways bleed, which would
         otherwise paint over the sidebar's border and widen the page. Only
         shown once scrolled, sparing the backdrop filters when there is
         nothing underneath.
         Until then the header is opaque instead: Safari 26 colors the status
         bar from what a fixed header paints along its top edge, and where it
         finds nothing it lays its own blurred scroll edge effect over the
         header. It also stops sampling once the user interacts, so a
         transparent header at load could keep that blur. -->
    <BaseScrollFade v-show="showsFade" class="inset-0 -bottom-4" />

    <div
      ref="rowRef"
      class="relative h-full w-full flex items-center gap-2 px-4"
      :class="{ 'max-w-325': !route.meta.edgeToEdge }"
    >
      <div
        v-if="overlay"
        :ref="setLeadingEl"
        class="flex items-center gap-2 min-w-0 transition-opacity"
        :class="searchHandoverClasses"
      >
        <BaseButton
          variant="glass"
          :aria-label="t('common.actions.back')"
          :icon="ChevronLeft"
          @click="overlay.back"
        />
        <span class="logo-text leading-8 truncate">{{ overlay.title }}</span>
      </div>
      <div
        v-else-if="activeGroupId && groupName"
        :ref="setGroupMenuEl"
        class="relative flex items-center min-w-0 max-w-full transition-opacity"
        :class="searchHandoverClasses"
      >
        <button
          ref="groupButtonRef"
          class="relative flex items-center gap-3 cursor-pointer hover:bg-ghost-hover active:bg-ghost-hover transition-hover rounded-full p-1 min-w-0 touch-target after:min-w-12 after:min-h-12 press:scale-98"
          v-on="groupMenuTrigger"
        >
          <BaseAvatar
            :name="groupName"
            :picture="activeGroupAvatarUrl"
            :size="8"
            class="shrink-0"
          />

          <span class="logo-text leading-8 truncate min-w-0">
            {{ title ?? groupName }}
            <span v-if="title" class="sr-only">{{ groupName }}</span>
          </span>
          <ChevronDown
            :size="16"
            class="text-on-ghost-muted mr-2 shrink-0 transition-transform duration-200 ease-in-out"
            :class="{ 'rotate-180': groupMenuOpen }"
          />
        </button>

        <BaseMenu
          :open="groupMenuOpen"
          :title="groupName"
          class="top-full mt-1 left-0"
          :class="{ 'min-w-80!': activeGroup?.courseSetup === 'done' }"
          @close="groupMenuOpen = false"
        >
          <BaseMenuButton
            :icon="Plus"
            @click="
              groupMenuOpen = false;
              createGroupModal.open();
            "
          >
            {{ t('groups.actions.create') }}
          </BaseMenuButton>

          <BaseMenuButton :icon="ArrowLeftRight" @click="openGroupsPage">
            {{ t('groups.actions.switch') }}
          </BaseMenuButton>

          <BaseMenuDivider />

          <BaseMenuButton
            v-if="checkPermission('invite_members')"
            :icon="UserRoundPlus"
            :disabled="pending"
            @click="inviteToActiveGroup"
          >
            {{ t('groups.actions.invite') }}
          </BaseMenuButton>

          <BaseMenuButton
            v-if="
              groupAnnouncements.length ||
              checkPermission('manage_announcements')
            "
            :icon="Megaphone"
            @click="openAnnouncements"
          >
            {{ t('announcements.title') }}
          </BaseMenuButton>

          <BaseMenuButton :icon="Settings" @click="openActiveGroupSettings">
            {{ t('groups.settings.title') }}
          </BaseMenuButton>

          <GroupMenuPersonalization
            v-if="activeGroup?.courseSetup === 'done'"
            :group-id="activeGroupId"
          />

          <BaseMenuDivider />

          <BaseMenuButton
            :icon="LogOut"
            danger
            :disabled="pending"
            @click="leaveActiveGroup"
          >
            {{ t('groups.actions.leave') }}
          </BaseMenuButton>
        </BaseMenu>
      </div>
      <div
        v-else-if="title"
        :ref="setLeadingEl"
        class="flex leading-8 gap-3 px-1 min-w-0 transition-opacity"
        :class="searchHandoverClasses"
      >
        <router-link :to="{ name: 'groups' }">
          <AppLogo aria-hidden="true" />
        </router-link>
        <span class="logo-text leading-8 truncate">{{ title }}</span>
      </div>
      <router-link
        v-else
        :ref="setLeadingEl"
        :to="{ name: 'groups' }"
        class="flex leading-8 gap-3 px-1 min-w-0 transition-opacity"
        :class="searchHandoverClasses"
      >
        <AppLogo aria-hidden="true" />
        <span class="logo-text font-logo truncate">Olauda</span>
      </router-link>

      <div
        v-if="hasSidebar"
        :ref="headerNotice.target"
        class="absolute left-1/2 -translate-x-1/2 flex items-center whitespace-nowrap"
        :class="{ 'invisible pointer-events-none': !headerNotice.fits.value }"
      ></div>

      <!-- Beside the sidebar, the page's own actions take the right end of
           the row; below it, they dock beside the tab bar. -->
      <div
        v-if="hasSidebar"
        :ref="pageActions.headerTarget"
        class="ml-auto flex items-center gap-2 shrink-0"
      ></div>
      <div
        v-else-if="user && !overlay"
        class="ml-auto flex items-center gap-2 shrink-0"
      >
        <!-- Hidden without a fade: the search bar carries its icon away from
             here and brings it back once closed. -->
        <BaseButton
          variant="ghost"
          :aria-label="t('search.title')"
          :icon="Search"
          :class="{
            'opacity-0': replacesHeader && (searchModal.isVisible || pulling),
          }"
          @click="searchModal.open()"
        />

        <AccountMenu
          :email="user.email"
          :user-data="user"
          icon-only
          tooltip-placement="left"
          class="search-handover search-account transition-[opacity,scale,filter]"
          :class="[
            searchHandoverTiming,
            { 'opacity-0 scale-50 blur-xs pointer-events-none': isSearching },
          ]"
          @logout="performLogout"
        />
      </div>
    </div>
  </header>
</template>

<style scoped>
.search-pull .search-handover {
  transition: none;
  opacity: max(0, 1 - var(--pull) * 2.5);
}
.search-pull .search-account {
  filter: blur(min(4px, var(--pull) * 8px));
  @media (prefers-reduced-motion: no-preference) {
    scale: max(0.5, 1 - var(--pull));
  }
}

.logo-text {
  font-size: var(--text-2xl);
  font-weight: 700;
  transition: opacity 0.2s ease;
}

@media (max-width: 384px) {
  .logo-text {
    font-size: var(--text-xl);
  }
}
@media (max-width: 352px) {
  .logo-text {
    font-size: var(--text-lg);
  }
}
@media (max-width: 320px) {
  .logo-text {
    font-size: var(--text-base);
  }
}
</style>
