import SwiftUI
import WidgetKit

@main
struct OlaudaWidgets: WidgetBundle {
    var body: some Widget {
        HolidaysWidget()
        ScheduleWidget()
        TasksWidget()
        QuickActionsWidget()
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
        case .schedule: return "Your current and upcoming lessons and rooms."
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

private struct ScheduleWidget: Widget {
    var body: some WidgetConfiguration { SchoolWidgetKind.schedule.configuration }
}

private struct TasksWidget: Widget {
    var body: some WidgetConfiguration { SchoolWidgetKind.tasks.configuration }
}

private extension SchoolWidgetKind {
    var configuration: some WidgetConfiguration {
        StaticConfiguration(kind: rawValue, provider: SchoolProvider(kind: self)) { entry in
            SchoolWidgetView(entry: entry)
        }
        .configurationDisplayName(title)
        .description(description)
        .supportedFamilies(self == .holidays ? [.systemSmall] : [.systemSmall, .systemMedium, .systemLarge])
    }
}

struct SchoolRow: Decodable {
    let title: String
    let detail: String
    let label: String
    let path: String
    var active: Bool? = nil
}

struct SchoolFrame: Decodable {
    let at: String
    let path: String
    var heading: String? = nil
    var rows: [SchoolRow]? = nil
    var days: Int? = nil
    var detail: String? = nil
    var expired: Bool? = nil
}

struct SchoolEntry: TimelineEntry {
    let date: Date
    let kind: SchoolWidgetKind
    let frame: SchoolFrame?
}

private struct Schedule: Decodable {
    let timeZone: String
    let entries: [SchoolFrame]
}

private struct SchoolProvider: TimelineProvider {
    let kind: SchoolWidgetKind

    func placeholder(in context: Context) -> SchoolEntry {
        sample()
    }

    func getSnapshot(in context: Context, completion: @escaping (SchoolEntry) -> Void) {
        completion(context.isPreview ? sample() : timeline().entries[0])
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<SchoolEntry>) -> Void) {
        completion(timeline())
    }

    private func timeline() -> Timeline<SchoolEntry> {
        let now = Date()
        let empty = SchoolEntry(date: now, kind: kind, frame: nil)
        guard let group = Bundle.main.object(forInfoDictionaryKey: "ShareGroup") as? String,
              let container = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group),
              let data = try? Data(contentsOf: container.appendingPathComponent("Library/Caches/Widgets/" + kind.rawValue)),
              let schedule = try? JSONDecoder().decode(Schedule.self, from: data),
              let zone = TimeZone(identifier: schedule.timeZone) else {
            return Timeline(entries: [empty], policy: .never)
        }

        let clock = DateFormatter()
        clock.locale = Locale(identifier: "en_US_POSIX")
        clock.timeZone = zone
        clock.dateFormat = "yyyy-MM-dd'T'HH:mm"
        let current = clock.string(from: now)
        let frame = schedule.entries.last { $0.at <= current }
        var entries = [SchoolEntry(date: now, kind: kind, frame: frame)]
        // WidgetKit can render the next day of transitions without waking the app.
        for change in schedule.entries where change.at > current {
            if entries.count == 32 { return Timeline(entries: entries, policy: .atEnd) }
            guard let date = clock.date(from: change.at) else { continue }
            entries.append(SchoolEntry(date: date, kind: kind, frame: change))
        }
        return Timeline(entries: entries, policy: .never)
    }

    private func sample() -> SchoolEntry {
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
            frame.rows = [
                SchoolRow(title: math, detail: "A 104", label: "9:00–9:45", path: "", active: true),
                SchoolRow(title: biology, detail: "B 208", label: "10:00–10:45", path: ""),
                SchoolRow(title: english, detail: "A 104", label: "11:00–11:45", path: "")
            ]
        case .tasks:
            frame.rows = [
                SchoolRow(title: String(localized: "Equations"), detail: math, label: today, path: ""),
                SchoolRow(title: String(localized: "Lab Report"), detail: biology, label: tomorrow, path: "")
            ]
        }
        return SchoolEntry(date: Date(), kind: kind, frame: frame)
    }
}
