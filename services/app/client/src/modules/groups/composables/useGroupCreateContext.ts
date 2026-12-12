import {
  inject,
  onScopeDispose,
  provide,
  shallowRef,
  type InjectionKey,
  type ShallowRef,
} from 'vue';
import type { NotePrefill } from '@/modules/notes/types';
import type { TaskCategory, TaskPrefill } from '@/modules/tasks/types';

export interface TaskCreateDefaults {
  category?: TaskCategory;
  prefill?: TaskPrefill;
  /** True when the newly created task appears directly on the current page. */
  onScreen?: boolean;
}

export interface NoteCreateDefaults {
  prefill?: NotePrefill;
  /** True when the newly created note appears directly on the current page. */
  onScreen?: boolean;
}

/**
 * Defaults the active group tab supplies to GroupCreateMenu, such as the
 * filtered task type or the shelf and lesson currently open.
 */
export interface GroupCreateContext {
  task?: () => TaskCreateDefaults;
  note?: () => NoteCreateDefaults;
}

const GROUP_CREATE_CONTEXT: InjectionKey<
  ShallowRef<GroupCreateContext | null>
> = Symbol('groupCreateContext');

/** Lets the active page inside GroupLayout prefill GroupCreateMenu's forms. */
export function provideGroupCreateContext() {
  const owner = shallowRef<GroupCreateContext | null>(null);
  provide(GROUP_CREATE_CONTEXT, owner);
  return owner;
}

export function useGroupCreateContextHost() {
  return inject(GROUP_CREATE_CONTEXT, shallowRef(null));
}

/** Registers create-form defaults for as long as the calling page is mounted. */
export function useGroupCreateContext(context: GroupCreateContext) {
  const owner = inject(GROUP_CREATE_CONTEXT, null);
  if (!owner) return;
  owner.value = context;
  // The next page may already have registered its own context before this one
  // unmounts.
  onScopeDispose(() => {
    if (owner.value === context) owner.value = null;
  });
}
