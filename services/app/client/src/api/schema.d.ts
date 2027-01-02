// Generated from server/openapi.json by scripts/generate-api-types.mjs.
// Do not edit; run `pnpm api:types` after changing the API.

export interface paths {
    "/groups/{group_id}/announcements": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        /**
         * The group's announcements, newest first, each with whether the member
         *     read it.
         */
        get: operations["list_announcements"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/groups/{group_id}/announcements/read": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["mark_announcements_read"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/groups/{group_id}/admin/announcements": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["create_announcement"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/groups/{group_id}/admin/announcements/suggestions": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Whether an announcement would do better as a change of the schedule or as an
         *     important one, asked before it is published.
         */
        post: operations["suggest_announcement"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/groups/{group_id}/admin/announcements/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete: operations["delete_announcement"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/groups/{group_id}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        get: operations["get_group"];
        put?: never;
        post?: never;
        delete: operations["delete_group"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/groups/{group_id}/visit": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Remembers the group as where the app opens next time. */
        post: operations["record_visit"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/groups/{group_id}/leave": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete: operations["leave_group"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/groups/{group_id}/members": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        /**
         * Every member may see who else is in the group, by name and picture but
         *     never by email.
         */
        get: operations["get_members"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/groups/{group_id}/invites": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["create_invite"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/groups/{group_id}/admin/banned-users": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        get: operations["get_banned_users"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/groups/{group_id}/admin/banned-users/{user_id}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete: operations["revert_ban"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/groups/{group_id}/admin/invites": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        get: operations["get_invites"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/groups/{group_id}/admin/invites/shared": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        get?: never;
        /**
         * The group's invite for several people, such as a link for the class chat.
         *     While it opens, everyone asking gets the same one; otherwise a new one is
         *     created. It lets many people in, so it takes the right to remove members
         *     on top of the one to invite them.
         */
        put: operations["ensure_shared_invite"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/groups/{group_id}/admin/invites/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete: operations["revoke_invite"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/groups/{group_id}/admin/members/{user_id}/role": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch: operations["change_member_role"];
        trace?: never;
    };
    "/groups/{group_id}/admin/members/{user_id}/mute": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        get?: never;
        put: operations["mute_member"];
        post?: never;
        delete: operations["unmute_member"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/groups/{group_id}/admin/members/{user_id}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete: operations["remove_member"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/groups/{group_id}/admin/transfer-ownership": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** The previous owner stays in the group as an admin. */
        post: operations["transfer_ownership"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/groups/{group_id}/admin/settings": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        /**
         * The group's profile (name, picture), configuration (type, Dalton, AI
         *     processing, region, exam limit, how long tasks are kept) and school days
         *     need separate permissions.
         */
        patch: operations["update_group_settings"];
        trace?: never;
    };
    "/groups/{group_id}/admin/permissions": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        get: operations["get_permissions"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch: operations["update_permissions"];
        trace?: never;
    };
    "/groups/{group_id}/schedule/holidays": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        /**
         * The group's days off: the public and school holidays where its school is,
         *     without those it turned off, and the ones it added.
         */
        get: operations["get_group_holidays"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/groups/{group_id}/admin/schedule/days-off": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        /**
         * What the group's days off are made of. Readable by every member, like
         *     `/schedule/holidays`.
         */
        get: operations["get_days_off"];
        put?: never;
        post: operations["add_day_off"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/groups/{group_id}/admin/schedule/days-off/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        get?: never;
        put: operations["update_day_off"];
        post?: never;
        delete: operations["delete_day_off"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/groups/{group_id}/admin/schedule/holidays": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        get?: never;
        /** Turns a holiday of the group's region on or off. */
        put: operations["set_holiday"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/groups/{group_id}/items": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        /** The group's tasks for the given filters, ordered by due date. */
        get: operations["get_items"];
        put?: never;
        /**
         * Refused with `DUPLICATE_ITEM` while a matching task exists for the same
         *     subject and day (same type for assignments; any exam for exams), unless
         *     `confirmDuplicate` is set. A written exam is refused with `EXAM_CONFLICT`
         *     if it could give the same students more of them on that day than the group
         *     allows, unless `confirmExamConflict` is set. Neither stops a private task.
         */
        post: operations["create_item"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/groups/{group_id}/items/completions": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        /** How many other members completed each of the group's tasks, without names. */
        get: operations["get_item_completions"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/groups/{group_id}/items/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        get: operations["get_item_by_id"];
        put?: never;
        post?: never;
        delete: operations["delete_item"];
        options?: never;
        head?: never;
        /**
         * Sharing a private task is refused like creating one, unless the same fields
         *     confirm it.
         */
        patch: operations["update_item"];
        trace?: never;
    };
    "/groups/{group_id}/items/{id}/note": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch: operations["update_item_note"];
        trace?: never;
    };
    "/groups/{group_id}/items/{id}/attachments": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["add_attachment"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/groups/{group_id}/items/{id}/attachments/{attachment_id}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete: operations["remove_attachment"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/groups/{group_id}/notes": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        /** The group's notes, the latest lesson first. */
        get: operations["get_notes"];
        put?: never;
        post: operations["create_note"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/groups/{group_id}/notes/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        get: operations["get_note"];
        put?: never;
        post?: never;
        delete: operations["delete_note"];
        options?: never;
        head?: never;
        patch: operations["update_note"];
        trace?: never;
    };
    "/groups/{group_id}/notes/{id}/attachments": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Any member who may create notes can add files to any note, so classmates
         *     complete each other's notes with their own photos of the board.
         */
        post: operations["add_note_attachment"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/groups/{group_id}/notes/{id}/attachments/{attachment_id}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete: operations["remove_note_attachment"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/groups/{group_id}/items/reports": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["report_item"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/groups/{group_id}/notes/reports": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["report_note"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/groups/{group_id}/schedule/timetables": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        /**
         * The schedule over time as the member sees it: each day has the lessons and
         *     times of the timetable in effect on it.
         */
        get: operations["get_timetables"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/groups/{group_id}/schedule": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        /**
         * The timetable of today as the member sees it, for native apps from before a
         *     schedule had a history.
         */
        get: operations["get_schedule"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/groups/{group_id}/schedule/subs": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        get: operations["get_subs"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/groups/{group_id}/schedule/subjects": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        get: operations["get_subjects"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/groups/{group_id}/admin/schedule/short-days": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Gives a day or run of days the shorter times of their timetable. */
        post: operations["add_short_days"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/groups/{group_id}/admin/schedule/short-days/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        get?: never;
        put: operations["update_short_days"];
        post?: never;
        delete: operations["delete_short_days"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/groups/{group_id}/schedule/calendar-feed": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        /** The member's calendar feed of the schedule, if they have one. */
        get: operations["get_calendar_feed"];
        /**
         * Gives the member a new link to their calendar feed; a link given before
         *     stops working.
         */
        put: operations["renew_calendar_feed"];
        post?: never;
        /** Ends the member's calendar feed; subscribed calendars stop updating. */
        delete: operations["remove_calendar_feed"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/groups/{group_id}/admin/subjects": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        get: operations["get_subjects_admin"];
        put?: never;
        post: operations["create_subject"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/groups/{group_id}/admin/subjects/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /** Tasks of the subject keep its name as a hand-typed one. */
        delete: operations["delete_subject"];
        options?: never;
        head?: never;
        patch: operations["update_subject"];
        trace?: never;
    };
    "/groups/{group_id}/admin/subjects/{subject_id}/courses": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["create_course"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/groups/{group_id}/admin/courses/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete: operations["delete_course"];
        options?: never;
        head?: never;
        patch: operations["update_course"];
        trace?: never;
    };
    "/groups/{group_id}/admin/schedule/timetables": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        /**
         * The whole group's schedule over time. Readable by every member, like
         *     `/schedule/timetables`.
         */
        get: operations["get_timetables_admin"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/groups/{group_id}/admin/schedule/timetables/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /**
         * Deletes a timetable, whose days the one before it takes over. The group's
         *     first stays.
         */
        delete: operations["delete_timetable"];
        options?: never;
        head?: never;
        /** Lets a timetable start on another day. The group's first has no start. */
        patch: operations["move_timetable"];
        trace?: never;
    };
    "/groups/{group_id}/admin/schedule": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        /**
         * The whole timetable of today without personalization, for native apps from
         *     before a schedule had a history. Readable by every member, like
         *     `/schedule`.
         */
        get: operations["get_schedule_admin"];
        /**
         * Saves all lessons and times of a timetable at once: as a new one from a day
         *     on, or as a correction of the edited one.
         */
        put: operations["replace_schedule_admin"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/groups/{group_id}/admin/schedule/times": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        get?: never;
        /**
         * Saves the times and days on their own, so that setting up the schedule can
         *     go on from there later. Only for a group without lessons: with them, both
         *     are saved together.
         */
        put: operations["save_schedule_times"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/groups/{group_id}/admin/schedule/ab-weeks": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        get?: never;
        /**
         * Turns A and B weeks on or off from today on, or changes which weeks are
         *     which.
         */
        put: operations["save_ab_weeks"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/groups/{group_id}/admin/schedule/subs": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        /** Readable by every member, like `/schedule/subs`. */
        get: operations["get_schedule_subs_admin"];
        put: operations["save_schedule_sub"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/groups/{group_id}/admin/schedule/subs/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete: operations["delete_schedule_sub"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/groups/{group_id}/shares": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        /** The tasks and notes whose links the caller may end. */
        get: operations["get_shares"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/groups/{group_id}/items/{id}/shares": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Opens a link that shows the task to anyone who has it, for a week. */
        post: operations["share_item"];
        /**
         * Ends the links to the task: all of them for whoever may delete it, and
         *     everyone else's own.
         */
        delete: operations["stop_sharing_item"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/groups/{group_id}/notes/{id}/shares": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Opens a link that shows the note to anyone who has it, for a week. */
        post: operations["share_note"];
        /** Ends the links to the note like those to a task. */
        delete: operations["stop_sharing_note"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/groups/{group_id}/shares/{token}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /** Takes back a link the caller made but then sent to nobody. */
        delete: operations["withdraw_share"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/groups/{group_id}/suggestions": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        /** What home suggests to the member just now. */
        get: operations["get_suggestions"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/groups/{group_id}/suggestions/lesson-homework": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        /**
         * What is known about the homework due in one of the member's lessons, and
         *     the question to a member who can tell.
         */
        get: operations["get_lesson_homework"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/groups/{group_id}/suggestions/homework-answer": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        get?: never;
        /**
         * Answers, or dismisses, the question whether a lesson the member had gave
         *     homework.
         */
        put: operations["answer_homework_question"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/groups/{group_id}/suggestions/given-homework": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        /**
         * Which of the member's lessons on past days gave homework and which gave
         *     none. Leaves out those the group's answers don't make clear.
         */
        get: operations["get_given_homework"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/groups/{group_id}/suggestions/recap-days": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        get?: never;
        /**
         * Stops asking the member about the homework of days they missed, once they
         *     catch up on them with the recap.
         */
        put: operations["recap_days"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/groups/{group_id}/me/courses": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /** Clears the member's courses in this group and asks for them again. */
        delete: operations["reset_setup"];
        options?: never;
        head?: never;
        /** Replaces the member's course selection in this group. */
        patch: operations["update_setup"];
        trace?: never;
    };
    "/groups/{group_id}/me/personalization": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        /** Chooses whether this group's views show only the member's own courses. */
        patch: operations["update_personalization"];
        trace?: never;
    };
    "/groups/{group_id}/me/notifications": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        /** Turns this group's notifications on or off for the caller. */
        patch: operations["update_group_notifications"];
        trace?: never;
    };
    "/groups/{group_id}/items/{id}/visibility": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["set_visibility"];
        delete: operations["remove_visibility"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/groups/{group_id}/items/{id}/check": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["check_item"];
        delete: operations["uncheck_item"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/groups/{group_id}/items/{id}/pin": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["pin_item"];
        delete: operations["unpin_item"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/system/access": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Whether sign-ups are open and the platform is running, for the sign-in
         *     and sign-up pages.
         */
        get: operations["get_access_status"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/system-announcements": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** The running announcements the user has yet to read, newest first. */
        get: operations["list_system_announcements"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/system-announcements/read": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["mark_system_announcements_read"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/login": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Sends the browser to the authorization server to sign in, and back to the
         *     app's `returnTo` afterwards.
         */
        get: operations["login"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/callback": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Where the authorization server returns a sign-in. It redeems the code,
         *     starts the web session and opens the app.
         */
        get: operations["callback"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/refresh": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Renews the web session's access token at the authorization server. */
        post: operations["refresh"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/logout": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Ends the web session here and at the authorization server. The browser
         *     goes to the returned URL next, which ends the sign-in there as well.
         */
        post: operations["logout"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/sign-in-methods": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get_sign_in_methods"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/password": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete: operations["remove_password"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/logout-others": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["logout_all_others"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/sessions": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["list_sessions"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/sessions/{family_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete: operations["revoke_session"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/me": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** The signed-in user, or `null` without a session. */
        get: operations["get_me"];
        put?: never;
        post?: never;
        /**
         * Deletes the account. Groups the user owns have to go to someone else or
         *     be deleted first; superadmins cannot delete their own account.
         */
        delete: operations["delete_me"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/mfa/status": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get_mfa_status"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/mfa/deactivate": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["deactivate_mfa"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/passkeys": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["list_passkeys"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/passkeys/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete: operations["remove_passkey"];
        options?: never;
        head?: never;
        patch: operations["rename_passkey"];
        trace?: never;
    };
    "/auth/google/unlink": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete: operations["unlink_google_account"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/apple/unlink": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete: operations["unlink_apple_account"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/providers": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get_linked_providers"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/account-actions": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * The page of the authorization server that takes what the user enters
         *     for a security change (a password, a code, a passkey, Google, Apple), for
         *     this user and session. Confirming who the user is renews the session
         *     there; every other change reaches the app through the authorization server's
         *     notices.
         */
        post: operations["start_account_action"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/agents": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** The AI assistants connected to the account, most recently used first. */
        get: operations["list_connected_agents"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/agents/{client_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /**
         * Disconnects an assistant: what the user granted it is taken back and its
         *     session ends, which the MCP endpoint learns from the session's event.
         */
        delete: operations["disconnect_agent"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/mcp": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** The server opens no stream of its own and keeps no session to end. */
        get: operations["refuse_mcp_stream"];
        put?: never;
        /**
         * The MCP endpoint (Streamable HTTP). One JSON-RPC message per request; the
         *     server keeps no session and starts no stream of its own.
         */
        post: operations["handle_mcp"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/.well-known/oauth-protected-resource/mcp": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get_protected_resource"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/.well-known/oauth-protected-resource": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * The same metadata where clients look that do not insert the resource's
         *     path into the well-known address.
         */
        get: operations["get_protected_resource_root"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/user/profile": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        /** Changes the name and picture every group the user is in shows them with. */
        patch: operations["update_profile"];
        trace?: never;
    };
    "/user/preferences": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        /** Saves the named settings and keeps the others. */
        patch: operations["update_preferences"];
        trace?: never;
    };
    "/user/dismissed-notices/{notice}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put: operations["dismiss_notice"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/user/checks": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** The tasks the user checked off, in every group. */
        get: operations["get_checks"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/user/pins": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** The tasks the user pinned, in every group. */
        get: operations["get_pins"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/user/visibility": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** The tasks the user moved into or kept out of the archive, in every group. */
        get: operations["get_visibility"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/user/activity/pageload": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["log_page_load"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/user/push": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put: operations["register"];
        post?: never;
        delete: operations["unregister"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/user/widgets": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * Lets the widgets of this installation read with the token, in place of the
         *     one before. Registering the same one again keeps it from running out.
         */
        put: operations["register_widgets"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/widgets/{kind}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * What a widget shows from now on, for as far ahead as is known.
         * @description `401` means the token opens nothing anymore, `404` that its owner cannot
         *     open this group.
         */
        get: operations["get_widget_timeline"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/user/suggestions": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /**
         * Forgets what suggestions learned about the user in every group, such as
         *     questions they keep dismissing.
         */
        delete: operations["reset_suggestions"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/user/data-export": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * A ZIP of everything stored about the account. It needs a recent sign-in,
         *     as a stolen session must not be enough to take it; the authorization
         *     server, which knows when the user last confirmed who they are, checks.
         */
        get: operations["export_data"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/groups": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["create_group"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/groups/status": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * The caller's groups and where the app opens; answers signed-out callers
         *     too, which is how the client learns whether a session exists.
         */
        get: operations["get_groups_status"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/invites/{token}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** What an invite link leads to; signing in is optional. */
        get: operations["get_invite"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/invites/{token}/link-preview": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * The tags messengers build an invite link's preview from, for the head of
         *     the link's page.
         */
        get: operations["get_invite_link_preview"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/invites/{token}/accept": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["accept_invite"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/join-requests": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Asks to join the group a share link shows something of, signed in or not.
         *     The caller sends the link to the group themselves.
         */
        post: operations["create_join_request"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/join-requests/{token}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** What the link of someone who asks to join leads to; signing in is optional. */
        get: operations["get_join_request"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/join-requests/{token}/link-preview": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * The tags messengers build the link's preview from, for the head of its
         *     page.
         */
        get: operations["get_join_request_link_preview"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/join-requests/{token}/allow": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Lets whoever made the request join. For members who may invite. */
        post: operations["allow_join_request"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/join-requests/{token}/accept": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Joins the group once a member allowed it. Only for whoever made the
         *     request.
         */
        post: operations["accept_join_request"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/holidays/countries": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** The countries OpenHolidays knows holidays for. */
        get: operations["get_countries"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/holidays/countries/{country}/areas": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** What a country's holidays can be narrowed down to. */
        get: operations["get_areas"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/holidays/detected-region": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Best-effort holiday region inferred from the caller's IP address. */
        get: operations["detect_region"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/school-rules": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * What the school law says in a region, which decides what a group there is
         *     offered and starts out with.
         */
        get: operations["get_school_rules"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/calendar/{file}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * A member's schedule as an iCalendar file, fetched by calendar apps
         *     without signing in: the secret in the path is the credential.
         */
        get: operations["get_calendar_file"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/shares/{token}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** What a share link shows. Holding the link is all it takes. */
        get: operations["get_share"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/shares/{token}/link-preview": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * The tags messengers build a share link's preview from, for the head of the
         *     link's page.
         */
        get: operations["get_share_link_preview"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/shares/{token}/reports": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Reports what the link shows to the superadmins, with or without an
         *     account: whoever can see content must be able to report it.
         */
        post: operations["report_share"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/attention": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** What needs a look right now, faults before the work that waits. */
        get: operations["get_attention"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/stats": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get_stats"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/stats/daily": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get_daily_activity"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/stats/weekly-rhythm": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get_weekly_rhythm"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/stats/account-security": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get_account_security"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/stats/account-activity": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get_account_activity"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/stats/clients": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get_client_stats"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/server-metrics": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get_server_metrics"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/emails/activity": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get_email_activity"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/emails/quota": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get_email_quota"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/background-jobs": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get_background_jobs"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/database": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * The size, load and backups of the API's database and the authorization
         *     server's.
         */
        get: operations["get_databases"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/events": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** The security and activity logs, newest or oldest first, a page at a time. */
        get: operations["get_events"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/groups": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["list_admin_groups"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/groups/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get_admin_group"];
        put?: never;
        post?: never;
        delete: operations["delete_admin_group"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/groups/{id}/members": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** The owner first, then admins, moderators and members, each by name. */
        get: operations["get_group_members"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/groups/{id}/ban": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Only superadmins can open a banned group; its invites admit nobody. */
        post: operations["ban_group"];
        delete: operations["unban_group"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/users": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["list_admin_users"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/users/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get_admin_user"];
        put?: never;
        post?: never;
        delete: operations["delete_admin_user"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/users/{id}/groups": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get_user_memberships"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/users/{id}/groups/{group_id}/role": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        /** Picking "owner" hands the group over; the previous owner stays as admin. */
        patch: operations["change_membership_role"];
        trace?: never;
    };
    "/admin/users/{id}/ban": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Ends every session of the user at once. */
        post: operations["ban_user"];
        delete: operations["unban_user"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/users/{id}/mfa": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete: operations["reset_user_mfa"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/users/{id}/sessions": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["list_user_sessions"];
        put?: never;
        post?: never;
        /**
         * Ends every session and browser sign-in of the user, AI assistants
         *     included, without banning them. Superadmins are refused.
         */
        delete: operations["sign_out_user"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/users/{id}/sessions/{session_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /** Superadmins' sessions are refused; they end their own. */
        delete: operations["sign_out_user_session"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/reports": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * The reports of one status, from members, automatic screening or both:
         *     open ones oldest first, decided ones latest decision first.
         */
        get: operations["get_reports"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/reports/{id}/decision": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Decides a report, together with every other open report about the same
         *     content.
         */
        post: operations["decide_report"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/security/anomalies": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Failed sign-ins of the range: totals, the networks they came from and the
         *     accounts they were aimed at.
         */
        get: operations["get_security_anomalies"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/network-blocks": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** The networks blocked from signing in and up now, newest first. */
        get: operations["list_network_blocks"];
        put?: never;
        /** Blocks a network from signing in and up, or renews its block. */
        post: operations["block_network"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/network-blocks/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete: operations["unblock_network"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/system-announcements": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Running and scheduled announcements, latest start first. */
        get: operations["list_admin_system_announcements"];
        put?: never;
        post: operations["create_system_announcement"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/system-announcements/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Only scheduled announcements can be changed. */
        put: operations["update_system_announcement"];
        post?: never;
        delete: operations["delete_system_announcement"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/access-controls": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get_access_controls"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch: operations["update_access_controls"];
        trace?: never;
    };
    "/groups/{group_id}/items/uploads": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Stores a file for a task or note; it is attached by sending its id along
         *     with the task or note or to its attachments.
         */
        post: operations["upload_attachment"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/groups/{group_id}/uploads/draft": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Stores a selection of files for a task or note and drafts it from them,
         *     for the member to check before creating it.
         */
        post: operations["draft_upload"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/groups/{group_id}/uploads/avatar": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Stores a new picture for an existing group, whose settings decide whether
         *     it is screened; it is set by sending its id along with the group's settings.
         */
        post: operations["replace_group_avatar"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/groups/{group_id}/items/uploads/{id}/revert-rotation": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Restores an auto-rotated attachment image to the orientation it was
         *     uploaded in.
         */
        post: operations["revert_attachment_rotation"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/groups/{group_id}/items/{id}/solution": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Streams and stores a shared AI solution for a solvable assignment as NDJSON,
         *     or immediately returns the existing solution if one was already generated.
         */
        post: operations["generate_item_solution"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/groups/{group_id}/admin/schedule/import-image": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Reads a photo or screenshot of a timetable with `gemini-helium` at low
         *     thinking, automatically sets up missing subjects and courses (when the
         *     caller has permission), infers times/breaks/slots when decipherable, and
         *     returns the full schedule ready for review or saving.
         */
        post: operations["import_schedule_image"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/uploads/group-avatar": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * A new group's picture is uploaded before the group exists, so it needs no
         *     group membership.
         */
        post: operations["upload_group_avatar"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/uploads/user-avatar": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Stores a picture for the caller; it is set by sending its id along with
         *     their profile.
         */
        post: operations["upload_user_avatar"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/uploads/limits": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["upload_limits"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/events": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * The signed-in user's live updates, one JSON event per line. The stream
         *     ends when the access token expires; the app then reconnects with a fresh
         *     one.
         */
        get: operations["events"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/events/public": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * The live updates anyone may receive, signed in or not: shutdown and
         *     paused sign-ups. Clients without a session listen here instead.
         */
        get: operations["public_events"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/invites/{token}/events": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Tells whoever holds an invite link when its preview changes or the link
         *     stops opening, signed in or not. The stream ends with the link.
         */
        get: operations["invite_events"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/shares/{token}/events": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Tells whoever holds a share link when the task or note behind it changes
         *     or the link stops opening, signed in or not. The stream ends with the link.
         */
        get: operations["share_events"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/join-requests/{token}/events": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Tells whoever asked to join when a member allowed it, signed in or not.
         *     The stream ends with the request.
         */
        get: operations["join_request_events"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/system/status": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Liveness check for the deployment. */
        get: operations["health"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
}
export type webhooks = Record<string, never>;
export interface components {
    schemas: {
        /**
         * @description The two weeks some schools alternate between.
         * @enum {string}
         */
        AbWeek: "A" | "B";
        /** @description A week known to be an A or a B week, from which on the two alternate. */
        AbWeekStart: {
            from: components["schemas"]["WeekStart"];
            week: components["schemas"]["AbWeek"];
        };
        /**
         * @description How a group's A and B weeks alternate: from each entry on until the next
         *     one, in order, and back from the first. There is always at least one.
         */
        AbWeeks: components["schemas"]["AbWeekStart"][];
        AcceptJoinRequestDto: {
            secret?: string | null;
        };
        /** @description What the sign-in and sign-up pages need to know before anyone signs in. */
        AccessStatusDto: {
            registrationOpen: boolean;
            shutdown: boolean;
        };
        /**
         * @description What the app hands over to the authorization server. Each is a page there
         *     that takes whatever the user enters for it.
         * @enum {string}
         */
        AccountAction: "confirm" | "password" | "email" | "two-factor" | "recovery-codes" | "passkey" | "google" | "apple";
        /** @description The page that takes the action; it works once, for a few minutes. */
        AccountActionLinkDto: {
            url: string;
        };
        /**
         * @description Every account, superadmins included, by when it last opened the app. The
         *     parts are disjoint: an account counts only in the most recent window it
         *     was active in, so they add up to the total.
         */
        AccountActivityDto: {
            /** Format: int64 */
            lastDay: number;
            /**
             * Format: int64
             * @description Active in the last 7 days, but not in the last 24 hours.
             */
            lastWeek: number;
            /**
             * Format: int64
             * @description Active in the last 4 weeks, but not in the last 7 days.
             */
            lastFourWeeks: number;
            /**
             * Format: int64
             * @description Not active in the last 4 weeks, or never.
             */
            inactive: number;
        };
        /**
         * @description How every account, superadmins included, is secured and signs in. Each
         *     breakdown splits all accounts into disjoint parts that add up to the total.
         */
        AccountSecurityDto: {
            secondFactor: components["schemas"]["SecondFactorBreakdown"];
            google: components["schemas"]["GoogleBreakdown"];
        };
        /** @description How an account signs in, for superadmins helping its owner. */
        AccountSignInDto: {
            hasPassword: boolean;
            /** @description The linked providers, such as `google` or `apple`. */
            providers: string[];
            /** Format: int64 */
            passkeyCount: number;
            mfaEnabled: boolean;
            /**
             * Format: int64
             * @description Recovery codes not used yet.
             */
            recoveryCodesLeft: number;
            /**
             * Format: date-time
             * @description Until when password, second factor or reauthentication are locked,
             *     the latest of the locks that hold now.
             */
            lockedUntil?: string | null;
            /**
             * Format: int64
             * @description Connected AI assistants.
             */
            assistantCount: number;
        };
        /**
         * @description A part of the recipient's own account.
         * @enum {string}
         */
        AccountTopic: "groups" | "profile" | "security";
        AddAttachmentDto: {
            /** Format: uuid */
            assetId: string;
        };
        AddNoteAttachmentDto: {
            /** Format: uuid */
            assetId: string;
        };
        /** @description The access controls as superadmins manage them. */
        AdminAccessControlsDto: {
            registrationPaused: boolean;
            shutdown: boolean;
            /**
             * @description The oldest iOS app version served; `null` serves every version.
             * @example 2026.1201.0
             */
            minIosVersion?: string | null;
            /**
             * @description The oldest Android app version served; `null` serves every version.
             * @example 2026.1201.0
             */
            minAndroidVersion?: string | null;
            /**
             * @description The newest app version this API was built with: no minimum can be
             *     newer.
             * @example 2026.1219.1
             */
            newestAppVersion?: string | null;
        };
        AdminGroupDto: {
            /** Format: uuid */
            id: string;
            name: string;
            avatarUrl?: string | null;
            groupType: components["schemas"]["GroupType"];
            /** Format: uuid */
            ownerId: string;
            ownerEmail: string;
            /** Format: date-time */
            createdAt: string;
            /**
             * Format: date-time
             * @description Set while the group is banned.
             */
            bannedAt?: string | null;
            /** Format: int64 */
            memberCount: number;
            /** Format: int64 */
            itemCount: number;
            /** Format: int64 */
            noteCount: number;
        };
        /** @description A member of a group as superadmins see them. */
        AdminMemberDto: {
            /** Format: uuid */
            userId: string;
            email: string;
            username: string;
            role: components["schemas"]["MemberRole"];
            /** Format: date-time */
            joinedAt: string;
            /** @description Promoting a muted member lifts the mute. */
            muted: boolean;
            /**
             * Format: date-time
             * @description Set while the account is banned from the platform.
             */
            bannedAt?: string | null;
            /** Format: date-time */
            lastActiveAt?: string | null;
            assignableRoles: components["schemas"]["MemberRole"][];
        };
        /**
         * @description An announcement as superadmins manage it. Ended ones are never listed:
         *     they are gone for everyone, and the cleanup deletes them.
         */
        AdminSystemAnnouncementDto: {
            /** Format: uuid */
            id: string;
            content: string;
            important: boolean;
            status: components["schemas"]["SystemAnnouncementStatus"];
            /** Format: date-time */
            startsAt: string;
            /** Format: date-time */
            endsAt?: string | null;
            authorEmail?: string | null;
            /** Format: int64 */
            readCount: number;
        };
        /**
         * @description A part of the superadmin area.
         * @enum {string}
         */
        AdminTopic: "reports" | "users" | "groups" | "networkBlocks";
        AdminUserDetailsDto: components["schemas"]["AdminUserDto"] & {
            avatarUrl?: string | null;
            /** Format: date-time */
            lastLoginAt?: string | null;
            /**
             * Format: int64
             * @description Pieces of the user's content with an upheld report.
             */
            upheldReportCount: number;
            signIn?: components["schemas"]["AccountSignInDto"] | null;
        };
        AdminUserDto: {
            /** Format: uuid */
            id: string;
            email: string;
            username: string;
            isSuperadmin: boolean;
            /**
             * Format: date-time
             * @description Set while the account is banned.
             */
            bannedAt?: string | null;
            /** Format: date-time */
            createdAt: string;
            /**
             * Format: date-time
             * @description The latest sign-in or use of the app.
             */
            lastActiveAt?: string | null;
            /** Format: int64 */
            groupCount: number;
        };
        /**
         * @description A part of one account in the superadmin area.
         * @enum {string}
         */
        AdminUserTopic: "sessions";
        /** @description An announcement as one member sees it. */
        AnnouncementDto: {
            /** Format: uuid */
            id: string;
            content: string;
            important: boolean;
            /** Format: uuid */
            createdBy?: string | null;
            /** Format: date-time */
            createdAt: string;
            read: boolean;
        };
        /**
         * @description What could be done with an announcement before it is published. At most one
         *     of the suggestions is made at a time.
         */
        AnnouncementSuggestionDto: {
            /** @description Whether the announcement sounds urgent enough to mark as important. */
            suggestImportant: boolean;
            scheduleChanges?: components["schemas"]["SuggestedScheduleChangesDto"] | null;
            /**
             * @description Whether there are `scheduleChanges` that make the announcement
             *     unnecessary. Native apps from before the changes themselves were
             *     suggested open the schedule then; drop it once no served version
             *     predates `scheduleChanges`.
             */
            suggestScheduleChange: boolean;
        };
        AnnouncementSuggestionRequestDto: {
            content: string;
            important?: boolean;
        };
        AnswerHomeworkQuestionDto: {
            /** Format: uuid */
            lessonId: string;
            /** Format: date */
            lessonDate: string;
            answer: components["schemas"]["HomeworkAnswer"];
        };
        /** @enum {string} */
        AppPlatform: "ios" | "android";
        /**
         * @description When checked tasks leave the list for the archive. The task list query
         *     reads the stored names, so they must not change.
         * @enum {string}
         */
        ArchiveCheckedTasks: "always" | "afterDueDate" | "never";
        AttachmentDto: components["schemas"]["FileDto"] & {
            /** Format: uuid */
            id: string;
            /**
             * Format: uuid
             * @description Recorded by the server; lets the uploader remove their file again from
             *     a task they do not own.
             */
            createdBy?: string | null;
            /** @description The uploader's name, the same in every group. */
            createdByName?: string | null;
            /** @description Only for superadmins, who need it to follow up on reports. */
            createdByEmail?: string | null;
            /** Format: date-time */
            createdAt: string;
        };
        /**
         * @description How many files a task may hold. The per-uploader share keeps a single
         *     member from filling the whole task, so others can still add theirs.
         */
        AttachmentQuota: {
            perUploader: number;
            total: number;
        };
        /**
         * @description The superadmin page that shows more about something that needs attention.
         * @enum {string}
         */
        AttentionArea: "access" | "security" | "server" | "databases" | "jobs" | "emails" | "reports";
        /** @description Something a superadmin should look at, in words the alerts use as well. */
        AttentionItemDto: {
            concern: components["schemas"]["Concern"];
            area: components["schemas"]["AttentionArea"];
            title: string;
            detail?: string | null;
            /** @description Something is wrong, rather than work that waits. */
            urgent: boolean;
        };
        /**
         * @description Where the author of reported content stands, so only an author who can
         *     still be banned is offered for it.
         * @enum {string}
         */
        AuthorStanding: "unknown" | "member" | "banned" | "superadmin";
        /**
         * @description A picture for a group or a user that is not set yet. Its `id` is what the
         *     uploader sends to set it.
         */
        AvatarUploadDto: {
            /** Format: uuid */
            id: string;
            url: string;
        };
        /**
         * @description A scheduled background job (a pg_cron cleanup, the asset sweep or the backup) with the
         *     rows it should already have removed. Anything above zero means it is not running.
         */
        BackgroundJobDto: {
            /** @description The name it is scheduled under. */
            job: string;
            label: string;
            /** @description What it does, and when what it handles is due. */
            rule?: string | null;
            /** Format: int64 */
            overdueCount: number;
        };
        BannedMemberDto: {
            /** Format: uuid */
            userId: string;
            name: string;
            /**
             * @description The name under the field native apps read before names could be
             *     changed; drop it once no served version predates that.
             */
            generatedName: string;
            avatarUrl?: string | null;
            /** Format: date-time */
            bannedAt: string;
        };
        /**
         * Format: binary
         * @description The bytes of one file in a multipart form.
         */
        BinaryFile: Blob;
        /**
         * @description How long a network stays blocked.
         * @enum {string}
         */
        BlockDuration: "hour" | "day" | "week" | "month" | "permanent";
        BlockNetworkDto: {
            /** @description An address or a network in CIDR notation, such as `203.0.113.0/24`. */
            network: string;
            duration: components["schemas"]["BlockDuration"];
        };
        /** @enum {string} */
        BrowserKind: "chrome" | "safari" | "firefox" | "edge" | "samsung_internet" | "opera" | "other";
        BrowserOpens: {
            browser: components["schemas"]["BrowserKind"];
            /** Format: int64 */
            opens: number;
        };
        /** @description The member's calendar feed of the schedule. */
        CalendarFeedDto: {
            /**
             * @description The address calendar apps subscribe to; none until the member asks
             *     for one.
             */
            url?: string | null;
        };
        ChangeMemberRoleDto: {
            role: components["schemas"]["Role"];
        };
        ChangeMembershipRoleDto: {
            role: components["schemas"]["MemberRole"];
        };
        /** @enum {string} */
        ClientPlatform: "web" | "ios" | "android";
        /**
         * @description App opens of the last 28 days by what they came from, every kind listed
         *     with zero where it had none.
         */
        ClientStatsDto: {
            devices: components["schemas"]["DeviceOpens"][];
            browsers: components["schemas"]["BrowserOpens"][];
            platforms: components["schemas"]["PlatformOpens"][];
        };
        /**
         * @description What exactly needs attention. Each is there once at most.
         * @enum {string}
         */
        Concern: "shutdown" | "registrationPaused" | "attack" | "stolenSessions" | "serverLoad" | "cpu" | "memory" | "disk" | "appBackup" | "appConnections" | "appPool" | "appCacheHits" | "authBackup" | "authConnections" | "authPool" | "authCacheHits" | "jobs" | "emailsMonth" | "emailsDay" | "reports" | "accessUnread" | "securityUnread" | "serverUnread" | "databasesUnread" | "jobsUnread" | "emailsUnread" | "reportsUnread";
        /** @description An AI assistant connected to the account. */
        ConnectedAgentDto: {
            clientId: string;
            name: string;
            /** @description Where its connection goes, as the consent page showed it. */
            redirectHost: string;
            /** @description It may change things, not only read them. */
            mayWrite: boolean;
            /** Format: date-time */
            connectedAt: string;
            /** Format: date-time */
            lastUsedAt: string;
            /**
             * Format: uuid
             * @description The session it acts in, the `sid` of its tokens.
             */
            sessionId: string;
        };
        ConnectedAgentListDto: {
            agents: components["schemas"]["ConnectedAgentDto"][];
        };
        ConnectionPoolDto: {
            /**
             * Format: u-int32
             * @description Open connections, idle ones included.
             */
            size: number;
            /** Format: u-int32 */
            idle: number;
            /** Format: u-int32 */
            max: number;
        };
        ConversionDto: {
            /** @enum {string} */
            status: "pending";
        } | {
            pdf: components["schemas"]["PdfDto"];
            /** @enum {string} */
            status: "ready";
        } | {
            /** @enum {string} */
            status: "failed";
        };
        CourseDto: {
            /** Format: uuid */
            id: string;
            name: string;
            courseType?: components["schemas"]["CourseType"] | null;
        };
        /**
         * @description What the two levels of the courses that lead to the Abitur are called.
         * @enum {string}
         */
        CourseLevels: "kurs" | "fach" | "anforderungsniveau";
        /** @description What the kinds of courses are called that lead to the Abitur. */
        CourseNames: {
            levels: components["schemas"]["CourseLevels"];
            /**
             * @description Whether what is beside the two levels is a Zusatzkurs (ZK). Elsewhere
             *     such courses have no name in common.
             */
            hasZusatzkurse: boolean;
        };
        /** @description A course the user takes, with the subject it belongs to. */
        CourseSelectionDto: {
            /** Format: uuid */
            subjectId: string;
            /** Format: uuid */
            courseId: string;
        };
        /**
         * @description Where the caller stands with picking their courses in a group.
         * @enum {string}
         */
        CourseSetup: "done" | "pending" | "not_needed";
        /**
         * @description The level of an Abitur course; regular groups have none.
         * @enum {string}
         */
        CourseType: "gk" | "lk" | "zk";
        CreateAnnouncementDto: {
            content: string;
            important?: boolean;
        };
        CreateCourseDto: {
            name: string;
            courseType?: components["schemas"]["CourseType"] | null;
        };
        CreateGroupDto: {
            groupName: string;
            /**
             * Format: uuid
             * @description An upload from `/uploads/group-avatar`.
             */
            avatarId?: string | null;
            groupType?: components["schemas"]["GroupType"];
            daltonEnabled?: boolean;
            holidayRegion?: components["schemas"]["HolidayRegionDto"] | null;
            /**
             * @description Whether to limit how many written exams a student has on one day. Left
             *     out, the school law of the group's region decides, now and later.
             */
            limitsExams?: boolean | null;
        };
        CreateItemDto: {
            category: components["schemas"]["ItemCategory"];
            type?: components["schemas"]["ItemType"] | null;
            title: string;
            subject: components["schemas"]["ItemSubjectDto"];
            description?: string | null;
            /** @description Uploads of the creator to attach, in display order. */
            attachmentIds?: string[];
            /** Format: date-time */
            dueDate: string;
            dueTime?: components["schemas"]["DueTimeDto"] | null;
            individualDates?: components["schemas"]["IndividualDatesDto"] | null;
            /** Format: int16 */
            lengthMins?: number | null;
            /**
             * @description Only the creator sees the task. It can't bother anyone then, so neither
             *     a duplicate nor another exam stands in its way.
             */
            private?: boolean;
            /** @description Creates the task even though one for the same subject and day exists. */
            confirmDuplicate?: boolean;
            /**
             * @description Creates the written exam even though the same students could then have
             *     more of them on the day than the group allows.
             */
            confirmExamConflict?: boolean;
        };
        CreateJoinRequestDto: {
            /** @description 12 letters and digits the app made up for the link. */
            token: string;
            /**
             * @description As many more that stay on the device. They prove later on that whoever
             *     joins is the one who asked.
             */
            secret: string;
            /** @description The share link that showed them the group. */
            shareToken: string;
            language: components["schemas"]["Locale"];
        };
        CreateNoteDto: {
            title: string;
            subject: components["schemas"]["ItemSubjectDto"];
            content?: string | null;
            lesson?: components["schemas"]["NoteLessonDto"] | null;
            /** @description Uploads of the creator to attach, in display order. */
            attachmentIds?: string[];
        };
        CreateShareDto: {
            /** @description 12 letters and digits the app made up for the link. */
            token: string;
        };
        CreateSubjectDto: {
            name: string;
            category?: components["schemas"]["SubjectCategory"] | null;
            isDalton?: boolean;
        };
        /** @description The answer to creating something, which the client refers to it by. */
        CreatedDto: {
            /** Format: uuid */
            id: string;
        };
        CurrentUserDto: {
            /** Format: uuid */
            id: string;
            email: string;
            /** @description `superadmin` or `user`; group roles come with each group. */
            role: components["schemas"]["Role"];
            /** @description The courses the user takes, in every group. */
            courses: components["schemas"]["CourseSelectionDto"][];
            mfaEnabled: boolean;
            /** @description Google-only accounts have no password until they set one. */
            hasPassword: boolean;
            preferences: components["schemas"]["PreferencesDto"];
            /** @description What others see the user as, the same in every group. */
            username: string;
            avatarUrl?: string | null;
        };
        DailyActivityDto: {
            /** Format: date */
            day: string;
            /** Format: int64 */
            newUsers: number;
            /** Format: int64 */
            newGroups: number;
            /** Format: int64 */
            newItems: number;
            /** Format: int64 */
            appOpens: number;
            /** Format: int64 */
            activeUsers: number;
            /** Format: int64 */
            signIns: number;
            /** Format: int64 */
            failedSignIns: number;
        };
        DailyEmailQuotaDto: {
            /** Format: u-int32 */
            used: number;
            /** Format: u-int32 */
            limit: number;
        };
        DailyEmailsDto: {
            /** Format: date */
            day: string;
            /** Format: u-int64 */
            sent: number;
            /**
             * Format: u-int64
             * @description Bounced, or refused before delivery was tried.
             */
            undelivered: number;
        };
        /**
         * Format: binary
         * @description The ZIP the export downloads as.
         */
        DataArchive: Blob;
        DatabaseBackupDto: {
            /**
             * Format: int64
             * @description The encrypted dump's size.
             */
            sizeBytes: number;
            /** Format: date-time */
            completedAt: string;
        };
        /** @description A database's size, load and backups, for the superadmins' database page. */
        DatabaseStatsDto: {
            /** Format: int64 */
            sizeBytes: number;
            /**
             * Format: int64
             * @description How much the tables grew over the last seven days, by their daily
             *     record; unset until a week is recorded.
             */
            growthBytes?: number | null;
            /**
             * Format: int64
             * @description Client connections to the database server, of every database on it.
             */
            connections: number;
            /** Format: int64 */
            maxConnections: number;
            /** @description The service's own connections to the database. */
            pool: components["schemas"]["ConnectionPoolDto"];
            /**
             * Format: double
             * @description The share of reads served from memory since the statistics were reset.
             */
            cacheHitRatio?: number | null;
            /** @description The largest tables, largest first. */
            tables: components["schemas"]["TableStatsDto"][];
            /**
             * @description The queries the most time went into, most first; unset while
             *     `pg_stat_statements` is not loaded.
             */
            slowQueries?: components["schemas"]["SlowQueryDto"][] | null;
            latestBackup?: components["schemas"]["DatabaseBackupDto"] | null;
        };
        /** @description The API's database and the authorization server's. */
        DatabasesDto: {
            app: components["schemas"]["DatabaseStatsDto"];
            auth: components["schemas"]["DatabaseStatsDto"];
        };
        /** @description A day or run of days off the group added, both dates included. */
        DayOffDto: {
            /** Format: uuid */
            id: string;
            name: string;
            /** Format: date */
            startDate: string;
            /** Format: date */
            endDate: string;
        };
        /** @description What a group's days off are made of, from today to the end of next year. */
        DaysOffDto: {
            added: components["schemas"]["DayOffDto"][];
            /** @description Every holiday of the group's region, those it turned off included. */
            holidays: components["schemas"]["RegionHolidayDto"][];
        };
        /**
         * @description The holiday region inferred from the caller's location; `None` when
         *     GeoIP is unavailable or the country is not in OpenHolidays.
         */
        DetectedHolidayRegionDto: {
            region?: components["schemas"]["HolidayRegionDto"] | null;
        };
        /**
         * @description Which parts of the daily schedule layout were deciphered from the uploaded
         *     image rather than falling back to defaults or existing settings.
         */
        DetectedScheduleConfigDto: {
            startTime: boolean;
            lessonDurationMins: boolean;
            totalSlots: boolean;
            breaks: boolean;
        };
        /** @enum {string} */
        DeviceKind: "phone" | "tablet" | "desktop";
        DeviceOpens: {
            device: components["schemas"]["DeviceKind"];
            /** Format: int64 */
            opens: number;
        };
        /** @description The file system the server runs on. */
        DiskUsageDto: {
            /** Format: int64 */
            usedBytes: number;
            /**
             * Format: int64
             * @description Without what is reserved for the system, so `used_bytes` of it is the
             *     share `df` shows.
             */
            totalBytes: number;
        };
        /**
         * @description Hints a user can hide for good. Each page keeps its own entry, so hiding a
         *     hint on one page leaves it in place on the others.
         * @enum {string}
         */
        DismissibleNotice: "personalizedTasks" | "personalizedSchedule" | "personalizedNotes";
        DocumentDto: {
            format: components["schemas"]["OfficeFormat"];
            downloadUrl: string;
            /**
             * @description The first page of the converted PDF, or until then the preview image
             *     the document carries, if any.
             */
            previewUrl?: string | null;
            conversion: components["schemas"]["ConversionDto"];
        };
        /**
         * @description One selection of related files to read together, sent as a multipart
         *     form.
         */
        DraftUploadForm: {
            /** @description One field per file, at most 12. */
            file: components["schemas"]["BinaryFile"][];
            /**
             * Format: date
             * @description Today's school day in the group's time zone, for relative dates.
             */
            today: string;
            kind: components["schemas"]["FileDraftKind"];
        };
        /** @description When on its day a task is due. */
        DueTimeDto: {
            /** @enum {string} */
            kind: "lesson";
        } | {
            /** Format: int16 */
            slot: number;
            /** @enum {string} */
            kind: "period";
        } | {
            /** Format: int16 */
            minutes: number;
            /** @enum {string} */
            kind: "time";
        };
        EditorNoteDto: {
            editorNote: string;
        };
        /**
         * @description The emails Resend sent per day and how many of them failed to arrive, over
         *     the same days as the daily activity.
         */
        EmailActivityDto: {
            days: components["schemas"]["DailyEmailsDto"][];
        };
        /** @description Emails used in the current billing month, and today, of the Resend plan. */
        EmailQuotaDto: {
            /** Format: u-int32 */
            used: number;
            /**
             * Format: u-int32
             * @description Absent on plans without a monthly limit.
             */
            limit?: number | null;
            resetsAt: string;
            daily?: components["schemas"]["DailyEmailQuotaDto"] | null;
        };
        EmptyResult: Record<string, never>;
        /**
         * @description The body of every error response. `error` is English and meant for
         *     debugging; clients explain a failure by its `code`.
         */
        ErrorBody: {
            error: string;
            code?: components["schemas"]["ErrorCode"] | null;
            /**
             * Format: int64
             * @description Seconds until a refused action may be tried again.
             */
            retryAfter?: number | null;
            /**
             * Format: uuid
             * @description The group a ban or mute applies to, so a client with several groups
             *     open knows which one is affected.
             */
            groupId?: string | null;
            /** Format: u-int64 */
            maxBytes?: number | null;
            /** @description The fields that failed validation. */
            fields?: string[] | null;
            duplicate?: components["schemas"]["ItemDto"] | null;
            conflict?: components["schemas"]["ItemDto"] | null;
            /**
             * @description The written exams besides `conflict`, where the group allows several
             *     a day.
             */
            otherConflicts?: components["schemas"]["ItemDto"][] | null;
            current?: components["schemas"]["ItemDto"] | null;
        };
        /**
         * @description Every reason a client may tell apart and act on.
         * @enum {string}
         */
        ErrorCode: "AUTH_REQUIRED" | "MFA_CHALLENGE_EXPIRED" | "LOGIN_LOCKED" | "MFA_LOCKED" | "EMAIL_CODE_THROTTLED" | "PASSKEY_CHALLENGE_EXPIRED" | "PASSKEY_UNKNOWN" | "PASSKEY_REJECTED" | "PASSKEY_REGISTRATION_REJECTED" | "PASSKEY_ALREADY_REGISTERED" | "PASSKEY_LIMIT_REACHED" | "INVALID_CREDENTIALS" | "ACCOUNT_SUSPENDED" | "INCORRECT_PASSWORD" | "EMAIL_ALREADY_REGISTERED" | "EMAIL_UNCHANGED" | "EMAIL_NOT_VERIFIED" | "SECOND_FACTOR_REQUIRED" | "INVALID_SECOND_FACTOR" | "EMAIL_CODE_EXHAUSTED" | "LAST_SIGN_IN_METHOD" | "OWNS_GROUP" | "REAUTH_REQUIRED" | "REAUTH_LOCKED" | "ACCOUNT_ACTION_EXPIRED" | "REGISTRATION_PAUSED" | "SHUTDOWN" | "INVALID_INVITE" | "BANNED_FROM_GROUP" | "GROUP_BANNED" | "MUTED_IN_GROUP" | "FILE_TOO_LARGE" | "UNSUPPORTED_FILE" | "MEDIA_BLOCKED" | "UPLOAD_UNAVAILABLE" | "UPLOAD_QUOTA_EXCEEDED" | "DUPLICATE_ITEM" | "EXAM_CONFLICT" | "EDIT_CONFLICT" | "NAME_TAKEN" | "RATE_LIMITED" | "RESEND_NOT_CONFIGURED" | "RESEND_KEY_REJECTED" | "RESEND_UNREACHABLE" | "HETZNER_TOKEN_REJECTED" | "HETZNER_SERVER_NOT_FOUND" | "HETZNER_UNREACHABLE" | "HOLIDAYS_UNREACHABLE" | "GEMINI_NOT_CONFIGURED" | "GEMINI_UNREACHABLE" | "CLIENT_OUTDATED" | "NETWORK_BLOCKED" | "OWN_NETWORK" | "AI_PROCESSING_NOT_ALLOWED";
        /**
         * @description What changed. Events carry no content: a client reloads what shows the
         *     change through the regular endpoints, which authorize every read, so an
         *     event can never reveal more than its recipient may see anyway.
         */
        Event: {
            /** Format: uuid */
            groupId: string;
            topic: components["schemas"]["GroupTopic"];
            /** @enum {string} */
            scope: "group";
        } | {
            topic: components["schemas"]["AccountTopic"];
            /** @enum {string} */
            scope: "account";
        } | {
            topic: components["schemas"]["PlatformTopic"];
            /** @enum {string} */
            scope: "platform";
        } | {
            topic: components["schemas"]["AdminTopic"];
            /** @enum {string} */
            scope: "admin";
        } | {
            /** Format: uuid */
            userId: string;
            topic: components["schemas"]["AdminUserTopic"];
            /** @enum {string} */
            scope: "adminUser";
        } | {
            /** @enum {string} */
            scope: "invite";
        } | {
            /** @enum {string} */
            scope: "resync";
        };
        /**
         * @description An entry of either log with the names of the accounts and group it refers
         *     to, as far as they still exist: security events outlive them.
         */
        EventLogEntryDto: {
            /** Format: uuid */
            id: string;
            source: components["schemas"]["EventSource"];
            type: string;
            outcome?: components["schemas"]["Outcome"] | null;
            /** Format: uuid */
            userId?: string | null;
            userEmail?: string | null;
            /** Format: uuid */
            actorId?: string | null;
            actorEmail?: string | null;
            /** Format: uuid */
            groupId?: string | null;
            groupName?: string | null;
            ipAddress?: string | null;
            userAgent?: string | null;
            metadata: {
                [key: string]: unknown;
            };
            /** Format: date-time */
            createdAt: string;
        };
        EventLogPage: {
            items: components["schemas"]["EventLogEntryDto"][];
            /** @description Absent once the log is exhausted. */
            nextCursor?: string | null;
            /**
             * Format: int64
             * @description How many entries match in all, counted for the first page only, so
             *     scrolling further costs no count of the whole log.
             */
            total?: number | null;
        };
        /**
         * @description Which log an entry comes from: the security audit log or the activity log.
         * @enum {string}
         */
        EventSource: "security" | "activity";
        /**
         * @description The most written exams a student may write on one day; `None` where no law
         *     limits them.
         */
        ExamsPerDay: {
            /**
             * Format: int16
             * @description For a single class, whatever its grade.
             */
            regular?: number | null;
            /**
             * Format: int16
             * @description For a year of the upper school that leads to the Abitur.
             */
            abitur?: number | null;
        };
        FileContentDto: (components["schemas"]["ImageDto"] & {
            /** @enum {string} */
            kind: "image";
        }) | (components["schemas"]["PdfDto"] & {
            /** @enum {string} */
            kind: "pdf";
        }) | (components["schemas"]["DocumentDto"] & {
            /** @enum {string} */
            kind: "document";
        });
        /** @description Suggestions for review. The uploaded files supply all the content. */
        FileDraftDto: {
            kind: components["schemas"]["FileDraftKind"];
            title: string;
            /** Format: uuid */
            subjectId?: string | null;
            /** Format: uuid */
            courseId?: string | null;
            type?: components["schemas"]["ItemType"] | null;
            /** Format: date */
            dueDate?: string | null;
            dueTime?: components["schemas"]["DueTimeDto"] | null;
            individualDates?: components["schemas"]["IndividualDatesDto"] | null;
            /** Format: int16 */
            lengthMins?: number | null;
        };
        /** @enum {string} */
        FileDraftKind: "note" | "assignment" | "exam";
        /** @description The stored files of a selection and what they were read as. */
        FileDraftUploadDto: {
            /** @description In the order they were sent, pictures turned upright. */
            files: components["schemas"]["UploadDto"][];
            draft?: components["schemas"]["FileDraftDto"] | null;
        };
        /**
         * @description A stored file with the URLs clients load it from. The URLs are signed and
         *     stay valid as long as the file exists.
         */
        FileDto: components["schemas"]["FileContentDto"] & {
            /** @description The name it was uploaded under, if the client sent a usable one. */
            name?: string | null;
        };
        /** @description Whether a lesson gave homework, where the group's answers make it clear. */
        GivenHomeworkDto: {
            /** Format: uuid */
            lessonId: string;
            /** Format: date */
            lessonDate: string;
            gaveHomework: boolean;
        };
        GoogleBreakdown: {
            /** Format: int64 */
            notLinked: number;
            /**
             * Format: int64
             * @description Google linked next to a password.
             */
            linked: number;
            /**
             * Format: int64
             * @description No password: the account signs in with Google or a passkey only.
             */
            googleOnly: number;
        };
        /**
         * @description An invite as moderators review it. The token is only handed out while the
         *     invite can still be used. One for several people says how many joined with
         *     it, but not who.
         */
        GroupInviteDto: {
            /** Format: uuid */
            id: string;
            token?: string | null;
            /** Format: uuid */
            createdBy?: string | null;
            createdByName?: string | null;
            createdByAvatarUrl?: string | null;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            expiresAt: string;
            /**
             * Format: int32
             * @description How many people may join with it: one, unless it is the group's shared
             *     invite.
             */
            maxUses: number;
            /** Format: int32 */
            useCount: number;
            /**
             * Format: date-time
             * @description When the last person it admits joined.
             */
            usedAt?: string | null;
            /** Format: uuid */
            usedBy?: string | null;
            usedByName?: string | null;
            /** Format: date-time */
            revokedAt?: string | null;
            /** Format: uuid */
            revokedBy?: string | null;
            revokedByName?: string | null;
        };
        GroupMemberDto: {
            /** Format: uuid */
            userId: string;
            name: string;
            /**
             * @description The name under the field native apps read before names could be
             *     changed; drop it once no served version predates that.
             */
            generatedName: string;
            avatarUrl?: string | null;
            role: components["schemas"]["MemberRole"];
            /** Format: date-time */
            joinedAt: string;
            /** @description What the requesting user may change this member's role to. */
            assignableRoles: components["schemas"]["MemberRole"][];
            /** @description Whether the requesting user may remove this member. */
            canRemove: boolean;
            /**
             * @description Left out unless the requesting user may mute this member: a mute is
             *     between the member and the group's moderators.
             */
            muted?: boolean | null;
            /** @description Whether the requesting user may mute or unmute this member. */
            canMute: boolean;
        };
        /** @description The lowest role each permission requires. */
        GroupPermissions: {
            edit_group_profile: components["schemas"]["Role"];
            edit_subjects_courses: components["schemas"]["Role"];
            edit_schedule: components["schemas"]["Role"];
            create_items: components["schemas"]["Role"];
            create_notes: components["schemas"]["Role"];
            manage_notes: components["schemas"]["Role"];
            manage_schedule_changes: components["schemas"]["Role"];
            manage_announcements: components["schemas"]["Role"];
            moderate_members: components["schemas"]["Role"];
            mute_members: components["schemas"]["Role"];
            edit_other_content: components["schemas"]["Role"];
            delete_other_content: components["schemas"]["Role"];
            invite_members: components["schemas"]["Role"];
            share_outside: components["schemas"]["Role"];
        };
        GroupStatusDto: {
            authenticated: boolean;
            groups: components["schemas"]["GroupSummaryDto"][];
            /**
             * Format: uuid
             * @description Where the app opens after sign-in; never used to scope a request.
             */
            landingGroupId?: string | null;
        };
        /**
         * @description A group as the client sees it, including what the caller may do in it, so
         *     the UI never has to re-derive permissions from the raw matrix.
         */
        GroupSummaryDto: {
            /** Format: uuid */
            id: string;
            name: string;
            /** Format: uuid */
            ownerId: string;
            role: components["schemas"]["Role"];
            /**
             * @description The times of today's timetable. Native apps from before a schedule had
             *     a history read them; the others take each day's from `TimetablesDto`.
             */
            scheduleConfig: components["schemas"]["ScheduleConfigDto"];
            /**
             * @description The weekdays the group has school on, from 1 for Monday to 7 for
             *     Sunday, in order: under today's timetable or one still to come.
             */
            schoolDays: components["schemas"]["SchoolDays"];
            avatarUrl?: string | null;
            /** @description Resolved against the defaults, so clients never need to know them. */
            permissions: components["schemas"]["GroupPermissions"];
            groupType: components["schemas"]["GroupType"];
            daltonEnabled: boolean;
            /**
             * @description Whether Google Gemini may process what members who allow it add. Without
             *     it, files are stored as they are and no AI feature works in the group.
             */
            aiProcessing: boolean;
            /** @description What the courses of an Abitur group are called where its school is. */
            courseNames: components["schemas"]["CourseNames"];
            /**
             * Format: int16
             * @description How many written exams a student has on one day at most, so that one
             *     more is asked about; `null` if the group doesn't limit them.
             */
            examLimit?: number | null;
            /** @description For how long the group keeps its tasks and schedule changes. */
            keptDays: components["schemas"]["KeptDays"];
            holidayRegion?: components["schemas"]["HolidayRegionDto"] | null;
            /**
             * @description IANA name of the zone where the group's days begin and end, such as when
             *     a checked task drops into the archive. Follows the holiday region.
             */
            timeZone: string;
            effectivePermissions: components["schemas"]["Permission"][];
            courseSetup: components["schemas"]["CourseSetup"];
            /** @description Whether this group's views show only the member's own courses. */
            personalized: boolean;
            /** @description A superadmin banned the group: only superadmins can still open it. */
            banned: boolean;
            /** @description The caller may read the group but not change anything in it. */
            muted: boolean;
            /** @description Whether the caller gets this group's notifications in the native apps. */
            notifications: boolean;
        };
        /**
         * @description A part of one group.
         * @enum {string}
         */
        GroupTopic: "tasks" | "notes" | "announcements" | "schedule" | "subjects" | "members" | "settings" | "taskMarks" | "taskCompletions" | "courses" | "suggestions" | "calendarFeed" | "shares";
        /**
         * @description How a group organises its subjects and its schedule.
         *
         *     A regular group is one class that attends every lesson together. An Abitur
         *     group is a whole year in which nearly every lesson belongs to a single
         *     course, so lessons are scheduled per course instead of per subject.
         * @enum {string}
         */
        GroupType: "regular" | "abitur";
        HealthDto: {
            status: string;
            /** Format: date-time */
            timestamp: string;
        };
        /** @description What a country's holidays can be narrowed down to; either may be empty. */
        HolidayAreasDto: {
            subdivisions: components["schemas"]["HolidaySubdivisionDto"][];
            groups: components["schemas"]["HolidayGroupDto"][];
        };
        HolidayCountryDto: {
            /** @description ISO 3166-1 alpha-2. */
            code: string;
            name: components["schemas"]["LocalizedNameDto"];
        };
        /**
         * @description A day or run of days the group has no school on, both dates included. It
         *     may begin in the year before the one asked for or end after it.
         */
        HolidayDto: {
            /**
             * @description A day off the group added is `school`: apps from before groups could
             *     add any know no other kind.
             */
            kind: components["schemas"]["HolidayKind"];
            /** Format: date */
            startDate: string;
            /** Format: date */
            endDate: string;
            name: components["schemas"]["LocalizedNameDto"];
            /** @description The group added the day off itself, rather than its region having it. */
            addedByGroup: boolean;
        };
        /**
         * @description Schools sharing holidays: a region's across subdivisions, such as a Dutch
         *     one, or those of one type within a subdivision.
         */
        HolidayGroupDto: {
            code: string;
            name: components["schemas"]["LocalizedNameDto"];
        };
        /** @enum {string} */
        HolidayKind: "public" | "school";
        /**
         * @description Where a group's school is. A country alone keeps only its nationwide
         *     holidays; a subdivision and a group, each from that country, narrow it down.
         */
        HolidayRegionDto: {
            country: string;
            subdivision?: string | null;
            group?: string | null;
        };
        /** @description A state, canton, district or town, with the places inside it. */
        HolidaySubdivisionDto: {
            code: string;
            name: components["schemas"]["LocalizedNameDto"];
            category?: components["schemas"]["LocalizedNameDto"] | null;
            /** @description The codes of the country's groups that have schools here. */
            groups: string[];
            children: components["schemas"]["HolidaySubdivisionDto"][];
        };
        HomePreferencesDto: {
            tagline?: boolean | null;
        };
        /**
         * @description `dismissed` hides the question without counting as an answer. The names
         *     are stored.
         * @enum {string}
         */
        HomeworkAnswer: "yes" | "no" | "dismissed";
        /** @description Asks whether a lesson the member had gave homework. */
        HomeworkQuestionDto: {
            /** Format: uuid */
            lessonId: string;
            /** Format: date */
            lessonDate: string;
            /** Format: uuid */
            subjectId: string;
            /** @description A `courses.subjects.*` key or the name the group owner typed. */
            subjectName: string;
            /** Format: uuid */
            courseId?: string | null;
            courseName?: string | null;
            /**
             * Format: date
             * @description The day the course meets next, which homework is usually due on;
             *     unknown when it does not meet within two weeks.
             */
            nextLessonDate?: string | null;
        };
        ImageDto: {
            url: string;
            previewUrl: string;
            /**
             * Format: int32
             * @description Missing only for images stored before sizes were recorded.
             */
            width?: number | null;
            /** Format: int32 */
            height?: number | null;
        };
        /**
         * @description One lesson extracted from an uploaded timetable image, ready to load into
         *     the schedule editor draft for review.
         */
        ImportedLessonDto: {
            /** Format: int32 */
            day: number;
            /** Format: int32 */
            slot: number;
            /** Format: int32 */
            duration: number;
            room?: string | null;
            /** Format: uuid */
            subjectId?: string | null;
            subjectName?: string | null;
            /** Format: uuid */
            courseId?: string | null;
            courseName?: string | null;
            isDalton: boolean;
            abWeek?: components["schemas"]["AbWeek"] | null;
        };
        ImportedScheduleDto: {
            lessons: components["schemas"]["ImportedLessonDto"][];
            /**
             * @description Resolved schedule configuration combining deciphered times, breaks, and
             *     period count with defaults (or the group's current settings) for
             *     anything not shown in the image.
             */
            scheduleConfig: components["schemas"]["ScheduleConfigDto"];
            detectedConfig: components["schemas"]["DetectedScheduleConfigDto"];
            /**
             * @description Names (built-in keys or custom names) of subjects automatically created
             *     from the image so lessons can reference them immediately.
             */
            createdSubjects: string[];
            /** @description Number of courses automatically created from the image. */
            createdCourses: number;
            /**
             * @description Subjects of the image that the group does not have, by built-in key or
             *     name (populated only when the caller cannot create subjects).
             */
            unmatchedSubjects: string[];
            /**
             * @description Number of lessons omitted because their subject did not match any
             *     subject in the group.
             */
            skippedLessons: number;
            /**
             * Format: int32
             * @description Set when the imported timetable uses more periods per day than the
             *     group's current configuration.
             */
            suggestedTotalSlots?: number | null;
        };
        /** @description Date range for exams where students are examined in turns. */
        IndividualDatesDto: {
            /**
             * Format: date
             * @description Last day a student can be due on, `YYYY-MM-DD` (on or after `dueDate`).
             */
            latestDate: string;
            /** @description Whether every student's date falls in one of the subject's lessons. */
            inLessons: boolean;
        };
        InitializeResult: {
            protocolVersion: string;
            capabilities: components["schemas"]["ServerCapabilities"];
            serverInfo: components["schemas"]["ServerInfo"];
            /** @description What the assistant should know before it uses the tools. */
            instructions: string;
        };
        InviteAcceptedDto: {
            /** Format: uuid */
            groupId: string;
            /** @description The user was a member before, so joining used nothing up. */
            alreadyMember: boolean;
        };
        InviteCreatedDto: {
            /** @description The secret the invite link carries. */
            token: string;
        };
        /**
         * @description What an invite link shows before joining. The group's id is only revealed
         *     to members, so the preview stays anonymous for everyone else.
         */
        InvitePreviewDto: {
            groupName: string;
            avatarUrl?: string | null;
            /** Format: int64 */
            memberCount: number;
            alreadyMember: boolean;
            /** Format: uuid */
            groupId?: string | null;
        };
        IpLocation: {
            city?: string | null;
            country?: string | null;
        };
        /**
         * @description Whether a task is an assignment or an exam.
         * @enum {string}
         */
        ItemCategory: "assignment" | "exam";
        ItemCompletionsDto: {
            /**
             * @description How many other members completed each task, by its id, where any did.
             *     The caller is left out, so that their own check counts the moment they
             *     set it. `None` in a group so small that a number would give away who
             *     it was.
             */
            byOthers?: {
                [key: string]: number;
            } | null;
        };
        ItemDto: {
            /** Format: uuid */
            id: string;
            category: components["schemas"]["ItemCategory"];
            type?: components["schemas"]["ItemType"] | null;
            title: string;
            /**
             * Format: uuid
             * @description `None` when the subject was typed in by hand instead of picked.
             */
            subjectId?: string | null;
            /** Format: uuid */
            courseId?: string | null;
            /** @description A `courses.subjects.*` key or the name the group owner typed. */
            subjectName: string;
            courseName?: string | null;
            /** @description Whether the member takes the task's course. */
            takesCourse: boolean;
            description: string;
            attachments: components["schemas"]["AttachmentDto"][];
            /** Format: date-time */
            dueDate: string;
            dueTime?: components["schemas"]["DueTimeDto"] | null;
            individualDates?: components["schemas"]["IndividualDatesDto"] | null;
            /** Format: int16 */
            lengthMins?: number | null;
            /**
             * Format: uuid
             * @description `None` once the creator deleted their account.
             */
            createdBy?: string | null;
            /** @description The creator's name, the same in every group. */
            createdByName?: string | null;
            /** @description Only for superadmins, who need it to follow up on reports. */
            createdByEmail?: string | null;
            /** @description Every member who has edited the task, latest edit first. */
            editors: components["schemas"]["ItemEditorDto"][];
            editorNote: string;
            /**
             * @description True when this assignment has enough information for an automated
             *     solution to be generated and none has been saved yet at the member's
             *     chosen length. Always false for exams.
             */
            canGenerateSolution: boolean;
            /**
             * @description Shared AI-generated solution for this assignment at the member's chosen
             *     length, once generated.
             */
            solution?: string | null;
            /** @description Nobody but the member asking sees it. */
            private: boolean;
            /**
             * Format: int32
             * @description Goes up with every edit, for `UpdateItemDto::revision`.
             */
            revision: number;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
        };
        ItemEditorDto: {
            /**
             * Format: uuid
             * @description `None` once the editor deleted their account.
             */
            id?: string | null;
            /** @description The editor's name, the same in every group. */
            name?: string | null;
            /** @description Only for superadmins, who need it to follow up on reports. */
            email?: string | null;
            /** Format: date-time */
            editedAt: string;
        };
        ItemIdsDto: {
            itemIds: string[];
        };
        ItemListDto: {
            items: components["schemas"]["ItemDto"][];
            /**
             * @description How many tasks a personalized list left out because they belong to
             *     courses the member does not take.
             */
            hiddenByCourses: number;
            /**
             * @description Whether the group currently has any tasks at all, regardless of active
             *     filters, archive state, or course selection.
             */
            hasAnyItems: boolean;
        };
        /**
         * @description What a task or note is about: a subject of the group, optionally narrowed
         *     to one of its courses, or a subject typed in by hand that the group does
         *     not offer.
         */
        ItemSubjectDto: {
            /** Format: uuid */
            subjectId: string;
            /** Format: uuid */
            courseId?: string | null;
        } | {
            customName: string;
        };
        /**
         * @description What kind of assignment or exam a task is, if anyone said. Every type
         *     belongs to exactly one [`ItemCategory`].
         * @enum {string}
         */
        ItemType: "homework" | "dalton" | "project" | "submission" | "preparation" | "written_exam" | "test" | "oral_exam" | "presentation" | "practical_exam";
        JoinRequestAcceptedDto: {
            /** Format: uuid */
            groupId: string;
            alreadyMember: boolean;
            /**
             * Format: uuid
             * @description The task they were shown, while it exists.
             */
            taskId?: string | null;
            /**
             * Format: uuid
             * @description The note they were shown, while it exists.
             */
            noteId?: string | null;
        };
        /** @description What the link of someone who asks to join shows. */
        JoinRequestDto: {
            groupName: string;
            avatarUrl?: string | null;
            status: components["schemas"]["JoinRequestStatus"];
            /**
             * @description The caller made the request while signed in. One made signed out is
             *     known only to the device that keeps its secret.
             */
            askedByViewer: boolean;
            viewerMayAllow: boolean;
            /**
             * Format: uuid
             * @description Only for members.
             */
            groupId?: string | null;
        };
        /** @enum {string} */
        JoinRequestStatus: "waiting" | "allowed" | "joined";
        /**
         * Format: int32
         * @description How many days a group keeps its tasks and schedule changes after their
         *     day: 90, 365 or 730.
         */
        KeptDays: number;
        /** @enum {string} */
        KnownHomework: "unknown" | "unsure" | "missing" | "settled";
        /**
         * @description A lesson of the weekly timetable. It stays the same lesson from one of the
         *     group's timetables to the next as long as its subject or course and its
         *     weekday do.
         */
        LessonDto: {
            /** Format: uuid */
            id: string;
            /**
             * Format: int32
             * @description 1 for Monday to 7 for Sunday.
             */
            day: number;
            /** Format: int32 */
            slot: number;
            /**
             * Format: int32
             * @description How many slots the lesson spans.
             */
            duration: number;
            room?: string | null;
            /** Format: uuid */
            subjectId?: string | null;
            subjectName?: string | null;
            /**
             * Format: uuid
             * @description Set when the lesson belongs to one course of its subject only.
             */
            courseId?: string | null;
            courseName?: string | null;
            isDalton: boolean;
            abWeek?: components["schemas"]["AbWeek"] | null;
            /**
             * Format: date
             * @description The first day it is like this; none since the group's first timetable.
             */
            validFrom?: string | null;
            /**
             * Format: date
             * @description The last day it is like this; none while no other timetable follows.
             */
            validUntil?: string | null;
        };
        /**
         * @description What the group knows about the homework due in a lesson, beyond the tasks
         *     it has for it.
         */
        LessonHomeworkDto: {
            homework: components["schemas"]["KnownHomework"];
            question?: components["schemas"]["HomeworkQuestionDto"] | null;
        };
        LinkedProviderDto: {
            provider: string;
            /** @description The address the provider account belongs to. */
            email: string;
        };
        /** @enum {string} */
        Locale: "de" | "en" | "es" | "fr" | "tr";
        /** @description A name in each language the app speaks; a place without one keeps its own. */
        LocalizedNameDto: {
            de: string;
            en: string;
            es: string;
            fr: string;
            tr: string;
        };
        LogoutDto: {
            /**
             * @description Where the browser goes next, so the authorization server ends its
             *     sign-in as well.
             */
            logoutUrl: string;
        };
        MarkAnnouncementsReadDto: {
            /** @description Clearing all sends every unread id at once. */
            ids: string[];
        };
        /** @description What the methods answer with. */
        McpResult: components["schemas"]["InitializeResult"] | components["schemas"]["ToolList"] | components["schemas"]["ToolCallResult"] | components["schemas"]["EmptyResult"];
        /**
         * @description A member's role as clients see it. Ownership lives in `groups.owner_id`
         *     rather than `user_roles`, so it is folded in here to keep the single-owner
         *     invariant enforced by the schema instead of by a second role row.
         * @enum {string}
         */
        MemberRole: "owner" | "admin" | "moderator" | "user";
        /**
         * @description One sample of a time series: when it was taken, in Unix seconds, and its
         *     value, which is `null` where there is no number and charts show a gap.
         */
        MetricPoint: {
            /** Format: int64 */
            timestamp: number;
            /** Format: double */
            value?: number | null;
        };
        MfaStatusDto: {
            mfaEnabled: boolean;
            /** @description Only while two-factor authentication is on. */
            recoveryCodesLeft?: number | null;
        };
        MoveTimetableDto: {
            /** Format: date */
            startsOn: string;
        };
        /** @description A network superadmins blocked from signing in and up. */
        NetworkBlockDto: {
            /** Format: uuid */
            id: string;
            /** @description In CIDR notation, such as `203.0.113.0/24`. */
            network: string;
            /** Format: date-time */
            createdAt: string;
            /**
             * Format: date-time
             * @description Unset for a block that holds until it is lifted.
             */
            expiresAt?: string | null;
            /** @description The superadmin who blocked it, while the account exists. */
            createdByEmail?: string | null;
        };
        NoteDto: {
            /** Format: uuid */
            id: string;
            title: string;
            /** Format: uuid */
            subjectId?: string | null;
            /** Format: uuid */
            courseId?: string | null;
            subjectName: string;
            courseName?: string | null;
            courseType?: components["schemas"]["CourseType"] | null;
            takesCourse: boolean;
            content: string;
            attachments: components["schemas"]["AttachmentDto"][];
            /** Format: uuid */
            lessonId?: string | null;
            /** Format: date */
            lessonDate?: string | null;
            /** Format: uuid */
            createdBy?: string | null;
            createdByName?: string | null;
            /** @description Only for superadmins, who need it to follow up on reports. */
            createdByEmail?: string | null;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
        };
        /** @description The occurrence of a weekly lesson a note is about, past or still ahead. */
        NoteLessonDto: {
            /** Format: uuid */
            lessonId: string;
            /**
             * Format: date
             * @description The day it took place, which a schedule change can move within its
             *     week.
             */
            date: string;
        };
        NoteListDto: {
            /** @description The latest lesson first. */
            notes: components["schemas"]["NoteSummaryDto"][];
            /**
             * @description How many notes a personalized list left out because of the courses the
             *     member takes.
             */
            hiddenByCourses: number;
        };
        /** @description A note as lists show it: everything but its full text and files. */
        NoteSummaryDto: {
            /** Format: uuid */
            id: string;
            title: string;
            /**
             * Format: uuid
             * @description `None` when the subject was typed in by hand instead of picked.
             */
            subjectId?: string | null;
            /** Format: uuid */
            courseId?: string | null;
            /** @description A `courses.subjects.*` key or the name the group owner typed. */
            subjectName: string;
            courseName?: string | null;
            courseType?: components["schemas"]["CourseType"] | null;
            /**
             * @description Whether the member takes the note's course, or any course of its
             *     subject when it names none.
             */
            takesCourse: boolean;
            /** @description The start of the text, or all of it where the list was asked for it. */
            excerpt: string;
            /** Format: u-int32 */
            attachmentCount: number;
            cover?: components["schemas"]["FileDto"] | null;
            /** Format: uuid */
            lessonId?: string | null;
            /** Format: date */
            lessonDate?: string | null;
            /**
             * Format: uuid
             * @description `None` once the creator deleted their account.
             */
            createdBy?: string | null;
            /** @description The creator's name, the same in every group. */
            createdByName?: string | null;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
        };
        /**
         * @description What the native apps notify about, in every group. Absent means on. The
         *     push queries read the stored names (`wants_push`), so they must not change.
         */
        NotificationPreferencesDto: {
            scheduleChanges?: boolean | null;
            /** @description The group's announcements and Olauda's own. */
            announcements?: boolean | null;
        };
        /** @enum {string} */
        NowMarkerTime: "remaining" | "duration";
        /** @enum {string} */
        OfficeFormat: "docx" | "pptx" | "xlsx";
        /** @enum {string} */
        Outcome: "success" | "failure";
        /** @description What the user agent leaves out about the device the app was opened on. */
        PageLoadDto: {
            /** @description iPadOS Safari presents itself as a Mac; a touch screen tells them apart. */
            touchScreen?: boolean;
        };
        PasskeyList: {
            passkeys: components["schemas"]["PasskeySummary"][];
            rpId: string;
            /** @description The user handle the passkeys carry, base64url-encoded. */
            userHandle: string;
        };
        PasskeySummary: {
            /** Format: uuid */
            id: string;
            name: string;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            lastUsedAt?: string | null;
            /**
             * @description Base64url, as the browser reports it, so the client can tell the
             *     passkey manager which credentials still exist.
             */
            credentialId: string;
        };
        /** @description The courses a member took until a day, before they took others. */
        PastCoursesDto: {
            /** Format: date */
            lastDay: string;
            /**
             * @description The course of each subject they had chosen one of. Either may no longer
             *     exist.
             */
            courses: {
                [key: string]: string;
            };
        };
        /** @description A PDF, shown page by page as images. */
        PdfDto: {
            downloadUrl: string;
            previewUrl: string;
            /**
             * @description The first pages, as many as are shown before the PDF has to be
             *     downloaded.
             */
            pageUrls: string[];
            /** @description The PDF holds pages beyond `page_urls`. */
            pagesOmitted: boolean;
            /**
             * Format: int32
             * @description The size of the first page, which the others usually share.
             */
            width?: number | null;
            /** Format: int32 */
            height?: number | null;
        };
        /** @enum {string} */
        Permission: "edit_group_profile" | "edit_group_configuration" | "edit_subjects_courses" | "edit_schedule" | "create_items" | "create_notes" | "manage_notes" | "manage_schedule_changes" | "manage_announcements" | "moderate_members" | "mute_members" | "edit_other_content" | "delete_other_content" | "invite_members" | "share_outside";
        PlatformOpens: {
            platform: components["schemas"]["ClientPlatform"];
            /** Format: int64 */
            opens: number;
        };
        /**
         * @description Something every user sees.
         * @enum {string}
         */
        PlatformTopic: "systemAnnouncements" | "access";
        /**
         * @description The settings as stored. Settings the user never changed are absent, and
         *     the client applies its defaults for them.
         */
        PreferencesDto: {
            /** @default null */
            theme: components["schemas"]["Theme"] | null;
            /** @default null */
            language: components["schemas"]["Locale"] | null;
            /** @default {} */
            tasks: components["schemas"]["TaskPreferencesDto"];
            /** @default {} */
            schedule: components["schemas"]["SchedulePreferencesDto"];
            /** @default {} */
            home: components["schemas"]["HomePreferencesDto"];
            /** @default {} */
            notifications: components["schemas"]["NotificationPreferencesDto"];
            /** @default [] */
            dismissedNotices: components["schemas"]["DismissibleNotice"][];
            /**
             * @description Whether Google Gemini may process what the user adds to a group:
             *     absent until they decide. Without it, uploads and the features Gemini
             *     performs are refused and the checks it runs on tasks are skipped.
             * @default null
             */
            aiProcessing: boolean | null;
        };
        /**
         * @description OAuth 2.0 Protected Resource Metadata (RFC 9728): where an assistant gets
         *     a token for the MCP endpoint.
         */
        ProtectedResourceDto: {
            resource: string;
            authorization_servers: string[];
            scopes_supported: string[];
            bearer_methods_supported: string[];
            resource_name: string;
        };
        /** @enum {string} */
        PushPlatform: "android" | "ios" | "iosDebug";
        PushRegistration: {
            platform: components["schemas"]["PushPlatform"];
            token: string;
            /** @description Base64-encoded AES-256 key generated by this installation. */
            key: string;
            /**
             * @description Whether the app shows the wording for the day a notification arrives.
             *     Versions before it always show that of the day it was sent.
             */
            rewords?: boolean;
        };
        /** @description The days a member catches up on with the recap. */
        RecapDaysDto: {
            /** @description More than the recap reaches back. */
            days: string[];
        };
        /** @description A holiday of the group's region, named by its kind and days. */
        RegionHolidayDto: {
            kind: components["schemas"]["HolidayKind"];
            /** Format: date */
            startDate: string;
            /** Format: date */
            endDate: string;
            name: components["schemas"]["LocalizedNameDto"];
            /** @description Whether the group has it off. While turned off, its lessons take place. */
            applies: boolean;
        };
        RenamePasskeyDto: {
            name: string;
        };
        ReplaceScheduleDto: {
            /**
             * Format: uuid
             * @description The timetable that was edited. Native apps from before a schedule had a
             *     history leave it out: they edit today's, and what they save holds from
             *     today on.
             */
            timetableId?: string | null;
            /**
             * Format: date
             * @description The day from which the lessons and times hold, as a timetable of their
             *     own in place of the edited one. Without it, they correct the edited one
             *     itself, on all of its days.
             */
            startsOn?: string | null;
            lessons: components["schemas"]["ScheduleLessonDto"][];
            scheduleConfig: components["schemas"]["ScheduleConfigDto"];
            schoolDays?: components["schemas"]["SchoolDays"] | null;
            abWeeks?: components["schemas"]["AbWeeks"] | null;
            /**
             * Format: int32
             * @description The revision of the schedule that was edited. The save is refused once
             *     it has a newer one; without it, it replaces whatever is there.
             */
            revision?: number | null;
        };
        /**
         * @description What a superadmin does about a report. Deleting the content upholds it;
         *     banning its author deletes the content as well, also where it was deleted
         *     before without a ban.
         * @enum {string}
         */
        ReportAction: "dismiss" | "deleteContent" | "banAuthor";
        /**
         * @description What a member says a report is about, picked from a fixed list. Anything
         *     else they describe in the report's reason.
         * @enum {string}
         */
        ReportCategory: "spam" | "offensive" | "bullying" | "personal_info" | "explicit";
        ReportDecisionDto: {
            action: components["schemas"]["ReportAction"];
        };
        ReportDto: components["schemas"]["ReportedTaskDto"] & {
            /** Format: uuid */
            id: string;
            reportType: components["schemas"]["ReportType"];
            /** @description Filed by automated media screening rather than a member. */
            automatic: boolean;
            /**
             * Format: float
             * @description How likely automatic screening found the file to break the content
             *     policy, from 0 to 1. Automatic reports only.
             */
            screeningScore?: number | null;
            category?: components["schemas"]["ReportCategory"] | null;
            /** @description The member's own words about it. */
            reason?: string | null;
            /**
             * Format: uuid
             * @description Missing for someone without an account.
             */
            reportedBy?: string | null;
            /** @description Someone without an account may leave none. */
            reporterEmail?: string | null;
            /** Format: date-time */
            reportedAt: string;
            status: components["schemas"]["ReportStatus"];
            /** Format: date-time */
            decidedAt?: string | null;
            /** @description The superadmin who decided, while their account exists. */
            decidedByEmail?: string | null;
            /** Format: uuid */
            authorId?: string | null;
            authorStanding: components["schemas"]["AuthorStanding"];
            /**
             * Format: int64
             * @description Other pieces of this author's content with an upheld report.
             */
            authorUpheldCount: number;
            /**
             * Format: int64
             * @description This reporter's other reports that were dismissed; 0 without a
             *     reporter account.
             */
            reporterDismissedCount: number;
            /** @description The group the content belongs to, while it exists. */
            groupName?: string | null;
            /**
             * @description The content's files when it was reported, in their order. They are
             *     kept only while the report is open.
             */
            itemAttachments: components["schemas"]["FileDto"][];
            /** @description The reported content no longer exists; only its snapshot is left. */
            contentDeleted: boolean;
        };
        ReportItemDto: {
            /** Format: uuid */
            itemId: string;
            /**
             * Format: uuid
             * @description Reports only this file of the task.
             */
            attachmentId?: string | null;
            category?: components["schemas"]["ReportCategory"] | null;
            reason?: string | null;
        };
        ReportNoteDto: {
            /** Format: uuid */
            noteId: string;
            /**
             * Format: uuid
             * @description Reports only this file of the note.
             */
            attachmentId?: string | null;
            category?: components["schemas"]["ReportCategory"] | null;
            reason?: string | null;
        };
        /**
         * @description The reports of one status, from one source or both, at most a page of
         *     them, with how many there are in all.
         */
        ReportPageDto: {
            items: components["schemas"]["ReportDto"][];
            /** Format: int64 */
            total: number;
        };
        ReportShareDto: {
            category?: components["schemas"]["ReportCategory"] | null;
            reason?: string | null;
            /**
             * @description Where someone without an account can be reached about the report.
             *     Ignored for anyone signed in.
             */
            email?: string | null;
        };
        /**
         * @description Open until a superadmin decides: upheld when the content was deleted,
         *     with or without banning its author, dismissed when it may stay.
         * @enum {string}
         */
        ReportStatus: "open" | "upheld" | "dismissed";
        /**
         * @description What was reported: a task, a note, or a single file, by a member or by
         *     automatic screening.
         * @enum {string}
         */
        ReportType: "task" | "note" | "media";
        /**
         * @description The reported task or note as it was when reported, so the report still
         *     shows it after it is gone. A note's text is in `item_description`. Of a
         *     file a member reported, it has the title, subject and course of the task or
         *     note the file was in; of one automatic screening flagged, which may be in
         *     none yet, `item_title` is its own name. Snapshots taken by earlier versions
         *     lack some fields, which is why most of them may be missing. The files are
         *     kept apart, in `report_attachments`, until the report is decided.
         */
        ReportedTaskDto: {
            /**
             * Format: uuid
             * @description The task, the note, or the file's asset.
             */
            itemId: string;
            itemTitle?: string;
            itemCategory?: components["schemas"]["ItemCategory"] | null;
            itemType?: components["schemas"]["ItemType"] | null;
            itemSubject?: string;
            itemCourse?: string | null;
            itemDescription?: string;
            /** Format: date-time */
            itemDueDate?: string | null;
            itemEditorNote?: string;
            /** Format: uuid */
            itemTenantId?: string | null;
            creatorEmail?: string | null;
        };
        /** @enum {string} */
        Role: "superadmin" | "admin" | "moderator" | "user";
        RpcError: {
            /** Format: int32 */
            code: number;
            message: string;
        };
        /** @description The id a client numbers its requests with. */
        RpcId: number | string;
        RpcOutcome: {
            result: components["schemas"]["McpResult"];
        } | {
            error: components["schemas"]["RpcError"];
        };
        /**
         * @description A request, or a notification when it carries no id. The parameters are
         *     read once the method says what they are.
         */
        RpcRequest: {
            jsonrpc: string;
            id?: components["schemas"]["RpcId"] | null;
            method: string;
            params?: Record<string, never> | null;
        };
        RpcResponse: components["schemas"]["RpcOutcome"] & {
            jsonrpc: string;
            id?: components["schemas"]["RpcId"] | null;
        };
        SaveAbWeeksDto: {
            abWeeks: components["schemas"]["AbWeeks"] | null;
        };
        SaveDayOffDto: {
            name: string;
            /** Format: date */
            startDate: string;
            /**
             * Format: date
             * @description The same as `startDate` for a single day.
             */
            endDate: string;
        };
        SaveShortDaysDto: {
            /** Format: date */
            startDate: string;
            /**
             * Format: date
             * @description The same as `startDate` for a single day.
             */
            endDate: string;
        };
        /** @description The body for both posting and rescheduling an announcement. */
        SaveSystemAnnouncementDto: {
            content: string;
            important?: boolean;
            /**
             * Format: date-time
             * @description Omitted to publish right away.
             */
            startsAt?: string | null;
            /**
             * Format: date-time
             * @description Omitted to show the announcement until it is deleted.
             */
            endsAt?: string | null;
        };
        SavedScheduleDto: {
            /**
             * Format: uuid
             * @description The timetable the lessons are in: a new one, or the edited one.
             */
            timetableId: string;
        };
        /** @description When the school day starts and how its slots and breaks are laid out. */
        ScheduleConfigDto: {
            /** @description `HH:MM` */
            startTime: string;
            /** Format: int32 */
            totalSlots: number;
            /** Format: int32 */
            lessonDurationMins: number;
            /** @description Minutes of break after a slot, on every day without breaks of its own. */
            breaks?: {
                [key: string]: number;
            };
            /** @description The days whose breaks differ, each with all of its breaks. */
            dayBreaks?: {
                [key: string]: {
                    [key: string]: number;
                };
            };
            shortDay?: components["schemas"]["ShortDayTimesDto"] | null;
        };
        /**
         * @description The timetable of today. Native apps from before a schedule had a history
         *     read it; drop it once no served version predates `TimetablesDto`.
         */
        ScheduleDto: {
            lessons: components["schemas"]["LessonDto"][];
            abWeeks?: components["schemas"]["AbWeeks"] | null;
            /**
             * @description How many lessons a personalized timetable left out because they belong
             *     to courses the member does not take.
             */
            hiddenByCourses: number;
        };
        ScheduleLessonDto: {
            /**
             * Format: uuid
             * @description Left out for a new lesson.
             */
            id?: string | null;
            /** Format: int32 */
            day: number;
            /** Format: int32 */
            slot: number;
            /** Format: int32 */
            duration: number;
            room?: string | null;
            /** Format: uuid */
            subjectId?: string | null;
            /** Format: uuid */
            courseId?: string | null;
            isDalton?: boolean;
            abWeek?: components["schemas"]["AbWeek"] | null;
        };
        SchedulePreferencesDto: {
            highlightNextLesson?: boolean | null;
            nowMarker?: boolean | null;
            nowMarkerTime?: components["schemas"]["NowMarkerTime"] | null;
            includeBreaksInFreeTime?: boolean | null;
        };
        /**
         * @description The one change a lesson carries in one week, replacing whatever change it
         *     had that week before.
         */
        ScheduleSubDto: {
            /** Format: uuid */
            lessonId: string;
            weekStart: components["schemas"]["WeekStart"];
            /** Format: uuid */
            courseId?: string | null;
            /** Format: int32 */
            day?: number | null;
            /** Format: int32 */
            slot?: number | null;
            /** Format: int32 */
            duration?: number | null;
            subject?: string | null;
            room?: string | null;
            cancelled?: boolean | null;
        };
        /** @description The layout of the school day in a group that has no lessons yet. */
        ScheduleTimesDto: {
            scheduleConfig: components["schemas"]["ScheduleConfigDto"];
            schoolDays: components["schemas"]["SchoolDays"];
            abWeeks?: components["schemas"]["AbWeeks"] | null;
        };
        /**
         * @description The weekdays a group has school on, each once and from Monday on. There is
         *     always at least one.
         */
        SchoolDays: number[];
        /** @description What the school law of a region says. */
        SchoolRules: {
            /**
             * @description Whether the upper school leads to the Abitur, in courses that take the
             *     place of the classes.
             */
            hasAbitur: boolean;
            courseNames: components["schemas"]["CourseNames"];
            examsPerDay: components["schemas"]["ExamsPerDay"];
        };
        /** @description Authenticator app (TOTP) and passkeys, each on its own or both. */
        SecondFactorBreakdown: {
            /** Format: int64 */
            neither: number;
            /** Format: int64 */
            mfaOnly: number;
            /** Format: int64 */
            passkeyOnly: number;
            /** Format: int64 */
            both: number;
        };
        /**
         * @description Failed sign-ins over a recent window: how many there were, the networks
         *     they came from and the accounts they were aimed at.
         */
        SecurityAnomaliesDto: {
            /** Format: date-time */
            since: string;
            /**
             * Format: int64
             * @description Wrong passwords and attempts for addresses no account has.
             */
            failedSignIns: number;
            /** Format: int64 */
            failedSecondFactors: number;
            /**
             * Format: int64
             * @description Locks of password sign-in, second factors and reauthentication.
             */
            lockouts: number;
            /**
             * Format: int64
             * @description Sessions ended because a spent refresh token came back.
             */
            stolenSessions: number;
            /** @description The networks that stand out, most failures first. */
            networks: components["schemas"]["SuspiciousNetworkDto"][];
            /** @description The accounts that stand out, most failures first. */
            accounts: components["schemas"]["TargetedAccountDto"][];
        };
        ServerCapabilities: {
            tools: components["schemas"]["ToolsCapability"];
        };
        ServerInfo: {
            name: string;
            title: string;
            version: string;
        };
        ServerLoadDto: {
            /** Format: u-int32 */
            cores: number;
            /** @description Percent of all cores, 0 to 100. */
            cpu: components["schemas"]["MetricPoint"][];
            /** @description Bytes per second, like `network_out`. */
            networkIn: components["schemas"]["MetricPoint"][];
            networkOut: components["schemas"]["MetricPoint"][];
        };
        /**
         * @description The window is sent along so charts span all of it, even where the series
         *     start late or have gaps.
         */
        ServerMetricsDto: {
            /** Format: int64 */
            start: number;
            /** Format: int64 */
            end: number;
            load?: components["schemas"]["ServerLoadDto"] | null;
            loadError?: components["schemas"]["ErrorCode"] | null;
            /** @description Bytes in use, the mean of the samples in each step; a gap where no sample fell. */
            memory: components["schemas"]["MetricPoint"][];
            /**
             * Format: int64
             * @description The memory the server has, in bytes; `null` until the first sample was taken.
             */
            memoryTotalBytes?: number | null;
            disk?: components["schemas"]["DiskUsageDto"] | null;
        };
        /** @description The native app a session runs in, as the app names itself. */
        SessionApp: {
            platform: components["schemas"]["AppPlatform"];
            /**
             * @description As of the session's last refresh; unset for app versions that do not
             *     name theirs yet.
             */
            version?: string | null;
        };
        SessionInfo: {
            /** Format: uuid */
            familyId: string;
            /** Format: date-time */
            issuedAt: string;
            /** Format: date-time */
            lastUsedAt: string;
            userAgent?: string | null;
            ipAddress?: string | null;
            location?: components["schemas"]["IpLocation"] | null;
            app?: components["schemas"]["SessionApp"] | null;
        };
        SessionListDto: {
            sessions: components["schemas"]["SessionInfo"][];
            /**
             * Format: uuid
             * @description The session the request was made in.
             */
            currentFamilyId: string;
        };
        /** @description Turns a holiday of the group's region on or off. */
        SetHolidayDto: {
            kind: components["schemas"]["HolidayKind"];
            /** Format: date */
            startDate: string;
            /** Format: date */
            endDate: string;
            applies: boolean;
        };
        /** @description What a share link shows. */
        ShareDto: {
            groupName: string;
            avatarUrl?: string | null;
            content: components["schemas"]["SharedContentDto"];
        };
        /**
         * @description The tasks and notes whose links the member may end: what they shared
         *     themselves, and everything shared if they wrote it or moderate the group.
         */
        ShareListDto: {
            taskIds: string[];
            noteIds: string[];
        };
        /**
         * @description A task or note as people outside the group see it. It names nobody who
         *     worked on it, says how many files there are without giving them out, and
         *     leaves out the course, which groups often name after its teacher.
         */
        SharedContentDto: (components["schemas"]["SharedTaskDto"] & {
            /** @enum {string} */
            kind: "task";
        }) | (components["schemas"]["SharedNoteDto"] & {
            /** @enum {string} */
            kind: "note";
        });
        SharedNoteDto: {
            title: string;
            /** @description A `courses.subjects.*` key or the name the group owner typed. */
            subjectName: string;
            content: string;
            /** Format: int64 */
            fileCount: number;
        };
        SharedTaskDto: {
            category: components["schemas"]["ItemCategory"];
            type?: components["schemas"]["ItemType"] | null;
            title: string;
            /** @description A `courses.subjects.*` key or the name the group owner typed. */
            subjectName: string;
            description: string;
            editorNote: string;
            /** Format: date-time */
            dueDate: string;
            /** @description IANA name of the group's time zone, which decides the day it is due. */
            timeZone: string;
            /** Format: int64 */
            fileCount: number;
        };
        /** @description When the same periods start and end on a short day, such as in a heat wave. */
        ShortDayTimesDto: {
            /** @description `HH:MM` */
            startTime: string;
            /** Format: int32 */
            lessonDurationMins: number;
            /** @description Minutes of break after a slot. */
            breaks?: {
                [key: string]: number;
            };
        };
        /** @description A day or run of days with shorter lessons, both dates included. */
        ShortDaysDto: {
            /** Format: uuid */
            id: string;
            /** Format: date */
            startDate: string;
            /** Format: date */
            endDate: string;
        };
        SignInMethods: {
            password: boolean;
            passkeys: number;
            google: boolean;
            apple: boolean;
            /** @description Not a way to sign in, but what each of them asks for in addition. */
            twoFactor: boolean;
        };
        /**
         * @description A query as `pg_stat_statements` records it: its values replaced by
         *     placeholders, so it holds no user data.
         */
        SlowQueryDto: {
            query: string;
            /** Format: int64 */
            calls: number;
            /** Format: double */
            meanMs: number;
            /** Format: double */
            totalMs: number;
        };
        /**
         * @description How long a member wants generated solutions to be. An assignment keeps one
         *     shared solution per length; the names are stored in the member's
         *     preferences and in `item_solutions.length`, so they must not change.
         * @enum {string}
         */
        SolutionLength: "brief" | "standard" | "thorough";
        /**
         * @description One NDJSON line emitted while streaming or returning an assignment's shared
         *     solution.
         */
        SolutionStreamEvent: {
            text: string;
            /** @enum {string} */
            type: "delta";
        } | {
            solution: string;
            /** @enum {string} */
            type: "done";
        } | {
            code?: components["schemas"]["ErrorCode"] | null;
            message: string;
            /** @enum {string} */
            type: "error";
        };
        /** @description The API asks for an account action on the user's behalf. */
        StartAccountActionDto: {
            action: components["schemas"]["AccountAction"];
            /**
             * @description Where the outcome goes: an address on the app's origin, which gets it
             *     in its query. The page of the web app the user left from, or the link
             *     a native app is opened with.
             */
            returnUrl: string;
        };
        StatsDto: {
            /** Format: int64 */
            userCount: number;
            /** Format: int64 */
            newUsersThisWeek: number;
            /** Format: int64 */
            groupCount: number;
            /** Format: int64 */
            newGroupsThisWeek: number;
            /**
             * Format: int64
             * @description Open cases: the reported pieces of content, whoever reported them,
             *     automatic screening included.
             */
            reportCount: number;
            /**
             * Format: date-time
             * @description When the longest waiting open report was filed.
             */
            oldestReportAt?: string | null;
        };
        /**
         * @description How members pick a subject's courses. Both sets describe how a member picks
         *     a course, never how a course is graded.
         * @enum {string}
         */
        SubjectCategory: "core" | "elective" | "extra" | "mandatory" | "optional" | "zk";
        SubjectDto: {
            /** Format: uuid */
            id: string;
            /** @description A `courses.subjects.*` key or the name the group owner typed. */
            name: string;
            category: components["schemas"]["SubjectCategory"];
            isDalton: boolean;
            courses: components["schemas"]["CourseDto"][];
        };
        /** @description A change to one week: a lesson cancelled, moved or added. */
        SubstitutionDto: {
            /** Format: uuid */
            id: string;
            /**
             * Format: uuid
             * @description The regular lesson it changes.
             */
            lessonId: string;
            /** Format: uuid */
            courseId?: string | null;
            /** Format: date */
            weekStart: string;
            /** Format: int32 */
            day?: number | null;
            /** Format: int32 */
            slot?: number | null;
            /** Format: int32 */
            duration?: number | null;
            subject?: string | null;
            room?: string | null;
            cancelled: boolean;
            /** Format: date-time */
            createdAt: string;
        };
        /** @description What an announcement changes about one lesson in one week. */
        SuggestedLessonChangeDto: {
            /**
             * @description The lesson as scheduled, with the course the change is for if it is not
             *     for all of them.
             */
            lesson: components["schemas"]["LessonDto"];
            /**
             * Format: date
             * @description The day the lesson is on once it is changed.
             */
            date: string;
            change?: components["schemas"]["ScheduleSubDto"] | null;
            /**
             * Format: uuid
             * @description The change the lesson already has that week, which `change` replaces.
             */
            currentChangeId?: string | null;
        };
        /** @description Changes of the schedule, each ready to be saved as it is. */
        SuggestedScheduleChangesDto: {
            /** @description In the order the lessons take place. */
            lessons: components["schemas"]["SuggestedLessonChangeDto"][];
            daysOff: components["schemas"]["SaveDayOffDto"][];
            shortDays: components["schemas"]["SaveShortDaysDto"][];
            /**
             * @description Whether they say all there is to know, so that the announcement is not
             *     needed anymore. A changed lesson notifies those who have it; a day off
             *     or a short day does not, so these never take its place.
             */
            replacesAnnouncement: boolean;
        };
        /** @description What home suggests to the member just now. */
        SuggestionsDto: {
            homeworkQuestion?: components["schemas"]["HomeworkQuestionDto"] | null;
            /**
             * Format: date-time
             * @description When the suggestions change without anything else changing: when the
             *     member's next lesson today ends, or else when the next day starts.
             */
            recheckAt: string;
        };
        /**
         * @description A network failed sign-ins came from: an IPv4 address or an IPv6 /64, as
         *     rate limits count clients.
         */
        SuspiciousNetworkDto: {
            /** @description In CIDR notation, such as `203.0.113.7/32`. */
            network: string;
            /** Format: int64 */
            failures: number;
            /**
             * Format: int64
             * @description The distinct known accounts it failed at.
             */
            accounts: number;
            /**
             * Format: int64
             * @description Sign-ins that succeeded from it, such as from a school's shared
             *     address.
             */
            successes: number;
            /** @description Where the GeoIP service places it, when it knows. */
            country?: string | null;
            /** @description A block holds for it now. */
            blocked: boolean;
            /**
             * Format: date-time
             * @description The latest failed attempt from it.
             */
            lastAttemptAt: string;
        };
        /** @description A running announcement a user has yet to read. */
        SystemAnnouncementDto: {
            /** Format: uuid */
            id: string;
            content: string;
            important: boolean;
            /** Format: date-time */
            publishedAt: string;
        };
        /** @enum {string} */
        SystemAnnouncementStatus: "scheduled" | "active";
        TableStatsDto: {
            name: string;
            /**
             * Format: int64
             * @description The table with its indexes and TOAST data.
             */
            totalBytes: number;
            /**
             * Format: int64
             * @description Estimates, as of the last vacuum or analyze.
             */
            liveRows: number;
            /** Format: int64 */
            deadRows: number;
            /**
             * Format: int64
             * @description Over the last seven days; unset until a week is recorded.
             */
            growthBytes?: number | null;
        };
        /** @description An account failed sign-ins were aimed at. */
        TargetedAccountDto: {
            /** Format: uuid */
            userId: string;
            /** @description While the account exists. */
            email?: string | null;
            /** Format: int64 */
            failures: number;
            /** Format: int64 */
            lockouts: number;
            /**
             * Format: date-time
             * @description The latest failed attempt at it.
             */
            lastAttemptAt: string;
        };
        TaskAttachmentQuotaDto: components["schemas"]["AttachmentQuota"] & {
            category: components["schemas"]["ItemCategory"];
        };
        TaskPreferencesDto: {
            archiveChecked?: components["schemas"]["ArchiveCheckedTasks"] | null;
            solutionLength?: components["schemas"]["SolutionLength"] | null;
        };
        TextContent: {
            /** @description Always `text`. */
            type: string;
            text: string;
        };
        /**
         * @description The colour scheme a user picked; `System` follows the device.
         * @enum {string}
         */
        Theme: "system" | "light" | "dark";
        TimetableDto: {
            /** Format: uuid */
            id: string;
            /**
             * Format: date
             * @description None for the group's first, which covers every day before the second.
             */
            startsOn?: string | null;
            scheduleConfig: components["schemas"]["ScheduleConfigDto"];
            schoolDays: components["schemas"]["SchoolDays"];
            hasAbWeeks: boolean;
            /**
             * Format: date
             * @description The day its lessons were first entered.
             */
            createdOn: string;
        };
        /**
         * @description The group's schedule over time: its timetables, each in effect from its
         *     first day until the day before the next one's.
         */
        TimetablesDto: {
            /** @description In order; the group always has at least the first. */
            timetables: components["schemas"]["TimetableDto"][];
            /**
             * @description The lessons of all of them. One that a timetable changed is listed
             *     again from then on, under the same id.
             */
            lessons: components["schemas"]["LessonDto"][];
            abWeeks?: components["schemas"]["AbWeeks"] | null;
            /** @description The days with the shorter times of their timetable, if it has any. */
            shortDays: components["schemas"]["ShortDaysDto"][];
            /** @description The courses the member took before those they take now, in order. */
            pastCourses: components["schemas"]["PastCoursesDto"][];
            /**
             * @description How many lessons of today's timetable a personalized one left out
             *     because they belong to courses the member does not take.
             */
            hiddenByCourses: number;
            /**
             * Format: int32
             * @description Goes up with every change to the timetables, for
             *     `ReplaceScheduleDto::revision`.
             */
            revision: number;
        };
        /** @description Hints for the assistant's client, which may ask the user before a change. */
        ToolAnnotations: {
            /**
             * @description The same as the tool's own title: older clients and the Claude
             *     directory read only this one.
             */
            title: string;
            readOnlyHint: boolean;
            destructiveHint: boolean;
            idempotentHint: boolean;
            /** @description Every tool stays within Olauda. */
            openWorldHint: boolean;
        };
        ToolCallResult: {
            content: components["schemas"]["TextContent"][];
            /**
             * @description The tool ran but could not do what was asked; the text says why, for
             *     the assistant to act on.
             */
            isError: boolean;
        };
        ToolDescription: {
            name: string;
            title: string;
            description: string;
            /** @description The JSON Schema of the tool's arguments. */
            inputSchema: Record<string, never>;
            annotations: components["schemas"]["ToolAnnotations"];
        };
        ToolList: {
            tools: components["schemas"]["ToolDescription"][];
        };
        ToolsCapability: {
            /**
             * @description The tools of a connection change only when the user changes what it
             *     may do, which starts a new connection.
             */
            listChanged: boolean;
        };
        TransferOwnershipDto: {
            /** Format: uuid */
            targetUserId: string;
        };
        /**
         * @description Each setting is changed only when sent, so two admins changing different
         *     ones at once never undo each other. Serialized as is for the audit log.
         */
        UpdateAccessControlsDto: {
            registrationPaused?: boolean | null;
            shutdown?: boolean | null;
            /**
             * @description `YYYY.MMDD.N`; `null` serves every iOS version again.
             * @example 2026.1201.0
             */
            minIosVersion?: string | null;
            /**
             * @description `YYYY.MMDD.N`; `null` serves every Android version again.
             * @example 2026.1201.0
             */
            minAndroidVersion?: string | null;
        };
        /** @description A course keeps its type when none is sent. */
        UpdateCourseDto: {
            name: string;
            courseType?: components["schemas"]["CourseType"] | null;
        };
        /** @description An empty note removes the current one. */
        UpdateEditorNoteDto: {
            editorNote: string;
            /**
             * @description The note that was edited. The save is refused once the task has another
             *     one; without it, it replaces whatever is there.
             */
            replaces?: string | null;
        };
        UpdateGroupNotificationsDto: {
            /** @description Whether the member gets this group's notifications at all. */
            notifications: boolean;
        };
        /** @description Only the permissions to change; the others keep their current role. */
        UpdateGroupPermissionsDto: {
            permissions: {
                [key: string]: components["schemas"]["Role"];
            };
        };
        /** @description Only the sent settings change. */
        UpdateGroupSettingsDto: {
            name?: string | null;
            /**
             * Format: uuid
             * @description An upload from `/uploads/avatar`; `null` removes the picture.
             */
            avatarId?: string | null;
            groupType?: components["schemas"]["GroupType"] | null;
            daltonEnabled?: boolean | null;
            aiProcessing?: boolean | null;
            /**
             * @description Whether to limit how many written exams a student has on one day,
             *     whatever the school law of the group's region says.
             */
            limitsExams?: boolean | null;
            keptDays?: components["schemas"]["KeptDays"] | null;
            schoolDays?: components["schemas"]["SchoolDays"] | null;
            holidayRegion?: components["schemas"]["HolidayRegionDto"] | null;
        };
        UpdateItemDto: {
            title?: string | null;
            type?: components["schemas"]["ItemType"] | null;
            subject?: components["schemas"]["ItemSubjectDto"] | null;
            description?: string | null;
            /** Format: date-time */
            dueDate?: string | null;
            dueTime?: components["schemas"]["DueTimeDto"] | null;
            individualDates?: components["schemas"]["IndividualDatesDto"] | null;
            /**
             * Format: int16
             * @description `null` clears the exam duration.
             */
            lengthMins?: number | null;
            /**
             * @description `false` shares a private task with the group, `true` takes it back, which
             *     only its creator can, and only while nobody else has added to it.
             */
            private?: boolean | null;
            /** @description Shares the task even though one for the same subject and day exists. */
            confirmDuplicate?: boolean;
            /**
             * @description Shares the written exam even though the same students could then have
             *     more of them on the day than the group allows.
             */
            confirmExamConflict?: boolean;
            /**
             * Format: int32
             * @description The revision that was edited. The save is refused once the task has a
             *     newer one; without it, it replaces whatever is there.
             */
            revision?: number | null;
        };
        /** @description Fields left out keep their value. */
        UpdateNoteDto: {
            title?: string | null;
            subject?: components["schemas"]["ItemSubjectDto"] | null;
            content?: string | null;
            lesson?: components["schemas"]["NoteLessonDto"] | null;
        };
        UpdatePersonalizationDto: {
            personalized: boolean;
        };
        /**
         * @description The settings a request changes; omitted ones keep their stored value. Every
         *     field has a closed type, so the stored preferences stay small and readable
         *     by whatever reads them.
         */
        UpdatePreferencesDto: {
            theme?: components["schemas"]["Theme"] | null;
            language?: components["schemas"]["Locale"] | null;
            tasks?: components["schemas"]["TaskPreferencesDto"] | null;
            schedule?: components["schemas"]["SchedulePreferencesDto"] | null;
            home?: components["schemas"]["HomePreferencesDto"] | null;
            aiProcessing?: boolean | null;
            notifications?: components["schemas"]["NotificationPreferencesDto"] | null;
        };
        /** @description How others see the user. Only what is sent changes. */
        UpdateProfileDto: {
            name?: string | null;
            /**
             * Format: uuid
             * @description An upload from `/uploads/user-avatar`; `null` removes the picture.
             */
            avatarId?: string | null;
        };
        UpdateSetupDto: {
            courses: components["schemas"]["CourseSelectionDto"][];
        };
        UpdateSubjectDto: {
            name?: string | null;
            category?: components["schemas"]["SubjectCategory"] | null;
            isDalton?: boolean | null;
        };
        /**
         * @description A file uploaded for a task that is not attached yet. Its `id` is what the
         *     uploader sends to attach it.
         */
        UploadDto: components["schemas"]["FileDto"] & {
            /** Format: uuid */
            id: string;
            scan: components["schemas"]["UploadScanDto"];
        };
        /** @description The multipart form every upload sends: the file in a field named `file`. */
        UploadForm: {
            /** Format: binary */
            file: Blob;
        };
        /**
         * @description What the server accepts, so clients can refuse a selection before
         *     sending it.
         */
        UploadLimitsDto: {
            /** Format: u-int64 */
            maxFileBytes: number;
            /**
             * Format: u-int32
             * @description The longest side the server stores an image at.
             */
            maxImageDimension: number;
            attachmentsPerTask: components["schemas"]["TaskAttachmentQuotaDto"][];
            attachmentsPerNote: components["schemas"]["AttachmentQuota"];
        };
        /** @description Feedback from automated upload screening, shown to the uploader as toasts. */
        UploadScanDto: {
            /**
             * Format: int16
             * @description Clockwise degrees (`90`, `180`, or `270`) automatically applied to
             *     straighten a sideways photo; the uploader can revert it via the revert
             *     endpoint.
             */
            rotatedBy?: number | null;
            /** @description The file scored poorly on readability or sharpness. */
            lowLegibility: boolean;
            /** @description The file looks unrelated to any school task. */
            offTopic: boolean;
        };
        UserMembershipDto: {
            /** Format: uuid */
            groupId: string;
            groupName: string;
            role: components["schemas"]["MemberRole"];
            /** Format: date-time */
            joinedAt: string;
            /** @description Promoting a muted member lifts the mute. */
            muted: boolean;
            assignableRoles: components["schemas"]["MemberRole"][];
        };
        VisibilityDto: {
            archived: string[];
            kept: string[];
        };
        /**
         * @description Where a member moved a task against its natural place: into the archive,
         *     or kept in the list although it would have been archived.
         * @enum {string}
         */
        VisibilityStatus: "archived" | "kept";
        VisibilityStatusDto: {
            status: components["schemas"]["VisibilityStatus"];
        };
        /**
         * Format: date
         * @description A school week, named by its Monday. Any other day is rejected while
         *     deserializing, so a week can only ever be named one way.
         */
        WeekStart: string;
        /**
         * @description When in the week the app is used, in German local time. Each cell counts a
         *     user at most once per day, so one person reloading the app all evening
         *     does not outweigh a class opening it once.
         */
        WeeklyRhythmDto: {
            /**
             * Format: int32
             * @description Whole weeks the counts span, so every hour of the week is sampled equally often.
             */
            weeks: number;
            /** @description Rows run Monday to Sunday, columns from 0:00 to 23:00. */
            activeUsers: number[][];
        };
        WidgetEntry: {
            /**
             * @description The group's wall-clock time, `YYYY-MM-DDTHH:MM`. The device shows the
             *     entry in the group's zone, even while travelling.
             */
            at: string;
            /** @description The page of the app a tap opens. */
            path: string;
            heading?: string | null;
            rows?: components["schemas"]["WidgetRow"][] | null;
            /** Format: int64 */
            days?: number | null;
            detail?: string | null;
            holidays?: components["schemas"]["WidgetHolidays"] | null;
            note?: components["schemas"]["WidgetNote"] | null;
            /** @description Nothing is known from here on. */
            expired?: boolean;
        };
        WidgetHolidays: {
            title: string;
            detail: string;
            /**
             * Format: int64
             * @description The countdown to the first day back, for sizes with room for a large one.
             */
            days: number;
            back: string;
            date: string;
        };
        WidgetNote: {
            text: string;
            path: string;
        };
        WidgetRegistration: {
            /** @description 32 random bytes in base64url, made up by this installation. */
            token: string;
        };
        WidgetRow: {
            title: string;
            detail: string;
            label: string;
            /**
             * @description A lesson's start alone, where its whole time leaves no room for the
             *     subject.
             */
            start?: string | null;
            path: string;
            active?: boolean | null;
        };
        /**
         * @description The installed apps read this, older versions included, so a field may be
         *     added but never changed. An absent one is left out, never `null`.
         */
        WidgetTimeline: {
            timeZone: string;
            entries: components["schemas"]["WidgetEntry"][];
        };
        /**
         * @description The rows of a list from an offset on, with how many match in all, so the
         *     client can size its scrollbar before it has loaded everything.
         */
        Window_AdminGroupDto: {
            items: {
                /** Format: uuid */
                id: string;
                name: string;
                avatarUrl?: string | null;
                groupType: components["schemas"]["GroupType"];
                /** Format: uuid */
                ownerId: string;
                ownerEmail: string;
                /** Format: date-time */
                createdAt: string;
                /**
                 * Format: date-time
                 * @description Set while the group is banned.
                 */
                bannedAt?: string | null;
                /** Format: int64 */
                memberCount: number;
                /** Format: int64 */
                itemCount: number;
                /** Format: int64 */
                noteCount: number;
            }[];
            /** Format: int64 */
            total: number;
        };
        /**
         * @description The rows of a list from an offset on, with how many match in all, so the
         *     client can size its scrollbar before it has loaded everything.
         */
        Window_AdminUserDto: {
            items: {
                /** Format: uuid */
                id: string;
                email: string;
                username: string;
                isSuperadmin: boolean;
                /**
                 * Format: date-time
                 * @description Set while the account is banned.
                 */
                bannedAt?: string | null;
                /** Format: date-time */
                createdAt: string;
                /**
                 * Format: date-time
                 * @description The latest sign-in or use of the app.
                 */
                lastActiveAt?: string | null;
                /** Format: int64 */
                groupCount: number;
            }[];
            /** Format: int64 */
            total: number;
        };
    };
    responses: never;
    parameters: never;
    requestBodies: never;
    headers: never;
    pathItems: never;
}
export type AbWeek = components['schemas']['AbWeek'];
export type AbWeekStart = components['schemas']['AbWeekStart'];
export type AbWeeks = components['schemas']['AbWeeks'];
export type AcceptJoinRequestDto = components['schemas']['AcceptJoinRequestDto'];
export type AccessStatusDto = components['schemas']['AccessStatusDto'];
export type AccountAction = components['schemas']['AccountAction'];
export type AccountActionLinkDto = components['schemas']['AccountActionLinkDto'];
export type AccountActivityDto = components['schemas']['AccountActivityDto'];
export type AccountSecurityDto = components['schemas']['AccountSecurityDto'];
export type AccountSignInDto = components['schemas']['AccountSignInDto'];
export type AccountTopic = components['schemas']['AccountTopic'];
export type AddAttachmentDto = components['schemas']['AddAttachmentDto'];
export type AddNoteAttachmentDto = components['schemas']['AddNoteAttachmentDto'];
export type AdminAccessControlsDto = components['schemas']['AdminAccessControlsDto'];
export type AdminGroupDto = components['schemas']['AdminGroupDto'];
export type AdminMemberDto = components['schemas']['AdminMemberDto'];
export type AdminSystemAnnouncementDto = components['schemas']['AdminSystemAnnouncementDto'];
export type AdminTopic = components['schemas']['AdminTopic'];
export type AdminUserDetailsDto = components['schemas']['AdminUserDetailsDto'];
export type AdminUserDto = components['schemas']['AdminUserDto'];
export type AdminUserTopic = components['schemas']['AdminUserTopic'];
export type AnnouncementDto = components['schemas']['AnnouncementDto'];
export type AnnouncementSuggestionDto = components['schemas']['AnnouncementSuggestionDto'];
export type AnnouncementSuggestionRequestDto = components['schemas']['AnnouncementSuggestionRequestDto'];
export type AnswerHomeworkQuestionDto = components['schemas']['AnswerHomeworkQuestionDto'];
export type AppPlatform = components['schemas']['AppPlatform'];
export type ArchiveCheckedTasks = components['schemas']['ArchiveCheckedTasks'];
export type AttachmentDto = components['schemas']['AttachmentDto'];
export type AttachmentQuota = components['schemas']['AttachmentQuota'];
export type AttentionArea = components['schemas']['AttentionArea'];
export type AttentionItemDto = components['schemas']['AttentionItemDto'];
export type AuthorStanding = components['schemas']['AuthorStanding'];
export type AvatarUploadDto = components['schemas']['AvatarUploadDto'];
export type BackgroundJobDto = components['schemas']['BackgroundJobDto'];
export type BannedMemberDto = components['schemas']['BannedMemberDto'];
export type BinaryFile = components['schemas']['BinaryFile'];
export type BlockDuration = components['schemas']['BlockDuration'];
export type BlockNetworkDto = components['schemas']['BlockNetworkDto'];
export type BrowserKind = components['schemas']['BrowserKind'];
export type BrowserOpens = components['schemas']['BrowserOpens'];
export type CalendarFeedDto = components['schemas']['CalendarFeedDto'];
export type ChangeMemberRoleDto = components['schemas']['ChangeMemberRoleDto'];
export type ChangeMembershipRoleDto = components['schemas']['ChangeMembershipRoleDto'];
export type ClientPlatform = components['schemas']['ClientPlatform'];
export type ClientStatsDto = components['schemas']['ClientStatsDto'];
export type Concern = components['schemas']['Concern'];
export type ConnectedAgentDto = components['schemas']['ConnectedAgentDto'];
export type ConnectedAgentListDto = components['schemas']['ConnectedAgentListDto'];
export type ConnectionPoolDto = components['schemas']['ConnectionPoolDto'];
export type ConversionDto = components['schemas']['ConversionDto'];
export type CourseDto = components['schemas']['CourseDto'];
export type CourseLevels = components['schemas']['CourseLevels'];
export type CourseNames = components['schemas']['CourseNames'];
export type CourseSelectionDto = components['schemas']['CourseSelectionDto'];
export type CourseSetup = components['schemas']['CourseSetup'];
export type CourseType = components['schemas']['CourseType'];
export type CreateAnnouncementDto = components['schemas']['CreateAnnouncementDto'];
export type CreateCourseDto = components['schemas']['CreateCourseDto'];
export type CreateGroupDto = components['schemas']['CreateGroupDto'];
export type CreateItemDto = components['schemas']['CreateItemDto'];
export type CreateJoinRequestDto = components['schemas']['CreateJoinRequestDto'];
export type CreateNoteDto = components['schemas']['CreateNoteDto'];
export type CreateShareDto = components['schemas']['CreateShareDto'];
export type CreateSubjectDto = components['schemas']['CreateSubjectDto'];
export type CreatedDto = components['schemas']['CreatedDto'];
export type CurrentUserDto = components['schemas']['CurrentUserDto'];
export type DailyActivityDto = components['schemas']['DailyActivityDto'];
export type DailyEmailQuotaDto = components['schemas']['DailyEmailQuotaDto'];
export type DailyEmailsDto = components['schemas']['DailyEmailsDto'];
export type DataArchive = components['schemas']['DataArchive'];
export type DatabaseBackupDto = components['schemas']['DatabaseBackupDto'];
export type DatabaseStatsDto = components['schemas']['DatabaseStatsDto'];
export type DatabasesDto = components['schemas']['DatabasesDto'];
export type DayOffDto = components['schemas']['DayOffDto'];
export type DaysOffDto = components['schemas']['DaysOffDto'];
export type DetectedHolidayRegionDto = components['schemas']['DetectedHolidayRegionDto'];
export type DetectedScheduleConfigDto = components['schemas']['DetectedScheduleConfigDto'];
export type DeviceKind = components['schemas']['DeviceKind'];
export type DeviceOpens = components['schemas']['DeviceOpens'];
export type DiskUsageDto = components['schemas']['DiskUsageDto'];
export type DismissibleNotice = components['schemas']['DismissibleNotice'];
export type DocumentDto = components['schemas']['DocumentDto'];
export type DraftUploadForm = components['schemas']['DraftUploadForm'];
export type DueTimeDto = components['schemas']['DueTimeDto'];
export type EditorNoteDto = components['schemas']['EditorNoteDto'];
export type EmailActivityDto = components['schemas']['EmailActivityDto'];
export type EmailQuotaDto = components['schemas']['EmailQuotaDto'];
export type EmptyResult = components['schemas']['EmptyResult'];
export type ErrorBody = components['schemas']['ErrorBody'];
export type ErrorCode = components['schemas']['ErrorCode'];
export type Event = components['schemas']['Event'];
export type EventLogEntryDto = components['schemas']['EventLogEntryDto'];
export type EventLogPage = components['schemas']['EventLogPage'];
export type EventSource = components['schemas']['EventSource'];
export type ExamsPerDay = components['schemas']['ExamsPerDay'];
export type FileContentDto = components['schemas']['FileContentDto'];
export type FileDraftDto = components['schemas']['FileDraftDto'];
export type FileDraftKind = components['schemas']['FileDraftKind'];
export type FileDraftUploadDto = components['schemas']['FileDraftUploadDto'];
export type FileDto = components['schemas']['FileDto'];
export type GivenHomeworkDto = components['schemas']['GivenHomeworkDto'];
export type GoogleBreakdown = components['schemas']['GoogleBreakdown'];
export type GroupInviteDto = components['schemas']['GroupInviteDto'];
export type GroupMemberDto = components['schemas']['GroupMemberDto'];
export type GroupPermissions = components['schemas']['GroupPermissions'];
export type GroupStatusDto = components['schemas']['GroupStatusDto'];
export type GroupSummaryDto = components['schemas']['GroupSummaryDto'];
export type GroupTopic = components['schemas']['GroupTopic'];
export type GroupType = components['schemas']['GroupType'];
export type HealthDto = components['schemas']['HealthDto'];
export type HolidayAreasDto = components['schemas']['HolidayAreasDto'];
export type HolidayCountryDto = components['schemas']['HolidayCountryDto'];
export type HolidayDto = components['schemas']['HolidayDto'];
export type HolidayGroupDto = components['schemas']['HolidayGroupDto'];
export type HolidayKind = components['schemas']['HolidayKind'];
export type HolidayRegionDto = components['schemas']['HolidayRegionDto'];
export type HolidaySubdivisionDto = components['schemas']['HolidaySubdivisionDto'];
export type HomePreferencesDto = components['schemas']['HomePreferencesDto'];
export type HomeworkAnswer = components['schemas']['HomeworkAnswer'];
export type HomeworkQuestionDto = components['schemas']['HomeworkQuestionDto'];
export type ImageDto = components['schemas']['ImageDto'];
export type ImportedLessonDto = components['schemas']['ImportedLessonDto'];
export type ImportedScheduleDto = components['schemas']['ImportedScheduleDto'];
export type IndividualDatesDto = components['schemas']['IndividualDatesDto'];
export type InitializeResult = components['schemas']['InitializeResult'];
export type InviteAcceptedDto = components['schemas']['InviteAcceptedDto'];
export type InviteCreatedDto = components['schemas']['InviteCreatedDto'];
export type InvitePreviewDto = components['schemas']['InvitePreviewDto'];
export type IpLocation = components['schemas']['IpLocation'];
export type ItemCategory = components['schemas']['ItemCategory'];
export type ItemCompletionsDto = components['schemas']['ItemCompletionsDto'];
export type ItemDto = components['schemas']['ItemDto'];
export type ItemEditorDto = components['schemas']['ItemEditorDto'];
export type ItemIdsDto = components['schemas']['ItemIdsDto'];
export type ItemListDto = components['schemas']['ItemListDto'];
export type ItemSubjectDto = components['schemas']['ItemSubjectDto'];
export type ItemType = components['schemas']['ItemType'];
export type JoinRequestAcceptedDto = components['schemas']['JoinRequestAcceptedDto'];
export type JoinRequestDto = components['schemas']['JoinRequestDto'];
export type JoinRequestStatus = components['schemas']['JoinRequestStatus'];
export type KeptDays = components['schemas']['KeptDays'];
export type KnownHomework = components['schemas']['KnownHomework'];
export type LessonDto = components['schemas']['LessonDto'];
export type LessonHomeworkDto = components['schemas']['LessonHomeworkDto'];
export type LinkedProviderDto = components['schemas']['LinkedProviderDto'];
export type Locale = components['schemas']['Locale'];
export type LocalizedNameDto = components['schemas']['LocalizedNameDto'];
export type LogoutDto = components['schemas']['LogoutDto'];
export type MarkAnnouncementsReadDto = components['schemas']['MarkAnnouncementsReadDto'];
export type McpResult = components['schemas']['McpResult'];
export type MemberRole = components['schemas']['MemberRole'];
export type MetricPoint = components['schemas']['MetricPoint'];
export type MfaStatusDto = components['schemas']['MfaStatusDto'];
export type MoveTimetableDto = components['schemas']['MoveTimetableDto'];
export type NetworkBlockDto = components['schemas']['NetworkBlockDto'];
export type NoteDto = components['schemas']['NoteDto'];
export type NoteLessonDto = components['schemas']['NoteLessonDto'];
export type NoteListDto = components['schemas']['NoteListDto'];
export type NoteSummaryDto = components['schemas']['NoteSummaryDto'];
export type NotificationPreferencesDto = components['schemas']['NotificationPreferencesDto'];
export type NowMarkerTime = components['schemas']['NowMarkerTime'];
export type OfficeFormat = components['schemas']['OfficeFormat'];
export type Outcome = components['schemas']['Outcome'];
export type PageLoadDto = components['schemas']['PageLoadDto'];
export type PasskeyList = components['schemas']['PasskeyList'];
export type PasskeySummary = components['schemas']['PasskeySummary'];
export type PastCoursesDto = components['schemas']['PastCoursesDto'];
export type PdfDto = components['schemas']['PdfDto'];
export type Permission = components['schemas']['Permission'];
export type PlatformOpens = components['schemas']['PlatformOpens'];
export type PlatformTopic = components['schemas']['PlatformTopic'];
export type PreferencesDto = components['schemas']['PreferencesDto'];
export type ProtectedResourceDto = components['schemas']['ProtectedResourceDto'];
export type PushPlatform = components['schemas']['PushPlatform'];
export type PushRegistration = components['schemas']['PushRegistration'];
export type RecapDaysDto = components['schemas']['RecapDaysDto'];
export type RegionHolidayDto = components['schemas']['RegionHolidayDto'];
export type RenamePasskeyDto = components['schemas']['RenamePasskeyDto'];
export type ReplaceScheduleDto = components['schemas']['ReplaceScheduleDto'];
export type ReportAction = components['schemas']['ReportAction'];
export type ReportCategory = components['schemas']['ReportCategory'];
export type ReportDecisionDto = components['schemas']['ReportDecisionDto'];
export type ReportDto = components['schemas']['ReportDto'];
export type ReportItemDto = components['schemas']['ReportItemDto'];
export type ReportNoteDto = components['schemas']['ReportNoteDto'];
export type ReportPageDto = components['schemas']['ReportPageDto'];
export type ReportShareDto = components['schemas']['ReportShareDto'];
export type ReportStatus = components['schemas']['ReportStatus'];
export type ReportType = components['schemas']['ReportType'];
export type ReportedTaskDto = components['schemas']['ReportedTaskDto'];
export type Role = components['schemas']['Role'];
export type RpcError = components['schemas']['RpcError'];
export type RpcId = components['schemas']['RpcId'];
export type RpcOutcome = components['schemas']['RpcOutcome'];
export type RpcRequest = components['schemas']['RpcRequest'];
export type RpcResponse = components['schemas']['RpcResponse'];
export type SaveAbWeeksDto = components['schemas']['SaveAbWeeksDto'];
export type SaveDayOffDto = components['schemas']['SaveDayOffDto'];
export type SaveShortDaysDto = components['schemas']['SaveShortDaysDto'];
export type SaveSystemAnnouncementDto = components['schemas']['SaveSystemAnnouncementDto'];
export type SavedScheduleDto = components['schemas']['SavedScheduleDto'];
export type ScheduleConfigDto = components['schemas']['ScheduleConfigDto'];
export type ScheduleDto = components['schemas']['ScheduleDto'];
export type ScheduleLessonDto = components['schemas']['ScheduleLessonDto'];
export type SchedulePreferencesDto = components['schemas']['SchedulePreferencesDto'];
export type ScheduleSubDto = components['schemas']['ScheduleSubDto'];
export type ScheduleTimesDto = components['schemas']['ScheduleTimesDto'];
export type SchoolDays = components['schemas']['SchoolDays'];
export type SchoolRules = components['schemas']['SchoolRules'];
export type SecondFactorBreakdown = components['schemas']['SecondFactorBreakdown'];
export type SecurityAnomaliesDto = components['schemas']['SecurityAnomaliesDto'];
export type ServerCapabilities = components['schemas']['ServerCapabilities'];
export type ServerInfo = components['schemas']['ServerInfo'];
export type ServerLoadDto = components['schemas']['ServerLoadDto'];
export type ServerMetricsDto = components['schemas']['ServerMetricsDto'];
export type SessionApp = components['schemas']['SessionApp'];
export type SessionInfo = components['schemas']['SessionInfo'];
export type SessionListDto = components['schemas']['SessionListDto'];
export type SetHolidayDto = components['schemas']['SetHolidayDto'];
export type ShareDto = components['schemas']['ShareDto'];
export type ShareListDto = components['schemas']['ShareListDto'];
export type SharedContentDto = components['schemas']['SharedContentDto'];
export type SharedNoteDto = components['schemas']['SharedNoteDto'];
export type SharedTaskDto = components['schemas']['SharedTaskDto'];
export type ShortDayTimesDto = components['schemas']['ShortDayTimesDto'];
export type ShortDaysDto = components['schemas']['ShortDaysDto'];
export type SignInMethods = components['schemas']['SignInMethods'];
export type SlowQueryDto = components['schemas']['SlowQueryDto'];
export type SolutionLength = components['schemas']['SolutionLength'];
export type SolutionStreamEvent = components['schemas']['SolutionStreamEvent'];
export type StartAccountActionDto = components['schemas']['StartAccountActionDto'];
export type StatsDto = components['schemas']['StatsDto'];
export type SubjectCategory = components['schemas']['SubjectCategory'];
export type SubjectDto = components['schemas']['SubjectDto'];
export type SubstitutionDto = components['schemas']['SubstitutionDto'];
export type SuggestedLessonChangeDto = components['schemas']['SuggestedLessonChangeDto'];
export type SuggestedScheduleChangesDto = components['schemas']['SuggestedScheduleChangesDto'];
export type SuggestionsDto = components['schemas']['SuggestionsDto'];
export type SuspiciousNetworkDto = components['schemas']['SuspiciousNetworkDto'];
export type SystemAnnouncementDto = components['schemas']['SystemAnnouncementDto'];
export type SystemAnnouncementStatus = components['schemas']['SystemAnnouncementStatus'];
export type TableStatsDto = components['schemas']['TableStatsDto'];
export type TargetedAccountDto = components['schemas']['TargetedAccountDto'];
export type TaskAttachmentQuotaDto = components['schemas']['TaskAttachmentQuotaDto'];
export type TaskPreferencesDto = components['schemas']['TaskPreferencesDto'];
export type TextContent = components['schemas']['TextContent'];
export type Theme = components['schemas']['Theme'];
export type TimetableDto = components['schemas']['TimetableDto'];
export type TimetablesDto = components['schemas']['TimetablesDto'];
export type ToolAnnotations = components['schemas']['ToolAnnotations'];
export type ToolCallResult = components['schemas']['ToolCallResult'];
export type ToolDescription = components['schemas']['ToolDescription'];
export type ToolList = components['schemas']['ToolList'];
export type ToolsCapability = components['schemas']['ToolsCapability'];
export type TransferOwnershipDto = components['schemas']['TransferOwnershipDto'];
export type UpdateAccessControlsDto = components['schemas']['UpdateAccessControlsDto'];
export type UpdateCourseDto = components['schemas']['UpdateCourseDto'];
export type UpdateEditorNoteDto = components['schemas']['UpdateEditorNoteDto'];
export type UpdateGroupNotificationsDto = components['schemas']['UpdateGroupNotificationsDto'];
export type UpdateGroupPermissionsDto = components['schemas']['UpdateGroupPermissionsDto'];
export type UpdateGroupSettingsDto = components['schemas']['UpdateGroupSettingsDto'];
export type UpdateItemDto = components['schemas']['UpdateItemDto'];
export type UpdateNoteDto = components['schemas']['UpdateNoteDto'];
export type UpdatePersonalizationDto = components['schemas']['UpdatePersonalizationDto'];
export type UpdatePreferencesDto = components['schemas']['UpdatePreferencesDto'];
export type UpdateProfileDto = components['schemas']['UpdateProfileDto'];
export type UpdateSetupDto = components['schemas']['UpdateSetupDto'];
export type UpdateSubjectDto = components['schemas']['UpdateSubjectDto'];
export type UploadDto = components['schemas']['UploadDto'];
export type UploadForm = components['schemas']['UploadForm'];
export type UploadLimitsDto = components['schemas']['UploadLimitsDto'];
export type UploadScanDto = components['schemas']['UploadScanDto'];
export type UserMembershipDto = components['schemas']['UserMembershipDto'];
export type VisibilityDto = components['schemas']['VisibilityDto'];
export type VisibilityStatus = components['schemas']['VisibilityStatus'];
export type VisibilityStatusDto = components['schemas']['VisibilityStatusDto'];
export type WeekStart = components['schemas']['WeekStart'];
export type WeeklyRhythmDto = components['schemas']['WeeklyRhythmDto'];
export type WidgetEntry = components['schemas']['WidgetEntry'];
export type WidgetHolidays = components['schemas']['WidgetHolidays'];
export type WidgetNote = components['schemas']['WidgetNote'];
export type WidgetRegistration = components['schemas']['WidgetRegistration'];
export type WidgetRow = components['schemas']['WidgetRow'];
export type WidgetTimeline = components['schemas']['WidgetTimeline'];
export type WindowAdminGroupDto = components['schemas']['Window_AdminGroupDto'];
export type WindowAdminUserDto = components['schemas']['Window_AdminUserDto'];
export type $defs = Record<string, never>;
export interface operations {
    list_announcements: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AnnouncementDto"][];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    mark_announcements_read: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["MarkAnnouncementsReadDto"];
            };
        };
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    create_announcement: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CreateAnnouncementDto"];
            };
        };
        responses: {
            /** @description Created */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AnnouncementDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    suggest_announcement: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["AnnouncementSuggestionRequestDto"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AnnouncementSuggestionDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    delete_announcement: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_group: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["GroupSummaryDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    delete_group: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    record_visit: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    leave_group: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_members: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["GroupMemberDto"][];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    create_invite: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Created */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["InviteCreatedDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_banned_users: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["BannedMemberDto"][];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    revert_ban: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
                user_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_invites: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["GroupInviteDto"][];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    ensure_shared_invite: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["GroupInviteDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    revoke_invite: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    change_member_role: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
                user_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ChangeMemberRoleDto"];
            };
        };
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    mute_member: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
                user_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    unmute_member: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
                user_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    remove_member: {
        parameters: {
            query?: {
                /** @description Also keeps the member from joining again. */
                ban?: boolean;
            };
            header?: never;
            path: {
                group_id: string;
                user_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    transfer_ownership: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["TransferOwnershipDto"];
            };
        };
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    update_group_settings: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["UpdateGroupSettingsDto"];
            };
        };
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_permissions: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["GroupPermissions"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    update_permissions: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["UpdateGroupPermissionsDto"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["GroupPermissions"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_group_holidays: {
        parameters: {
            query: {
                year: number;
            };
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HolidayDto"][];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_days_off: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["DaysOffDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    add_day_off: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SaveDayOffDto"];
            };
        };
        responses: {
            /** @description Created */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["DayOffDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    update_day_off: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SaveDayOffDto"];
            };
        };
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    delete_day_off: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    set_holiday: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SetHolidayDto"];
            };
        };
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_items: {
        parameters: {
            query?: {
                /** @description Every category when left out. */
                category?: components["schemas"]["ItemCategory"];
                /** @description Every type when left out. */
                type?: components["schemas"]["ItemType"];
                /** @description The archive instead of the current tasks. */
                archived?: boolean;
                subjectId?: string;
                hideChecked?: boolean;
                /** @description Leaves out tasks of courses the member does not take. */
                personalized?: boolean;
            };
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ItemListDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    create_item: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CreateItemDto"];
            };
        };
        responses: {
            /** @description Created */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CreatedDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_item_completions: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ItemCompletionsDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_item_by_id: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ItemDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    delete_item: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    update_item: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["UpdateItemDto"];
            };
        };
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    update_item_note: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["UpdateEditorNoteDto"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["EditorNoteDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    add_attachment: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["AddAttachmentDto"];
            };
        };
        responses: {
            /** @description Created */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AttachmentDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    remove_attachment: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
                id: string;
                attachment_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_notes: {
        parameters: {
            query?: {
                /**
                 * @description Leaves out notes of courses the member does not take. In an Abitur group,
                 *     those of the other courses of a level they take stay in.
                 */
                personalized?: boolean;
                /** @description Gives every excerpt the note's whole text, for searching it. */
                fullText?: boolean;
            };
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["NoteListDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    create_note: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CreateNoteDto"];
            };
        };
        responses: {
            /** @description Created */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CreatedDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_note: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["NoteDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    delete_note: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    update_note: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["UpdateNoteDto"];
            };
        };
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    add_note_attachment: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["AddNoteAttachmentDto"];
            };
        };
        responses: {
            /** @description Created */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AttachmentDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    remove_note_attachment: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
                id: string;
                attachment_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    report_item: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ReportItemDto"];
            };
        };
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    report_note: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ReportNoteDto"];
            };
        };
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_timetables: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["TimetablesDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_schedule: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ScheduleDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_subs: {
        parameters: {
            query?: {
                from?: components["schemas"]["WeekStart"];
                to?: components["schemas"]["WeekStart"];
            };
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SubstitutionDto"][];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_subjects: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SubjectDto"][];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    add_short_days: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SaveShortDaysDto"];
            };
        };
        responses: {
            /** @description Created */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ShortDaysDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    update_short_days: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SaveShortDaysDto"];
            };
        };
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    delete_short_days: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_calendar_feed: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CalendarFeedDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    renew_calendar_feed: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CalendarFeedDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    remove_calendar_feed: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_subjects_admin: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SubjectDto"][];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    create_subject: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CreateSubjectDto"];
            };
        };
        responses: {
            /** @description Created */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SubjectDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    delete_subject: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    update_subject: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["UpdateSubjectDto"];
            };
        };
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    create_course: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
                subject_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CreateCourseDto"];
            };
        };
        responses: {
            /** @description Created */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CourseDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    delete_course: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    update_course: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["UpdateCourseDto"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CourseDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_timetables_admin: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["TimetablesDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    delete_timetable: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    move_timetable: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["MoveTimetableDto"];
            };
        };
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_schedule_admin: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ScheduleDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    replace_schedule_admin: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ReplaceScheduleDto"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SavedScheduleDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    save_schedule_times: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ScheduleTimesDto"];
            };
        };
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    save_ab_weeks: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SaveAbWeeksDto"];
            };
        };
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_schedule_subs_admin: {
        parameters: {
            query?: {
                from?: components["schemas"]["WeekStart"];
                to?: components["schemas"]["WeekStart"];
            };
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SubstitutionDto"][];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    save_schedule_sub: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ScheduleSubDto"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SubstitutionDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    delete_schedule_sub: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_shares: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ShareListDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    share_item: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CreateShareDto"];
            };
        };
        responses: {
            /** @description Created */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    stop_sharing_item: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    share_note: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CreateShareDto"];
            };
        };
        responses: {
            /** @description Created */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    stop_sharing_note: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    withdraw_share: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
                token: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_suggestions: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SuggestionsDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_lesson_homework: {
        parameters: {
            query: {
                lessonId: string;
                date: string;
            };
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["LessonHomeworkDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    answer_homework_question: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["AnswerHomeworkQuestionDto"];
            };
        };
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_given_homework: {
        parameters: {
            query: {
                from: string;
                to: string;
            };
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["GivenHomeworkDto"][];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    recap_days: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["RecapDaysDto"];
            };
        };
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    reset_setup: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    update_setup: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["UpdateSetupDto"];
            };
        };
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    update_personalization: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["UpdatePersonalizationDto"];
            };
        };
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    update_group_notifications: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["UpdateGroupNotificationsDto"];
            };
        };
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    set_visibility: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["VisibilityStatusDto"];
            };
        };
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    remove_visibility: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    check_item: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    uncheck_item: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    pin_item: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    unpin_item: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_access_status: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AccessStatusDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    list_system_announcements: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SystemAnnouncementDto"][];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    mark_system_announcements_read: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["MarkAnnouncementsReadDto"];
            };
        };
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    login: {
        parameters: {
            query?: {
                /** @description The app's path to open once signed in. */
                returnTo?: string;
                /** @description Opens the sign-up instead of the sign-in, such as for an invite. */
                signUp?: boolean;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Redirect to the authorization server */
            303: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    callback: {
        parameters: {
            query?: {
                code?: string;
                state?: string;
                iss?: string;
                error?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Redirect into the app */
            303: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    refresh: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    logout: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["LogoutDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_sign_in_methods: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SignInMethods"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    remove_password: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    logout_all_others: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    list_sessions: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SessionListDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    revoke_session: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                family_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_me: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CurrentUserDto"] | null;
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    delete_me: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_mfa_status: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MfaStatusDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    deactivate_mfa: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    list_passkeys: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PasskeyList"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    remove_passkey: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    rename_passkey: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["RenamePasskeyDto"];
            };
        };
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    unlink_google_account: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    unlink_apple_account: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_linked_providers: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["LinkedProviderDto"][];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    start_account_action: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["StartAccountActionDto"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AccountActionLinkDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    list_connected_agents: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ConnectedAgentListDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    disconnect_agent: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                client_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    refuse_mcp_stream: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Only POST is served */
            405: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    handle_mcp: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["RpcRequest"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["RpcResponse"];
                };
            };
            /** @description A notification, acknowledged */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_protected_resource: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProtectedResourceDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_protected_resource_root: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProtectedResourceDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    update_profile: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["UpdateProfileDto"];
            };
        };
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    update_preferences: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["UpdatePreferencesDto"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PreferencesDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    dismiss_notice: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                notice: components["schemas"]["DismissibleNotice"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_checks: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ItemIdsDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_pins: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ItemIdsDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_visibility: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["VisibilityDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    log_page_load: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: {
            content: {
                "application/json": components["schemas"]["PageLoadDto"] | null;
            };
        };
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    register: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PushRegistration"];
            };
        };
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    unregister: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    register_widgets: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["WidgetRegistration"];
            };
        };
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_widget_timeline: {
        parameters: {
            query: {
                groupId: string;
                /** @description The app's language on this device. */
                language: components["schemas"]["Locale"];
                /** @description Whether the device shows the time with AM and PM. */
                hour12?: boolean;
            };
            header?: never;
            path: {
                kind: "holidays" | "schedule" | "tasks";
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["WidgetTimeline"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    reset_suggestions: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    export_data: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The archive */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/zip": components["schemas"]["DataArchive"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    create_group: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CreateGroupDto"];
            };
        };
        responses: {
            /** @description Created */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CreatedDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_groups_status: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["GroupStatusDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_invite: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                token: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["InvitePreviewDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_invite_link_preview: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                token: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "text/html": string;
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    accept_invite: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                token: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["InviteAcceptedDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    create_join_request: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CreateJoinRequestDto"];
            };
        };
        responses: {
            /** @description Created */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_join_request: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                token: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["JoinRequestDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_join_request_link_preview: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                token: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "text/html": string;
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    allow_join_request: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                token: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    accept_join_request: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                token: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["AcceptJoinRequestDto"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["JoinRequestAcceptedDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_countries: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HolidayCountryDto"][];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_areas: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description ISO 3166-1 alpha-2 */
                country: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HolidayAreasDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    detect_region: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["DetectedHolidayRegionDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_school_rules: {
        parameters: {
            query?: {
                country?: string;
                subdivision?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SchoolRules"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_calendar_file: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description The feed's secret followed by `.ics`. */
                file: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "text/calendar": string;
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_share: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                token: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ShareDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_share_link_preview: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                token: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "text/html": string;
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    report_share: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                token: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ReportShareDto"];
            };
        };
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_attention: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AttentionItemDto"][];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_stats: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["StatsDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_daily_activity: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["DailyActivityDto"][];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_weekly_rhythm: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["WeeklyRhythmDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_account_security: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AccountSecurityDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_account_activity: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AccountActivityDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_client_stats: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ClientStatsDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_server_metrics: {
        parameters: {
            query: {
                range: "1h" | "24h" | "7d" | "28d";
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ServerMetricsDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_email_activity: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["EmailActivityDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_email_quota: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["EmailQuotaDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_background_jobs: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["BackgroundJobDto"][];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_databases: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["DatabasesDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_events: {
        parameters: {
            query?: {
                /** @description Entries about this account as well as those it caused. */
                userId?: string;
                source?: components["schemas"]["EventSource"];
                /** @description The part of a type before its first colon, such as `auth`. */
                category?: string;
                type?: string;
                outcome?: components["schemas"]["Outcome"];
                /** @description An address or a network in CIDR notation. */
                ip?: string;
                groupId?: string;
                /** @description Inclusive. */
                from?: string;
                /** @description Exclusive. */
                to?: string;
                search?: string;
                order?: "asc" | "desc";
                /** @description Where the previous page ended; left out for the first page. */
                cursor?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["EventLogPage"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    list_admin_groups: {
        parameters: {
            query?: {
                offset?: number;
                limit?: number;
                search?: string;
                type?: "all" | "regular" | "abitur";
                status?: "all" | "active" | "banned";
                sort?: "createdAt" | "name" | "memberCount" | "itemCount";
                order?: "asc" | "desc";
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Window_AdminGroupDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_admin_group: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AdminGroupDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    delete_admin_group: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_group_members: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AdminMemberDto"][];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    ban_group: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    unban_group: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    list_admin_users: {
        parameters: {
            query?: {
                offset?: number;
                limit?: number;
                search?: string;
                status?: "all" | "active" | "banned" | "superadmin";
                sort?: "createdAt" | "lastActiveAt" | "email";
                order?: "asc" | "desc";
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Window_AdminUserDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_admin_user: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AdminUserDetailsDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    delete_admin_user: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_user_memberships: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["UserMembershipDto"][];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    change_membership_role: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description The member. */
                id: string;
                group_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ChangeMembershipRoleDto"];
            };
        };
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    ban_user: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    unban_user: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    reset_user_mfa: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    list_user_sessions: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SessionInfo"][];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    sign_out_user: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    sign_out_user_session: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description The user. */
                id: string;
                session_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_reports: {
        parameters: {
            query?: {
                status?: "open" | "upheld" | "dismissed";
                /** @description Left out for both. */
                source?: "member" | "automatic";
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ReportPageDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    decide_report: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ReportDecisionDto"];
            };
        };
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_security_anomalies: {
        parameters: {
            query: {
                range: "24h" | "7d";
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SecurityAnomaliesDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    list_network_blocks: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["NetworkBlockDto"][];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    block_network: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["BlockNetworkDto"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["NetworkBlockDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    unblock_network: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    list_admin_system_announcements: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AdminSystemAnnouncementDto"][];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    create_system_announcement: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SaveSystemAnnouncementDto"];
            };
        };
        responses: {
            /** @description Created */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CreatedDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    update_system_announcement: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SaveSystemAnnouncementDto"];
            };
        };
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    delete_system_announcement: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    get_access_controls: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AdminAccessControlsDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    update_access_controls: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["UpdateAccessControlsDto"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AdminAccessControlsDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    upload_attachment: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "multipart/form-data": components["schemas"]["UploadForm"];
            };
        };
        responses: {
            /** @description Created */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["UploadDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    draft_upload: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "multipart/form-data": components["schemas"]["DraftUploadForm"];
            };
        };
        responses: {
            /** @description Created */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["FileDraftUploadDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    replace_group_avatar: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "multipart/form-data": components["schemas"]["UploadForm"];
            };
        };
        responses: {
            /** @description Created */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AvatarUploadDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    revert_attachment_rotation: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["UploadDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    generate_item_solution: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description One `SolutionStreamEvent` per line (NDJSON); empty lines keep the connection alive */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/x-ndjson": components["schemas"]["SolutionStreamEvent"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    import_schedule_image: {
        parameters: {
            query?: {
                /**
                 * @description The timetable whose times fill in what the image does not show; today's
                 *     by default.
                 */
                timetable_id?: string;
            };
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "multipart/form-data": components["schemas"]["UploadForm"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ImportedScheduleDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    upload_group_avatar: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "multipart/form-data": components["schemas"]["UploadForm"];
            };
        };
        responses: {
            /** @description Created */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AvatarUploadDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    upload_user_avatar: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "multipart/form-data": components["schemas"]["UploadForm"];
            };
        };
        responses: {
            /** @description Created */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AvatarUploadDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    upload_limits: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["UploadLimitsDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    events: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description One `Event` per line (NDJSON); empty lines keep the connection alive */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/x-ndjson": components["schemas"]["Event"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    public_events: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description One `Event` per line (NDJSON); empty lines keep the connection alive */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/x-ndjson": components["schemas"]["Event"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    invite_events: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                token: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description One `Event` per line (NDJSON); empty lines keep the connection alive */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/x-ndjson": components["schemas"]["Event"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    share_events: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                token: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description One `Event` per line (NDJSON); empty lines keep the connection alive */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/x-ndjson": components["schemas"]["Event"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    join_request_events: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                token: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description One `Event` per line (NDJSON); empty lines keep the connection alive */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/x-ndjson": components["schemas"]["Event"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
    health: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HealthDto"];
                };
            };
            /** @description The request failed */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
                };
            };
        };
    };
}
