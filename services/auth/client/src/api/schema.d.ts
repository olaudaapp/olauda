// Generated from server/openapi.json by scripts/generate-api-types.mjs.
// Do not edit; run `pnpm api:types` after changing the authorization server.

export interface paths {
    "/.well-known/openid-configuration": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["discovery"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/.well-known/oauth-authorization-server": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * The same metadata where OAuth clients without OpenID Connect look for it
         *     (RFC 8414), as the AI assistants connecting through MCP do.
         */
        get: operations["authorization_server_metadata"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/.well-known/jwks.json": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["jwks"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/authorize": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Answers an authorization request with a code right away when the browser
         *     is signed in, and parks it for the auth client otherwise.
         */
        get: operations["authorize"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/authorize/resume": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Where the auth client sends the browser once the user signed in. */
        get: operations["resume_authorization"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/token": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["token"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/revoke": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Always answers 200 for a well-formed request: whether the token existed is
         *     none of the caller's business (RFC 7009 section 2.2).
         */
        post: operations["revoke"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/userinfo": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["userinfo"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/logout": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Ends the browser's session here and the client session the ID token hint
         *     names, then sends the browser to where the client asked to go.
         */
        get: operations["logout"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/oauth/register": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Dynamic Client Registration (RFC 7591) for AI assistants. Answers in the
         *     RFC's own error format, which MCP clients read. Not at `/register`, which
         *     is the auth client's sign-up page on the same origin.
         */
        post: operations["register_client"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/mfa/verify": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["verify_mfa"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/mfa/passkey/challenge": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["start_mfa_passkey"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/mfa/passkey/verify": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["verify_mfa_passkey"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/register": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Stores the sign-up and mails its confirmation code. */
        post: operations["register"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/verify/resend": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Answers the same whether or not a code was sent, so it reveals nothing
         *     about the address.
         */
        post: operations["resend_verification"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/forgot": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Answers the same whether or not the address has an account. */
        post: operations["forgot_password"];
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
        get?: never;
        put?: never;
        /**
         * Signs in with email and password. An account with two-factor
         *     authentication gets a pending sign-in instead of a session.
         */
        post: operations["login"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/verify": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Entering the emailed code with the password chosen at sign-up creates the
         *     account and signs it in.
         */
        post: operations["confirm_sign_up"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/reset/verify": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Trades the emailed code for the token that sets the new password. */
        post: operations["verify_reset_token"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/reset": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["reset_password"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/access": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Whether sign-ups are open and whether the platform is shut down. */
        get: operations["get_access_status"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/mfa/challenge": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Tells the sign-in page whether to offer a passkey besides the code. Only
         *     whoever already passed the first factor can ask.
         */
        get: operations["get_mfa_challenge"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/mfa/cancel": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["cancel_mfa"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/passkey/challenge": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Starts a sign-in with any passkey the browser holds for this site. */
        post: operations["start_sign_in"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/passkey/verify": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["finish_sign_in"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/pending-signup": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * The sign-up a callback left waiting for the terms, so the user sees which
         *     address it is for. It is never part of the redirect: addresses would end up
         *     in browser histories and logs.
         */
        get: operations["get_pending_sign_up"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/google": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Sends the browser to Google to sign in at the auth client. */
        get: operations["initiate_google_oauth"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/google/signup": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Finishes a Google sign-up the callback could not complete on its own: the
         *     user has to accept the terms before an account is created.
         */
        post: operations["sign_up_with_google"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/google/callback": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Where Google sends the browser back; it always redirects onwards, with the
         *     outcome in the query.
         */
        get: operations["handle_google_callback"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/apple": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Sends the browser to Apple to sign in at the auth client. */
        get: operations["initiate_apple_oauth"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/apple/signup": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Finishes an Apple sign-up, as for Google. */
        post: operations["sign_up_with_apple"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/apple/callback": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Where Apple's answer arrives as a navigation; it always redirects onwards,
         *     with the outcome in the query.
         */
        get: operations["handle_apple_callback"];
        put?: never;
        /**
         * Apple posts its answer from its own site, and a cross-site post brings
         *     none of the `SameSite=Lax` cookies the round trip needs. Sent on as a
         *     navigation to the same address, the answer arrives with them.
         */
        post: operations["receive_apple_answer"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/account-action/confirm/password": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["confirm_with_password"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/account-action/confirm/passkey/start": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["start_passkey_confirmation"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/account-action/confirm/passkey/finish": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["confirm_with_passkey"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/account-action/confirm/google": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Sends the browser to Google to confirm who the user is; it returns to
         *     the action's page.
         */
        get: operations["confirm_with_google"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/account-action/confirm/apple": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Sends the browser to Apple to confirm who the user is; it returns to the
         *     action's page.
         */
        get: operations["confirm_with_apple"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/account-action/confirm/second-factor": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** The second factor of an account that Google or Apple just confirmed. */
        post: operations["confirm_second_factor"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/account-action/password": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Every other session ends; this one continues. */
        post: operations["change_password"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/account-action/password/code": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Mails the code that lets a passwordless account set its first password. */
        post: operations["request_password_setup_code"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/account-action/password/first": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Every other session ends; this one continues. */
        post: operations["set_first_password"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/account-action/email": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Only a code asked for in this session changes the address, which already
         *     needed a confirmed session. Sessions and sign-in methods stay.
         */
        post: operations["change_email"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/account-action/email/code": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Mails a code to the new address. A new address is a way into the account,
         *     so this needs a confirmed session. An address that already has an account
         *     is answered the same way.
         */
        post: operations["request_email_change_code"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/account-action/two-factor/setup": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Shows a new secret, so it needs a confirmed session: otherwise a stolen
         *     session could tie the account to the thief's authenticator.
         */
        post: operations["set_up_two_factor"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/account-action/two-factor/activate": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Only a secret from a recent setup can be turned on, which already needed
         *     a confirmed session. Every other session ends.
         */
        post: operations["turn_on_two_factor"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/account-action/recovery-codes": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["replace_recovery_codes"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/account-action/passkey/start": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * A new passkey is a lasting way in, so adding one needs a confirmed
         *     session: otherwise a stolen session could outlive its own revocation.
         *     Finishing only redeems the registration started here.
         */
        post: operations["start_passkey_registration"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/account-action/passkey/finish": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["finish_passkey_registration"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/account-action/google/link": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * A linked Google account is a lasting way in, so it needs a confirmed
         *     session. The browser returns to the action's page.
         */
        get: operations["link_google"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/account-action/apple/link": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Links an Apple Account, as for Google. */
        get: operations["link_apple"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/account-action": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Redeems the ticket of the link once, for this browser, and opens the
         *     action's page without the ticket in its address.
         */
        get: operations["open_account_action"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/account-action/state": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get_account_action"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/account-action/exit": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Ends the action, done or cancelled, and says where its outcome goes. */
        post: operations["exit_account_action"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/consent/{request_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * What an assistant asks for, shown before the user connects it. Answers
         *     `AUTH_REQUIRED` when the browser has to sign in first, and 404 once the
         *     request expired.
         */
        get: operations["get_consent_request"];
        put?: never;
        /**
         * Connects the assistant or refuses it, and names where the browser goes:
         *     back to the assistant either way.
         */
        post: operations["decide_consent"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/health": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Answers as soon as the server takes requests. */
        get: operations["health"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/internal/auth/me": {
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
         * Deletes the account. The API calls this once it has checked that the
         *     account may go, and deletes the user's data after it.
         */
        delete: operations["delete_account"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/internal/auth/password": {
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
    "/internal/auth/sign-in-methods": {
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
    "/internal/auth/logout-others": {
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
    "/internal/auth/sessions": {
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
    "/internal/auth/sessions/{family_id}": {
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
    "/internal/mfa/deactivate": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["deactivate"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/internal/mfa/status": {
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
    "/internal/passkeys": {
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
    "/internal/passkeys/{id}": {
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
    "/internal/auth/google/unlink": {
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
    "/internal/auth/apple/unlink": {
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
    "/internal/auth/providers": {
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
    "/internal/account-actions": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * The link the API asked for: the page of the action, for the user and
         *     session the API acts for.
         */
        post: operations["start_account_action"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/internal/agents": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["list_connected_agents"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/internal/agents/{client_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete: operations["disconnect_agent"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/internal/network-blocks": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** The blocks that hold now, newest first. */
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
    "/internal/network-blocks/{id}": {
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
    "/internal/accounts/{user_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** What the API copies when it first sees the account. */
        get: operations["get_profile"];
        put?: never;
        post?: never;
        delete: operations["delete_account_by_admin"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/internal/accounts/{user_id}/language": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put: operations["set_language"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/internal/auth/export": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * The credentials part of the user's data export. An export holds every
         *     way into the account, so it needs a recent sign-in.
         */
        get: operations["get_credentials_export"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/internal/accounts/{user_id}/suspension": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put: operations["suspend_account"];
        post?: never;
        delete: operations["lift_suspension"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/internal/accounts/{user_id}/two-factor": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete: operations["reset_two_factor"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/internal/accounts/{user_id}/sessions": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["list_account_sessions"];
        put?: never;
        post?: never;
        /**
         * Ends every session and browser sign-in of the account, AI assistants
         *     included, without suspending it.
         */
        delete: operations["end_account_sessions"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/internal/accounts/{user_id}/sessions/{family_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete: operations["end_account_session"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/internal/accounts/{user_id}/sign-in": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** How the account signs in, for support. */
        get: operations["get_account_sign_in"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/internal/stats/account-security": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get_security_stats"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/internal/stats/sign-ins": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["get_sign_in_days"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/internal/access-controls": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put: operations["set_access_controls"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/internal/events/search": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** A page of the security events, for the superadmins' event log. */
        post: operations["search_events"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/internal/background-jobs": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** How far the scheduled jobs are behind, for the superadmin overview. */
        get: operations["get_job_backlog"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/internal/alert-emails": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Emails the superadmins what needs their attention. The API knows what and
         *     who they are, this server their addresses.
         */
        post: operations["send_alert_emails"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/internal/security/anomalies": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Failed sign-ins of the last `hours`, for the superadmins' security page. */
        get: operations["get_security_anomalies"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/internal/database": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** The database's size, load and backups, for the superadmins' database page. */
        get: operations["get_database_stats"];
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
         * @description The platform switches superadmins set in the API, mirrored to the
         *     authorization server so its auth client can tell.
         */
        AccessControlsDto: {
            registrationPaused: boolean;
            shutdown: boolean;
        };
        /** @description What the auth client needs to know before anyone signs in. */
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
        /** @description Where the page sends the outcome; the address already carries it. */
        AccountActionExitDto: {
            action: components["schemas"]["AccountAction"];
            outcome: components["schemas"]["AccountActionOutcome"];
            returnUrl: string;
        };
        /** @description The page that takes the action; it works once, for a few minutes. */
        AccountActionLinkDto: {
            url: string;
        };
        /**
         * @description How the user left the page.
         * @enum {string}
         */
        AccountActionOutcome: "done" | "cancelled";
        /** @description What the page of an account action shows. */
        AccountActionStateDto: {
            action: components["schemas"]["AccountAction"];
            email: string;
            methods: components["schemas"]["SignInMethods"];
            /** @description The user confirms who they are before the action, or as the action. */
            confirmationDue: boolean;
            secondFactorDueAfter?: components["schemas"]["Provider"] | null;
        };
        /** @description The language the account's emails are written in. */
        AccountLanguageDto: {
            language: components["schemas"]["Locale"];
        };
        /** @description What the API copies when it first sees an account. */
        AccountProfileDto: {
            email: string;
            /** Format: date-time */
            createdAt: string;
            /** @description Chosen at sign-up; the API keeps them from then on. */
            signUpPreferences: components["schemas"]["SignUpPreferences"];
        };
        /** @description How the accounts are secured, counted over all of them. */
        AccountSecurityStatsDto: {
            /** Format: int64 */
            neither: number;
            /** Format: int64 */
            mfaOnly: number;
            /** Format: int64 */
            passkeyOnly: number;
            /** Format: int64 */
            both: number;
            /** Format: int64 */
            googleNotLinked: number;
            /** Format: int64 */
            googleLinked: number;
            /** Format: int64 */
            googleOnly: number;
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
        /** @description What needs the superadmins' attention, for an email to each of them. */
        AlertEmailDto: {
            /** @description The superadmins' accounts. */
            recipients: string[];
            /** @description One English sentence per problem, at least one. */
            lines: string[];
        };
        /** @enum {string} */
        AppPlatform: "ios" | "android";
        ChangeEmailDto: {
            email: string;
            code: components["schemas"]["EmailCode"];
        };
        ChangePasswordDto: {
            currentPassword: string;
            newPassword: string;
        };
        /**
         * @description A client registration request (RFC 7591 section 2). Other metadata an
         *     assistant sends, such as its logo or homepage, is ignored, and so is the
         *     authentication method it asks for: assistants are registered as public
         *     clients, which the answer says.
         */
        ClientRegistrationRequest: {
            redirect_uris: string[];
            client_name?: string | null;
            grant_types?: string[] | null;
            response_types?: string[] | null;
        };
        /** @description The registered client (RFC 7591 section 3.2.1). */
        ClientRegistrationResponse: {
            client_id: string;
            /**
             * Format: int64
             * @description Seconds since the epoch.
             */
            client_id_issued_at: number;
            client_name: string;
            redirect_uris: string[];
            grant_types: string[];
            response_types: string[];
            token_endpoint_auth_method: string;
        };
        ConfirmSignUpDto: {
            email: string;
            code: components["schemas"]["EmailCode"];
            password: string;
        };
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
        ConsentDecisionDto: {
            allow: boolean;
            /** @description Lets the assistant change things; only honored when it asked to. */
            allowWrite?: boolean;
        };
        ConsentOutcomeDto: {
            /** @description Where the browser goes next: the assistant, with a code or the refusal. */
            redirectTo: string;
        };
        /** @description What the auth client shows the user before they connect an assistant. */
        ConsentRequestDto: {
            /** @description The name the assistant registered with, which it chose itself. */
            agentName: string;
            /**
             * @description Where the connection goes: the host of the redirect URI, or the scheme
             *     of the app that receives it.
             */
            redirectHost: string;
            /** @description The assistant asks to change things too, not only to read. */
            writeRequested: boolean;
            /** @description The account being connected. */
            email: string;
        };
        /**
         * @description What the authorization server holds about a user, for their data export.
         *     Field names are part of the export format.
         */
        CredentialsExport: {
            hasPassword: boolean;
            mfaEnabled: boolean;
            /** Format: int32 */
            mfaFailedAttempts: number;
            /** Format: date-time */
            mfaLockedUntil?: string | null;
            /** Format: int32 */
            passwordFailedAttempts: number;
            /** Format: date-time */
            passwordLockedUntil?: string | null;
            /** Format: int32 */
            reauthFailedAttempts: number;
            /** Format: date-time */
            reauthLockedUntil?: string | null;
            /** Format: date-time */
            lastLoginAt?: string | null;
            linkedAccounts: components["schemas"]["LinkedAccount"][];
            passkeys: components["schemas"]["PasskeyRecord"][];
            recoveryCodes: components["schemas"]["RecoveryCodeRecord"][];
            sessions: components["schemas"]["Session"][];
            events: components["schemas"]["SecurityEventEntry"][];
            passwordResets: components["schemas"]["PasswordReset"][];
            emailVerifications: components["schemas"]["EmailVerification"][];
            emailChanges: components["schemas"]["EmailChange"][];
            /** @description The AI assistants connected to the account. */
            connectedAgents: components["schemas"]["ConnectedAgentDto"][];
        };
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
        /**
         * @description OpenID Provider Metadata (OIDC Discovery section 3), also served as
         *     authorization server metadata (RFC 8414).
         */
        DiscoveryDto: {
            issuer: string;
            authorization_endpoint: string;
            token_endpoint: string;
            revocation_endpoint: string;
            userinfo_endpoint: string;
            end_session_endpoint: string;
            /** @description Where AI assistants register themselves (RFC 7591). */
            registration_endpoint: string;
            jwks_uri: string;
            scopes_supported: string[];
            response_types_supported: string[];
            response_modes_supported: string[];
            grant_types_supported: string[];
            subject_types_supported: string[];
            id_token_signing_alg_values_supported: string[];
            token_endpoint_auth_methods_supported: string[];
            token_endpoint_auth_signing_alg_values_supported: string[];
            revocation_endpoint_auth_methods_supported: string[];
            code_challenge_methods_supported: string[];
            prompt_values_supported: string[];
            claims_supported: string[];
            authorization_response_iss_parameter_supported: boolean;
        };
        /** @description A code mailed to the new address of an email change. */
        EmailChange: {
            newEmail: string;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            expiresAt: string;
            used: boolean;
            /** Format: int32 */
            attempts: number;
        };
        /**
         * @description A code as it is mailed: six digits, quick to read off a phone and type on
         *     another device. Anything else is rejected before it can cost a guess.
         */
        EmailCode: string;
        EmailVerification: {
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            expiresAt: string;
        };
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
            /** @description The fields that failed validation. */
            fields?: string[] | null;
        };
        /**
         * @description Every reason a client may tell apart and act on.
         * @enum {string}
         */
        ErrorCode: "AUTH_REQUIRED" | "MFA_CHALLENGE_EXPIRED" | "LOGIN_LOCKED" | "MFA_LOCKED" | "EMAIL_CODE_THROTTLED" | "PASSKEY_CHALLENGE_EXPIRED" | "PASSKEY_UNKNOWN" | "PASSKEY_REJECTED" | "PASSKEY_REGISTRATION_REJECTED" | "PASSKEY_ALREADY_REGISTERED" | "PASSKEY_LIMIT_REACHED" | "INVALID_CREDENTIALS" | "ACCOUNT_SUSPENDED" | "INCORRECT_PASSWORD" | "EMAIL_ALREADY_REGISTERED" | "EMAIL_UNCHANGED" | "EMAIL_NOT_VERIFIED" | "SECOND_FACTOR_REQUIRED" | "INVALID_SECOND_FACTOR" | "EMAIL_CODE_EXHAUSTED" | "LAST_SIGN_IN_METHOD" | "OWNS_GROUP" | "REAUTH_REQUIRED" | "REAUTH_LOCKED" | "ACCOUNT_ACTION_EXPIRED" | "REGISTRATION_PAUSED" | "SHUTDOWN" | "INVALID_INVITE" | "BANNED_FROM_GROUP" | "GROUP_BANNED" | "MUTED_IN_GROUP" | "FILE_TOO_LARGE" | "UNSUPPORTED_FILE" | "MEDIA_BLOCKED" | "UPLOAD_UNAVAILABLE" | "UPLOAD_QUOTA_EXCEEDED" | "DUPLICATE_ITEM" | "EXAM_CONFLICT" | "EDIT_CONFLICT" | "NAME_TAKEN" | "RATE_LIMITED" | "RESEND_NOT_CONFIGURED" | "RESEND_KEY_REJECTED" | "RESEND_UNREACHABLE" | "HETZNER_TOKEN_REJECTED" | "HETZNER_SERVER_NOT_FOUND" | "HETZNER_UNREACHABLE" | "HOLIDAYS_UNREACHABLE" | "GEMINI_NOT_CONFIGURED" | "GEMINI_UNREACHABLE" | "CLIENT_OUTDATED" | "NETWORK_BLOCKED" | "OWN_NETWORK" | "AI_PROCESSING_NOT_ALLOWED";
        /**
         * @description Where a page of the security log starts: after the entry at this position
         *     in the order asked for.
         */
        EventPosition: {
            /** Format: date-time */
            createdAt: string;
            /** Format: uuid */
            id: string;
        };
        ExitAccountActionDto: {
            outcome: components["schemas"]["AccountActionOutcome"];
        };
        FinishRegistrationDto: {
            name: string;
            credential: unknown;
        };
        ForgotPasswordDto: {
            email: string;
        };
        HealthDto: {
            status: string;
        };
        IpLocation: {
            city?: string | null;
            country?: string | null;
        };
        /**
         * @description How far a scheduled job of the authorization server is behind: the rows
         *     it should have removed already, or one for a missed backup.
         */
        JobBacklogDto: {
            job: string;
            /** Format: int64 */
            overdueCount: number;
        };
        /** @description The public signing keys (RFC 7517 section 5). */
        JwksDto: {
            keys: Record<string, never>[];
        };
        LinkedAccount: {
            provider: string;
            providerUserId: string;
            providerEmail: string;
            /** Format: date-time */
            linkedAt: string;
        };
        LinkedProviderDto: {
            provider: string;
            /** @description The address the provider account belongs to. */
            email: string;
        };
        /** @enum {string} */
        Locale: "de" | "en" | "es" | "fr" | "tr";
        LoginDto: {
            email: string;
            password: string;
        };
        /** @description What the second-factor step of a sign-in may offer. */
        MfaChallengeDto: {
            /**
             * Format: int64
             * @description Seconds left to finish the sign-in.
             */
            expiresIn: number;
            passkeyAvailable: boolean;
        };
        MfaCodeDto: {
            code: string;
        };
        /** @description A new authenticator secret, valid until confirmed with a code from it. */
        MfaSetupDto: {
            otpauthUrl: string;
            /** @description Base32, for typing into an authenticator app by hand. */
            secret: string;
            /** Format: date-time */
            expiresAt: string;
        };
        MfaSignInDto: {
            /** @description Set when a recovery code was used, so the client can warn early. */
            recoveryCodesLeft?: number | null;
        };
        MfaStatusDto: {
            mfaEnabled: boolean;
            /** @description Only while two-factor authentication is on. */
            recoveryCodesLeft?: number | null;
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
        /** @description Blocks a network, or renews the block that holds for it. */
        NewNetworkBlockDto: {
            /** @description An address or a network in CIDR notation. */
            network: string;
            /**
             * Format: date-time
             * @description Unset to block until the block is lifted.
             */
            expiresAt?: string | null;
            /**
             * Format: uuid
             * @description The superadmin who blocks it.
             */
            createdBy: string;
        };
        /**
         * @description The provider's answer: Google's in the query, Apple's as a form post
         *     (which this server turns into a query).
         */
        OAuthCallbackQuery: {
            code?: string | null;
            state?: string | null;
            error?: string | null;
        };
        /** @enum {string} */
        OAuthErrorCode: "invalid_request" | "invalid_client" | "invalid_grant" | "unauthorized_client" | "unsupported_grant_type" | "invalid_scope" | "invalid_target" | "server_error";
        OAuthErrorDto: {
            error: components["schemas"]["OAuthErrorCode"];
            error_description: string;
        };
        /**
         * @description A started passkey check: the options for the browser and the id to finish
         *     it with.
         */
        PasskeyChallengeDto: {
            /** Format: uuid */
            challengeId: string;
            options: unknown;
        };
        PasskeyList: {
            passkeys: components["schemas"]["PasskeySummary"][];
            rpId: string;
            /** @description The user handle the passkeys carry, base64url-encoded. */
            userHandle: string;
        };
        PasskeyReauthDto: {
            /** Format: uuid */
            challengeId: string;
            credential: unknown;
        };
        PasskeyRecord: {
            name: string;
            /** @description Hex-encoded, the same identifier the authenticator holds. */
            credentialId: string;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            lastUsedAt?: string | null;
        };
        PasskeyRegistrationDto: {
            options: unknown;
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
        PasswordReauthDto: {
            password: string;
            secondFactor?: components["schemas"]["SecondFactorProof"] | null;
        };
        PasswordReset: {
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            expiresAt: string;
            used: boolean;
            /** Format: int32 */
            attempts: number;
        };
        /** @description A sign-up with Google or Apple that waits for the user to accept the terms. */
        PendingProviderSignUpDto: {
            provider: components["schemas"]["Provider"];
            /**
             * @description The address no account uses yet. Missing when Apple hides the user's
             *     own: they would not recognize the one it made up.
             */
            email?: string | null;
        };
        /**
         * @description Google or Apple.
         * @enum {string}
         */
        Provider: "google" | "apple";
        /** @description Finishes a sign-up with Google or Apple. */
        ProviderSignUpDto: {
            acceptedTerms: boolean;
            /** @description The language the auth client shows, for the account's emails. */
            language?: components["schemas"]["Locale"];
        };
        /**
         * @description Only when a code was created and used: the codes themselves are stored as
         *     keyed hashes that identify nothing on their own.
         */
        RecoveryCodeRecord: {
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            usedAt?: string | null;
        };
        /** @description Shown this once; only their hashes are stored. */
        RecoveryCodesDto: {
            recoveryCodes: string[];
        };
        RegisterDto: {
            email: string;
            password: string;
            acceptedTerms: boolean;
            preferences?: components["schemas"]["RegisterPreferencesDto"];
        };
        RegisterPreferencesDto: {
            theme?: components["schemas"]["Theme"];
            language?: components["schemas"]["Locale"];
        };
        /**
         * @description RFC 7591 section 3.2.2.
         * @enum {string}
         */
        RegistrationErrorCode: "invalid_redirect_uri" | "invalid_client_metadata";
        RegistrationErrorDto: {
            error: components["schemas"]["RegistrationErrorCode"];
            error_description: string;
        };
        RenamePasskeyDto: {
            name: string;
        };
        /** @description Asks for a code at the address the account is to get. */
        RequestEmailChangeDto: {
            email: string;
        };
        ResendVerificationDto: {
            email: string;
        };
        ResetPasswordDto: {
            resetToken: string;
            password: string;
        };
        ResetPasswordVerifyDto: {
            email: string;
            code: components["schemas"]["EmailCode"];
        };
        ResetTokenDto: {
            /** @description Sent along with the new password. */
            resetToken: string;
        };
        /** @description A revocation request (RFC 7009 section 2.1). */
        RevokeForm: {
            token: string;
            client_id?: string | null;
            client_assertion_type?: string | null;
            client_assertion?: string | null;
        };
        /**
         * @description What the user offers as their second factor, sent as `{ "code": "…" }` or
         *     `{ "recoveryCode": "…" }`.
         */
        SecondFactorProof: {
            code: string;
        } | {
            recoveryCode: string;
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
        SecurityEventEntry: {
            eventType: string;
            outcome: string;
            ipAddress?: string | null;
            userAgent?: string | null;
            /** Format: uuid */
            groupId?: string | null;
            metadata: Record<string, never>;
            /** Format: date-time */
            createdAt: string;
        };
        SecurityEventPageDto: {
            items: components["schemas"]["SecurityEventRecord"][];
            /** Format: int64 */
            total?: number | null;
        };
        /**
         * @description A security event of the authorization server, with the email addresses of
         *     the accounts it refers to as far as they still exist.
         */
        SecurityEventRecord: {
            /** Format: uuid */
            id: string;
            eventType: string;
            outcome: string;
            /** Format: uuid */
            userId?: string | null;
            userEmail?: string | null;
            /** Format: uuid */
            actorId?: string | null;
            actorEmail?: string | null;
            ipAddress?: string | null;
            userAgent?: string | null;
            metadata: Record<string, never>;
            /** Format: date-time */
            createdAt: string;
        };
        /**
         * @description The superadmins' filters of their event log, as the authorization server
         *     applies them to its own security events. Filters it has no data for
         *     (groups, the activity log) are the API's to leave it out for.
         */
        SecurityEventSearchDto: {
            /** Format: uuid */
            userId?: string | null;
            category?: string | null;
            eventType?: string | null;
            /** @description `success` or `failure`. */
            outcome?: string | null;
            /** @description An address or a network in CIDR notation. */
            ip?: string | null;
            /** Format: date-time */
            from?: string | null;
            /** Format: date-time */
            to?: string | null;
            search?: string | null;
            newestFirst: boolean;
            after?: components["schemas"]["EventPosition"] | null;
            /** Format: int64 */
            limit: number;
            /** @description Whether to count every matching entry, as for a first page. */
            withTotal: boolean;
        };
        /** @description One session, summarised over all of its rotated refresh tokens. */
        Session: {
            /** Format: uuid */
            id: string;
            /** Format: date-time */
            startedAt: string;
            /** Format: date-time */
            lastUsedAt: string;
            /** Format: date-time */
            expiresAt: string;
            /** Format: date-time */
            revokedAt?: string | null;
            revokedReason?: string | null;
            ipAddresses: string[];
            userAgents: string[];
            /** @description The native app it ran in, `ios` or `android`; unset on the web. */
            appPlatform?: string | null;
            appVersions: string[];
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
        SetPasswordDto: {
            code: components["schemas"]["EmailCode"];
            newPassword: string;
        };
        /** @description Sign-ins on one day, for the superadmin's daily activity. */
        SignInDayDto: {
            /** Format: date */
            day: string;
            /** Format: int64 */
            succeeded: number;
            /** Format: int64 */
            failed: number;
        };
        SignInDto: {
            /** Format: uuid */
            challengeId: string;
            credential: unknown;
        };
        SignInMethods: {
            password: boolean;
            passkeys: number;
            google: boolean;
            apple: boolean;
            /** @description Not a way to sign in, but what each of them asks for in addition. */
            twoFactor: boolean;
        };
        SignInResultDto: {
            /** @description The password was right; the second factor is asked next. */
            requiresMfa: boolean;
        };
        SignUpPreferences: {
            theme?: components["schemas"]["Theme"] | null;
            language?: components["schemas"]["Locale"] | null;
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
        /**
         * @description The colour scheme a user picked; `System` follows the device.
         * @enum {string}
         */
        Theme: "system" | "light" | "dark";
        /**
         * @description A token request (RFC 6749 sections 4.1.3, 4.4.2 and 6), with the client
         *     authentication of RFC 7523 section 2.2.
         */
        TokenRequestForm: {
            grant_type: string;
            code?: string | null;
            redirect_uri?: string | null;
            code_verifier?: string | null;
            refresh_token?: string | null;
            scope?: string | null;
            /** @description What the token is for (RFC 8707); assistants name the MCP endpoint. */
            resource?: string | null;
            client_id?: string | null;
            client_assertion_type?: string | null;
            client_assertion?: string | null;
            /** @description The native app that asks, `ios` or `android`; shown with its session. */
            client_platform?: string | null;
            /** @description That app's version, `YYYY.MMDD.N`. */
            client_version?: string | null;
        };
        TokenResponseDto: {
            access_token: string;
            token_type: string;
            /**
             * Format: u-int64
             * @description Seconds until the access token expires.
             */
            expires_in: number;
            refresh_token?: string | null;
            id_token?: string | null;
            scope?: string | null;
        };
        /** @description OIDC Core section 5.3.2. */
        UserInfoDto: {
            /** Format: uuid */
            sub: string;
            email: string;
            email_verified: boolean;
            locale: string;
        };
    };
    responses: never;
    parameters: never;
    requestBodies: never;
    headers: never;
    pathItems: never;
}
export type AccessControlsDto = components['schemas']['AccessControlsDto'];
export type AccessStatusDto = components['schemas']['AccessStatusDto'];
export type AccountAction = components['schemas']['AccountAction'];
export type AccountActionExitDto = components['schemas']['AccountActionExitDto'];
export type AccountActionLinkDto = components['schemas']['AccountActionLinkDto'];
export type AccountActionOutcome = components['schemas']['AccountActionOutcome'];
export type AccountActionStateDto = components['schemas']['AccountActionStateDto'];
export type AccountLanguageDto = components['schemas']['AccountLanguageDto'];
export type AccountProfileDto = components['schemas']['AccountProfileDto'];
export type AccountSecurityStatsDto = components['schemas']['AccountSecurityStatsDto'];
export type AccountSignInDto = components['schemas']['AccountSignInDto'];
export type AlertEmailDto = components['schemas']['AlertEmailDto'];
export type AppPlatform = components['schemas']['AppPlatform'];
export type ChangeEmailDto = components['schemas']['ChangeEmailDto'];
export type ChangePasswordDto = components['schemas']['ChangePasswordDto'];
export type ClientRegistrationRequest = components['schemas']['ClientRegistrationRequest'];
export type ClientRegistrationResponse = components['schemas']['ClientRegistrationResponse'];
export type ConfirmSignUpDto = components['schemas']['ConfirmSignUpDto'];
export type ConnectedAgentDto = components['schemas']['ConnectedAgentDto'];
export type ConnectedAgentListDto = components['schemas']['ConnectedAgentListDto'];
export type ConnectionPoolDto = components['schemas']['ConnectionPoolDto'];
export type ConsentDecisionDto = components['schemas']['ConsentDecisionDto'];
export type ConsentOutcomeDto = components['schemas']['ConsentOutcomeDto'];
export type ConsentRequestDto = components['schemas']['ConsentRequestDto'];
export type CredentialsExport = components['schemas']['CredentialsExport'];
export type DatabaseBackupDto = components['schemas']['DatabaseBackupDto'];
export type DatabaseStatsDto = components['schemas']['DatabaseStatsDto'];
export type DiscoveryDto = components['schemas']['DiscoveryDto'];
export type EmailChange = components['schemas']['EmailChange'];
export type EmailCode = components['schemas']['EmailCode'];
export type EmailVerification = components['schemas']['EmailVerification'];
export type ErrorBody = components['schemas']['ErrorBody'];
export type ErrorCode = components['schemas']['ErrorCode'];
export type EventPosition = components['schemas']['EventPosition'];
export type ExitAccountActionDto = components['schemas']['ExitAccountActionDto'];
export type FinishRegistrationDto = components['schemas']['FinishRegistrationDto'];
export type ForgotPasswordDto = components['schemas']['ForgotPasswordDto'];
export type HealthDto = components['schemas']['HealthDto'];
export type IpLocation = components['schemas']['IpLocation'];
export type JobBacklogDto = components['schemas']['JobBacklogDto'];
export type JwksDto = components['schemas']['JwksDto'];
export type LinkedAccount = components['schemas']['LinkedAccount'];
export type LinkedProviderDto = components['schemas']['LinkedProviderDto'];
export type Locale = components['schemas']['Locale'];
export type LoginDto = components['schemas']['LoginDto'];
export type MfaChallengeDto = components['schemas']['MfaChallengeDto'];
export type MfaCodeDto = components['schemas']['MfaCodeDto'];
export type MfaSetupDto = components['schemas']['MfaSetupDto'];
export type MfaSignInDto = components['schemas']['MfaSignInDto'];
export type MfaStatusDto = components['schemas']['MfaStatusDto'];
export type NetworkBlockDto = components['schemas']['NetworkBlockDto'];
export type NewNetworkBlockDto = components['schemas']['NewNetworkBlockDto'];
export type OAuthCallbackQuery = components['schemas']['OAuthCallbackQuery'];
export type OAuthErrorCode = components['schemas']['OAuthErrorCode'];
export type OAuthErrorDto = components['schemas']['OAuthErrorDto'];
export type PasskeyChallengeDto = components['schemas']['PasskeyChallengeDto'];
export type PasskeyList = components['schemas']['PasskeyList'];
export type PasskeyReauthDto = components['schemas']['PasskeyReauthDto'];
export type PasskeyRecord = components['schemas']['PasskeyRecord'];
export type PasskeyRegistrationDto = components['schemas']['PasskeyRegistrationDto'];
export type PasskeySummary = components['schemas']['PasskeySummary'];
export type PasswordReauthDto = components['schemas']['PasswordReauthDto'];
export type PasswordReset = components['schemas']['PasswordReset'];
export type PendingProviderSignUpDto = components['schemas']['PendingProviderSignUpDto'];
export type Provider = components['schemas']['Provider'];
export type ProviderSignUpDto = components['schemas']['ProviderSignUpDto'];
export type RecoveryCodeRecord = components['schemas']['RecoveryCodeRecord'];
export type RecoveryCodesDto = components['schemas']['RecoveryCodesDto'];
export type RegisterDto = components['schemas']['RegisterDto'];
export type RegisterPreferencesDto = components['schemas']['RegisterPreferencesDto'];
export type RegistrationErrorCode = components['schemas']['RegistrationErrorCode'];
export type RegistrationErrorDto = components['schemas']['RegistrationErrorDto'];
export type RenamePasskeyDto = components['schemas']['RenamePasskeyDto'];
export type RequestEmailChangeDto = components['schemas']['RequestEmailChangeDto'];
export type ResendVerificationDto = components['schemas']['ResendVerificationDto'];
export type ResetPasswordDto = components['schemas']['ResetPasswordDto'];
export type ResetPasswordVerifyDto = components['schemas']['ResetPasswordVerifyDto'];
export type ResetTokenDto = components['schemas']['ResetTokenDto'];
export type RevokeForm = components['schemas']['RevokeForm'];
export type SecondFactorProof = components['schemas']['SecondFactorProof'];
export type SecurityAnomaliesDto = components['schemas']['SecurityAnomaliesDto'];
export type SecurityEventEntry = components['schemas']['SecurityEventEntry'];
export type SecurityEventPageDto = components['schemas']['SecurityEventPageDto'];
export type SecurityEventRecord = components['schemas']['SecurityEventRecord'];
export type SecurityEventSearchDto = components['schemas']['SecurityEventSearchDto'];
export type Session = components['schemas']['Session'];
export type SessionApp = components['schemas']['SessionApp'];
export type SessionInfo = components['schemas']['SessionInfo'];
export type SessionListDto = components['schemas']['SessionListDto'];
export type SetPasswordDto = components['schemas']['SetPasswordDto'];
export type SignInDayDto = components['schemas']['SignInDayDto'];
export type SignInDto = components['schemas']['SignInDto'];
export type SignInMethods = components['schemas']['SignInMethods'];
export type SignInResultDto = components['schemas']['SignInResultDto'];
export type SignUpPreferences = components['schemas']['SignUpPreferences'];
export type SlowQueryDto = components['schemas']['SlowQueryDto'];
export type StartAccountActionDto = components['schemas']['StartAccountActionDto'];
export type SuspiciousNetworkDto = components['schemas']['SuspiciousNetworkDto'];
export type TableStatsDto = components['schemas']['TableStatsDto'];
export type TargetedAccountDto = components['schemas']['TargetedAccountDto'];
export type Theme = components['schemas']['Theme'];
export type TokenRequestForm = components['schemas']['TokenRequestForm'];
export type TokenResponseDto = components['schemas']['TokenResponseDto'];
export type UserInfoDto = components['schemas']['UserInfoDto'];
export type $defs = Record<string, never>;
export interface operations {
    discovery: {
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
                    "application/json": components["schemas"]["DiscoveryDto"];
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
    authorization_server_metadata: {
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
                    "application/json": components["schemas"]["DiscoveryDto"];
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
    jwks: {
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
                    "application/json": components["schemas"]["JwksDto"];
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
    authorize: {
        parameters: {
            query: {
                response_type?: string;
                client_id: string;
                redirect_uri: string;
                scope?: string;
                state?: string;
                nonce?: string;
                code_challenge?: string;
                code_challenge_method?: string;
                /** @description `none`, `login` or `create`. */
                prompt?: string;
                /** @description Seconds a previous sign-in may be old to count. */
                max_age?: number;
                /** @description What the token is for (RFC 8707); assistants name the MCP endpoint. */
                resource?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Redirect to the client or the auth client */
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
    resume_authorization: {
        parameters: {
            query: {
                request: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Redirect to the client or back to the auth client */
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
    token: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/x-www-form-urlencoded": components["schemas"]["TokenRequestForm"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["TokenResponseDto"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["OAuthErrorDto"];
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
    revoke: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/x-www-form-urlencoded": components["schemas"]["RevokeForm"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["OAuthErrorDto"];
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
    userinfo: {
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
                    "application/json": components["schemas"]["UserInfoDto"];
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
    logout: {
        parameters: {
            query?: {
                id_token_hint?: string;
                client_id?: string;
                post_logout_redirect_uri?: string;
                state?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Redirect back to the client or the auth client */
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
    register_client: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ClientRegistrationRequest"];
            };
        };
        responses: {
            /** @description Created */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ClientRegistrationResponse"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["RegistrationErrorDto"];
                };
            };
            /** @description Too Many Requests */
            429: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorBody"];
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
    verify_mfa: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SecondFactorProof"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MfaSignInDto"];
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
    start_mfa_passkey: {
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
                    "application/json": components["schemas"]["PasskeyChallengeDto"];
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
    verify_mfa_passkey: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SignInDto"];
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
                "application/json": components["schemas"]["RegisterDto"];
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
    resend_verification: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ResendVerificationDto"];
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
    forgot_password: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ForgotPasswordDto"];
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
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["LoginDto"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SignInResultDto"];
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
    confirm_sign_up: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ConfirmSignUpDto"];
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
    verify_reset_token: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ResetPasswordVerifyDto"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ResetTokenDto"];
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
    reset_password: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ResetPasswordDto"];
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
    get_mfa_challenge: {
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
                    "application/json": components["schemas"]["MfaChallengeDto"];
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
    cancel_mfa: {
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
    start_sign_in: {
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
                    "application/json": components["schemas"]["PasskeyChallengeDto"];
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
    finish_sign_in: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SignInDto"];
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
    get_pending_sign_up: {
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
                    "application/json": components["schemas"]["PendingProviderSignUpDto"];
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
    initiate_google_oauth: {
        parameters: {
            query?: {
                /** @description The authorization request the sign-in is for. */
                request?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Redirect to Google */
            307: {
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
    sign_up_with_google: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ProviderSignUpDto"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SignInResultDto"];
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
    handle_google_callback: {
        parameters: {
            query?: {
                code?: string;
                state?: string;
                error?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Redirect onwards */
            307: {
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
    initiate_apple_oauth: {
        parameters: {
            query?: {
                /** @description The authorization request the sign-in is for. */
                request?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Redirect to Apple */
            307: {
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
    sign_up_with_apple: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ProviderSignUpDto"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SignInResultDto"];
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
    handle_apple_callback: {
        parameters: {
            query?: {
                code?: string;
                state?: string;
                error?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Redirect onwards */
            307: {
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
    receive_apple_answer: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/x-www-form-urlencoded": components["schemas"]["OAuthCallbackQuery"];
            };
        };
        responses: {
            /** @description Redirect to the callback as a navigation */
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
    confirm_with_password: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PasswordReauthDto"];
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
    start_passkey_confirmation: {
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
                    "application/json": components["schemas"]["PasskeyChallengeDto"];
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
    confirm_with_passkey: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PasskeyReauthDto"];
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
    confirm_with_google: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Redirect to Google */
            307: {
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
    confirm_with_apple: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Redirect to Apple */
            307: {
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
    confirm_second_factor: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SecondFactorProof"];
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
    change_password: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ChangePasswordDto"];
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
    request_password_setup_code: {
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
    set_first_password: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SetPasswordDto"];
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
    change_email: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ChangeEmailDto"];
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
    request_email_change_code: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["RequestEmailChangeDto"];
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
    set_up_two_factor: {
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
                    "application/json": components["schemas"]["MfaSetupDto"];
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
    turn_on_two_factor: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["MfaCodeDto"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["RecoveryCodesDto"];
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
    replace_recovery_codes: {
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
                    "application/json": components["schemas"]["RecoveryCodesDto"];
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
    start_passkey_registration: {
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
                    "application/json": components["schemas"]["PasskeyRegistrationDto"];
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
    finish_passkey_registration: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["FinishRegistrationDto"];
            };
        };
        responses: {
            /** @description Created */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PasskeySummary"];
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
    link_google: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Redirect to Google */
            307: {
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
    link_apple: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Redirect to Apple */
            307: {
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
    open_account_action: {
        parameters: {
            query: {
                ticket: string;
                theme?: string;
                lang?: string;
                intent?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Redirect to the action's page */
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
    get_account_action: {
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
                    "application/json": components["schemas"]["AccountActionStateDto"];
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
    exit_account_action: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ExitAccountActionDto"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AccountActionExitDto"];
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
    get_consent_request: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description The parked authorization request. */
                request_id: string;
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
                    "application/json": components["schemas"]["ConsentRequestDto"];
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
    decide_consent: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description The parked authorization request. */
                request_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ConsentDecisionDto"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ConsentOutcomeDto"];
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
    delete_account: {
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
    deactivate: {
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
                "application/json": components["schemas"]["NewNetworkBlockDto"];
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
    get_profile: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                user_id: string;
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
                    "application/json": components["schemas"]["AccountProfileDto"];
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
    delete_account_by_admin: {
        parameters: {
            query?: never;
            header?: never;
            path: {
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
    set_language: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                user_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["AccountLanguageDto"];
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
    get_credentials_export: {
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
                    "application/json": components["schemas"]["CredentialsExport"];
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
    suspend_account: {
        parameters: {
            query?: never;
            header?: never;
            path: {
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
    lift_suspension: {
        parameters: {
            query?: never;
            header?: never;
            path: {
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
    reset_two_factor: {
        parameters: {
            query?: never;
            header?: never;
            path: {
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
    list_account_sessions: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                user_id: string;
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
    end_account_sessions: {
        parameters: {
            query?: never;
            header?: never;
            path: {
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
    end_account_session: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                user_id: string;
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
    get_account_sign_in: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                user_id: string;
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
                    "application/json": components["schemas"]["AccountSignInDto"];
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
    get_security_stats: {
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
                    "application/json": components["schemas"]["AccountSecurityStatsDto"];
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
    get_sign_in_days: {
        parameters: {
            query: {
                days: number;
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
                    "application/json": components["schemas"]["SignInDayDto"][];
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
    set_access_controls: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["AccessControlsDto"];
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
    search_events: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SecurityEventSearchDto"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SecurityEventPageDto"];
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
    get_job_backlog: {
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
                    "application/json": components["schemas"]["JobBacklogDto"][];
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
    send_alert_emails: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["AlertEmailDto"];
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
                /** @description How far back to look, up to four weeks. */
                hours: number;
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
    get_database_stats: {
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
                    "application/json": components["schemas"]["DatabaseStatsDto"];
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
