import SwiftUI
import WidgetKit

struct SchoolWidgetView: View {
    let entry: SchoolEntry
    @Environment(\.widgetFamily) private var family
    @Environment(\.dynamicTypeSize) private var textSize

    private func destination(_ path: String?) -> URL? {
        guard let path, path.hasPrefix("/groups/"),
              let app = Bundle.main.object(forInfoDictionaryKey: "AppScheme") as? String else { return nil }
        return URL(string: app + "://widget" + path)
    }

    private var tapTarget: URL? {
        if family == .systemSmall, entry.frame?.holidays == nil, let row = entry.frame?.rows?.first {
            return destination(row.path)
        }
        return destination(entry.frame?.path)
    }

    private var showsActions: Bool { entry.showsActions && family != .systemSmall }

    var body: some View {
        if #available(iOS 17.0, *) {
            content.containerBackground(for: .widget) { Color(uiColor: .systemBackground) }
        } else {
            content.padding(16).background(Color(uiColor: .systemBackground))
        }
    }

    private var content: some View {
        Group {
            if showsActions && family == .systemLarge {
                VStack(spacing: 10) {
                    school
                    QuickActions(groupId: entry.groupId, style: .compactRow)
                }
            } else if showsActions {
                HStack(spacing: 14) {
                    school
                    QuickActions(groupId: entry.groupId, style: .icons)
                }
            } else {
                school
            }
        }
        .widgetURL(tapTarget)
    }

    private var school: some View {
        Group {
            if let frame = entry.frame, let days = frame.days {
                countdown(days: days, frame: frame)
            } else if let frame = entry.frame, let holidays = frame.holidays {
                self.holidays(holidays, frame: frame)
            } else if let frame = entry.frame, let rows = frame.rows, let first = rows.first {
                if family == .systemSmall {
                    focus(first, heading: frame.heading)
                } else {
                    agenda(rows, heading: frame.heading, note: frame.note)
                }
            } else {
                VStack(alignment: .leading, spacing: 6) {
                    Text(entry.kind.title).font(.subheadline.weight(.semibold)).foregroundStyle(Color.secondary)
                    Group {
                        if entry.frame == nil || entry.frame?.expired == true { Text("Open Olauda") }
                        else if let heading = entry.frame?.heading { Text(heading) }
                        else { Text(entry.kind.empty) }
                    }
                    .font(.headline).lineLimit(3)
                    if let note = entry.frame?.note {
                        Text(note.text).font(.subheadline).foregroundStyle(Color.secondary).lineLimit(2)
                    }
                }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .minimumScaleFactor(0.8)
        .privacySensitive()
    }

    private func holidays(_ holidays: SchoolHolidays, frame: SchoolFrame) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            // One long word shrinks instead of breaking in two.
            Text(holidays.title).font(family == .systemSmall ? .title3.bold() : .title2.bold())
                .lineLimit(holidays.title.contains(" ") ? 3 : 1).minimumScaleFactor(0.6)
            if family == .systemLarge {
                if let note = frame.note { link(note) }
                Spacer(minLength: 8)
                daysLeft(holidays.days, size: 88)
                Text(holidays.back).font(.headline).lineLimit(1)
                Text(holidays.date).font(.subheadline).foregroundStyle(Color.secondary).lineLimit(1)
                Spacer(minLength: 8)
            } else {
                if family == .systemSmall { Spacer(minLength: 2) }
                Text(holidays.detail).font(.subheadline.weight(.medium)).foregroundStyle(Color.secondary).lineLimit(3)
                if let note = frame.note, family == .systemMedium { link(note) }
            }
        }
    }

    private func daysLeft(_ days: Int, size: CGFloat) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: size / 10) {
            Text(days, format: .number)
                .font(.system(size: size, weight: .semibold, design: .rounded))
            Text(days == 1 ? LocalizedStringKey("day") : LocalizedStringKey("days"))
                .font(size > 50 ? .title3.weight(.medium) : .subheadline.weight(.medium))
        }
        .lineLimit(1).minimumScaleFactor(0.65)
    }

    @ViewBuilder
    private func link(_ note: SchoolNote) -> some View {
        let text = Text(note.text).font(.footnote.weight(.semibold)).foregroundStyle(Color.primary).lineLimit(1)
        if let url = destination(note.path) {
            Link(destination: url) { text }
        } else {
            text
        }
    }

    private func countdown(days: Int, frame: SchoolFrame) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            daysLeft(days, size: 50)
            Spacer(minLength: 2)
            Text(frame.heading ?? "").font(.headline).lineLimit(2)
            Text(frame.detail ?? "").font(.subheadline).foregroundStyle(Color.secondary).lineLimit(1)
        }
        .accessibilityElement(children: .combine)
    }

    private func focus(_ row: SchoolRow, heading: String?) -> some View {
        VStack(alignment: .leading, spacing: 3) {
            Group {
                if row.active == true { Text("Now") }
                else { Text(heading ?? row.label) }
            }
            .font(.subheadline.weight(.semibold)).foregroundStyle(Color.secondary).lineLimit(1)
            Spacer(minLength: 3)
            Text(row.title).font(.title3.bold()).lineLimit(row.title.contains(" ") ? 2 : 1)
                .minimumScaleFactor(0.75)
            if !row.detail.isEmpty {
                Text(row.detail).font(.subheadline).foregroundStyle(Color.secondary).lineLimit(1)
            }
            if entry.kind == .schedule {
                Text(row.label).font(.footnote.weight(.medium)).monospacedDigit().lineLimit(1)
            }
        }
        .accessibilityElement(children: .combine)
    }

    private func agenda(_ rows: [SchoolRow], heading: String?, note: SchoolNote?) -> some View {
        let large = family == .systemLarge
        let showDetails = large || (rows.count <= 2 && textSize < .xxLarge)
        // The quick actions take the place of a lesson in the large size.
        let room = textSize >= .xxLarge ? (large ? 4 : 2) : (large ? 5 : 3)
        let capacity = large && showsActions ? room - 1 : room
        return VStack(alignment: .leading, spacing: 4) {
            HStack(alignment: .firstTextBaseline, spacing: 10) {
                Group {
                    if let heading { Text(heading) }
                    else { Text(entry.kind.title) }
                }
                .font(.subheadline.weight(.semibold)).foregroundStyle(Color.secondary).lineLimit(1)
                .layoutPriority(1)
                Spacer(minLength: 0)
                if let note { link(note) }
            }
            ForEach(Array(rows.prefix(capacity).enumerated()), id: \.offset) { _, row in
                if let url = destination(row.path) {
                    Link(destination: url) { line(row, showDetails: showDetails) }
                } else {
                    line(row, showDetails: showDetails)
                }
            }
            if rows.count < capacity { Spacer(minLength: 0) }
        }
    }

    private func line(_ row: SchoolRow, showDetails: Bool) -> some View {
        let active = row.active == true
        // Beside the quick actions, the subject needs the space more than the lesson's end.
        let time = showsActions && !showDetails ? row.start ?? row.label : row.label
        return HStack(spacing: 9) {
            if entry.kind == .schedule {
                Capsule().fill(active ? Color.primary : Color.secondary.opacity(0.28))
                    .frame(width: 3, height: showDetails ? 34 : 18)
            }
            VStack(alignment: .leading, spacing: 2) {
                Text(row.title).font(.subheadline.weight(.semibold)).lineLimit(1)
                if showDetails && !row.detail.isEmpty {
                    Text(row.detail).font(.footnote).foregroundStyle(Color.secondary).lineLimit(1)
                }
            }
            if !showDetails && entry.kind == .schedule && !row.detail.isEmpty {
                Text(row.detail).font(.caption).foregroundStyle(Color.secondary).lineLimit(1).layoutPriority(1)
            }
            Spacer(minLength: 0)
            Text(time).font(.footnote.weight(.medium)).monospacedDigit()
                .foregroundStyle(active ? Color.primary : Color.secondary)
                .lineLimit(1).layoutPriority(1)
        }
        .foregroundStyle(Color.primary)
        .frame(minHeight: showDetails ? 40 : 24, maxHeight: showDetails ? 56 : 36)
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
        .accessibilityValue(active ? Text("Now") : Text(""))
    }
}
