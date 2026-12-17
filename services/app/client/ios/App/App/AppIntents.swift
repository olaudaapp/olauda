import AppIntents

// What Siri, the Shortcuts app and Spotlight can do in Olauda. Each one opens
// the app and hands its action to the web app (AppActionsPlugin), which runs
// it in the group the user had open last, like the app's own buttons. Their
// names are in Localizable.strings, Siri's phrases in AppShortcuts.strings.

@available(iOS 16.0, *)
struct NewTaskIntent: AppIntent {
    static var title: LocalizedStringResource = "New Task"
    static var openAppWhenRun = true

    @MainActor
    func perform() async throws -> some IntentResult {
        AppActionsPlugin.perform(.newTask)
        return .result()
    }
}

@available(iOS 16.0, *)
struct NewNoteIntent: AppIntent {
    static var title: LocalizedStringResource = "New Note"
    static var openAppWhenRun = true

    @MainActor
    func perform() async throws -> some IntentResult {
        AppActionsPlugin.perform(.newNote)
        return .result()
    }
}

@available(iOS 16.0, *)
struct UploadNotesIntent: AppIntent {
    static var title: LocalizedStringResource = "Upload Notes"
    static var openAppWhenRun = true

    @MainActor
    func perform() async throws -> some IntentResult {
        AppActionsPlugin.perform(.uploadNotes)
        return .result()
    }
}

@available(iOS 16.0, *)
struct OpenScheduleIntent: AppIntent {
    static var title: LocalizedStringResource = "Open Schedule"
    static var openAppWhenRun = true

    @MainActor
    func perform() async throws -> some IntentResult {
        AppActionsPlugin.perform(.openSchedule)
        return .result()
    }
}

@available(iOS 16.0, *)
struct OpenTasksIntent: AppIntent {
    static var title: LocalizedStringResource = "Open Tasks"
    static var openAppWhenRun = true

    @MainActor
    func perform() async throws -> some IntentResult {
        AppActionsPlugin.perform(.openTasks)
        return .result()
    }
}

@available(iOS 16.0, *)
struct OpenNotesIntent: AppIntent {
    static var title: LocalizedStringResource = "Open Notes"
    static var openAppWhenRun = true

    @MainActor
    func perform() async throws -> some IntentResult {
        AppActionsPlugin.perform(.openNotes)
        return .result()
    }
}

/// Offered without any setup: in Spotlight, the Shortcuts app and to Siri.
@available(iOS 16.0, *)
struct OlaudaShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(
            intent: NewTaskIntent(),
            phrases: [
                "New task in \(.applicationName)",
                "Add a task in \(.applicationName)"
            ],
            shortTitle: "New Task",
            systemImageName: "checklist"
        )
        AppShortcut(
            intent: NewNoteIntent(),
            phrases: [
                "New note in \(.applicationName)",
                "Add a note in \(.applicationName)"
            ],
            shortTitle: "New Note",
            systemImageName: "square.and.pencil"
        )
        AppShortcut(
            intent: UploadNotesIntent(),
            phrases: [
                "Upload notes to \(.applicationName)",
                "Upload notes in \(.applicationName)"
            ],
            shortTitle: "Upload Notes",
            systemImageName: "doc.badge.arrow.up"
        )
        AppShortcut(
            intent: OpenScheduleIntent(),
            phrases: [
                "Open schedule in \(.applicationName)",
                "Show my schedule in \(.applicationName)"
            ],
            shortTitle: "Schedule",
            systemImageName: "calendar"
        )
        AppShortcut(
            intent: OpenTasksIntent(),
            phrases: [
                "Open tasks in \(.applicationName)",
                "Show my tasks in \(.applicationName)"
            ],
            shortTitle: "Tasks",
            systemImageName: "checklist"
        )
        AppShortcut(
            intent: OpenNotesIntent(),
            phrases: [
                "Open notes in \(.applicationName)",
                "Show my notes in \(.applicationName)"
            ],
            shortTitle: "Notes",
            systemImageName: "books.vertical"
        )
    }
}
