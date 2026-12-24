import AppIntents
import SwiftUI
import WidgetKit

@main
struct OlaudaWidgets: WidgetBundle {
    var body: some Widget {
        // The first one is what the app's icon turns into on the Home Screen, in the sizes it has.
        ScheduleWidget()
        TasksWidget()
        QuickActionsWidget()
        HolidaysWidget()
    }
}

enum SchoolWidgetKind: String {
    case holidays, schedule, tasks

    var title: LocalizedStringKey {
        switch self {
        case .holidays: return "School Holidays"
        case .schedule: return "Schedule"
        case .tasks: return "Upcoming Tasks"
        }
    }

    var description: LocalizedStringKey {
        switch self {
        case .holidays: return "Days until the next break or the first day back."
        case .schedule: return "Your lessons and rooms, with quick actions in larger widgets."
        case .tasks: return "Open assignments and exams by date."
        }
    }

    var empty: LocalizedStringKey {
        switch self {
        case .holidays: return "No Holiday Dates"
        case .schedule: return "No Upcoming Lessons"
        case .tasks: return "No Upcoming Tasks"
        }
    }
}

// WidgetKit creates every widget without arguments, so each kind is a type of its own.
private struct HolidaysWidget: Widget {
    var body: some WidgetConfiguration { SchoolWidgetKind.holidays.configuration }
}

private struct TasksWidget: Widget {
    var body: some WidgetConfiguration { SchoolWidgetKind.tasks.configuration }
}

private struct ScheduleWidget: Widget {
    private let kind = SchoolWidgetKind.schedule

    var body: some WidgetConfiguration {
        if #available(iOS 17.0, *) {
            return AppIntentConfiguration(
                kind: kind.rawValue, intent: ScheduleWidgetIntent.self, provider: ChosenSchoolProvider(kind: kind)
            ) { SchoolWidgetView(entry: $0) }
                .configurationDisplayName(kind.title)
                .description(kind.description)
                .supportedFamilies(kind.families)
        } else {
            return StaticConfiguration(kind: kind.rawValue, provider: SchoolProvider(kind: kind)) { SchoolWidgetView(entry: $0) }
                .configurationDisplayName(kind.title)
                .description(kind.description)
                .supportedFamilies(kind.families)
        }
    }
}

private extension SchoolWidgetKind {
    var families: [WidgetFamily] {
        self == .holidays ? [.systemSmall] : [.systemSmall, .systemMedium, .systemLarge]
    }

    var configuration: some WidgetConfiguration {
        if #available(iOS 17.0, *) {
            return AppIntentConfiguration(
                kind: rawValue, intent: GroupWidgetIntent.self, provider: ChosenSchoolProvider(kind: self)
            ) { SchoolWidgetView(entry: $0) }
                .configurationDisplayName(title)
                .description(description)
                .supportedFamilies(families)
        } else {
            return StaticConfiguration(kind: rawValue, provider: SchoolProvider(kind: self)) { SchoolWidgetView(entry: $0) }
                .configurationDisplayName(title)
                .description(description)
                .supportedFamilies(families)
        }
    }
}

struct SchoolRow: Decodable {
    let title: String
    let detail: String
    let label: String
    /// A lesson's start alone, for where its whole time leaves no room.
    var start: String? = nil
    let path: String
    var active: Bool? = nil
}

struct SchoolNote: Decodable {
    let text: String
    let path: String
}

struct SchoolHolidays: Decodable {
    let title: String
    let detail: String
    /// The countdown to the first day back, shown large where there is room.
    let days: Int
    let back: String
    let date: String
}

struct SchoolFrame: Decodable {
    let at: String
    let path: String
    var heading: String? = nil
    var rows: [SchoolRow]? = nil
    var days: Int? = nil
    var detail: String? = nil
    /// Holidays under way or about to start, in place of the lessons after them.
    var holidays: SchoolHolidays? = nil
    /// What is worth knowing ahead, such as an exam tomorrow.
    var note: SchoolNote? = nil
    var expired: Bool? = nil
}

struct SchoolEntry: TimelineEntry {
    let date: Date
    let kind: SchoolWidgetKind
    let frame: SchoolFrame?
    /// The group chosen for the widget, for its quick actions.
    let groupId: String?
    let showsActions: Bool
}

private struct Schedule: Decodable {
    let timeZone: String
    let entries: [SchoolFrame]
}

private struct SchoolProvider: TimelineProvider {
    let kind: SchoolWidgetKind

    private var source: SchoolSource { SchoolSource(kind: kind, groupId: nil, showsActions: kind == .schedule) }

    func placeholder(in context: Context) -> SchoolEntry {
        source.sample()
    }

    func getSnapshot(in context: Context, completion: @escaping (SchoolEntry) -> Void) {
        completion(context.isPreview ? source.sample() : source.timeline().entries[0])
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<SchoolEntry>) -> Void) {
        completion(source.timeline())
    }
}

@available(iOS 17.0, *)
private protocol SchoolIntent: WidgetConfigurationIntent {
    var group: WidgetGroup? { get }
    var showsActions: Bool { get }
}

@available(iOS 17.0, *)
extension ScheduleWidgetIntent: SchoolIntent {}

@available(iOS 17.0, *)
extension GroupWidgetIntent: SchoolIntent {
    var showsActions: Bool { false }
}

@available(iOS 17.0, *)
private struct ChosenSchoolProvider<Intent: SchoolIntent>: AppIntentTimelineProvider {
    let kind: SchoolWidgetKind

    func placeholder(in context: Context) -> SchoolEntry {
        SchoolSource(kind: kind, groupId: nil, showsActions: kind == .schedule).sample()
    }

    func snapshot(for configuration: Intent, in context: Context) async -> SchoolEntry {
        context.isPreview ? source(configuration).sample() : source(configuration).timeline().entries[0]
    }

    func timeline(for configuration: Intent, in context: Context) async -> Timeline<SchoolEntry> {
        source(configuration).timeline()
    }

    private func source(_ configuration: Intent) -> SchoolSource {
        SchoolSource(kind: kind, groupId: configuration.group?.chosenId, showsActions: configuration.showsActions)
    }
}

/// Reads what the app saved for the widget's group.
private struct SchoolSource {
    let kind: SchoolWidgetKind
    let groupId: String?
    let showsActions: Bool

    private func entry(_ frame: SchoolFrame?, at date: Date) -> SchoolEntry {
        SchoolEntry(date: date, kind: kind, frame: frame, groupId: groupId, showsActions: showsActions)
    }

    func timeline() -> Timeline<SchoolEntry> {
        let now = Date()
        guard let group = groupId ?? WidgetStorage.groups()?.current,
              let file = WidgetStorage.timelineFile(kind: kind.rawValue, group: group),
              let data = try? Data(contentsOf: file),
              let schedule = try? JSONDecoder().decode(Schedule.self, from: data),
              let zone = TimeZone(identifier: schedule.timeZone) else {
            return Timeline(entries: [entry(nil, at: now)], policy: .never)
        }

        let clock = DateFormatter()
        clock.locale = Locale(identifier: "en_US_POSIX")
        clock.timeZone = zone
        clock.dateFormat = "yyyy-MM-dd'T'HH:mm"
        let current = clock.string(from: now)
        let frame = schedule.entries.last { $0.at <= current }
        var entries = [entry(frame, at: now)]
        // WidgetKit can render the next day of transitions without waking the app.
        for change in schedule.entries where change.at > current {
            if entries.count == 32 { return Timeline(entries: entries, policy: .atEnd) }
            guard let date = clock.date(from: change.at) else { continue }
            entries.append(entry(change, at: date))
        }
        return Timeline(entries: entries, policy: .never)
    }

    func sample() -> SchoolEntry {
        let today = String(localized: "Today")
        let tomorrow = String(localized: "Tomorrow")
        let math = String(localized: "Mathematics")
        let biology = String(localized: "Biology")
        let english = String(localized: "English")
        var frame = SchoolFrame(at: "", path: "")
        switch kind {
        case .holidays:
            frame.days = 12
            frame.heading = String(localized: "Summer Break")
            frame.detail = Calendar.current.date(byAdding: .day, value: 12, to: Date())?
                .formatted(.dateTime.weekday(.abbreviated).month(.abbreviated).day())
        case .schedule:
            frame.heading = today
            frame.note = SchoolNote(text: String(localized: "Exam tomorrow: Biology"), path: "")
            frame.rows = [
                SchoolRow(title: math, detail: "A 104", label: "9:00–9:45", start: "9:00", path: "", active: true),
                SchoolRow(title: biology, detail: "B 208", label: "10:00–10:45", start: "10:00", path: ""),
                SchoolRow(title: english, detail: "A 104", label: "11:00–11:45", start: "11:00", path: "")
            ]
        case .tasks:
            frame.rows = [
                SchoolRow(title: String(localized: "Equations"), detail: math, label: today, path: ""),
                SchoolRow(title: String(localized: "Lab Report"), detail: biology, label: tomorrow, path: "")
            ]
        }
        return entry(frame, at: Date())
    }
}
