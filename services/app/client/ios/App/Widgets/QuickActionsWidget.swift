import SwiftUI
import WidgetKit

struct QuickActionsWidget: Widget {
    private let kind = "quick-actions"

    var body: some WidgetConfiguration {
        if #available(iOS 17.0, *) {
            return AppIntentConfiguration(kind: kind, intent: GroupWidgetIntent.self, provider: ChosenGroupProvider()) { entry in
                QuickActionsView(groupId: entry.groupId)
            }
            .configurationDisplayName("Quick Actions")
            .description("Create a task, scan documents, or start a note.")
            .supportedFamilies([.systemSmall, .systemMedium])
        } else {
            return StaticConfiguration(kind: kind, provider: ActionsProvider()) { _ in
                QuickActionsView(groupId: nil)
            }
            .configurationDisplayName("Quick Actions")
            .description("Create a task, scan documents, or start a note.")
            .supportedFamilies([.systemMedium])
        }
    }
}

/// The app runs the actions instead (WidgetActionIntent).
func performWidgetAction(_ action: String, groupId: String?) {}

private struct ActionsEntry: TimelineEntry {
    let date = Date()
    var groupId: String? = nil
}

// These actions work as soon as the widget is added, even before the first sync.
private struct ActionsProvider: TimelineProvider {
    func placeholder(in context: Context) -> ActionsEntry { ActionsEntry() }

    func getSnapshot(in context: Context, completion: @escaping (ActionsEntry) -> Void) {
        completion(ActionsEntry())
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<ActionsEntry>) -> Void) {
        completion(Timeline(entries: [ActionsEntry()], policy: .never))
    }
}

@available(iOS 17.0, *)
private struct ChosenGroupProvider: AppIntentTimelineProvider {
    func placeholder(in context: Context) -> ActionsEntry { ActionsEntry() }

    func snapshot(for configuration: GroupWidgetIntent, in context: Context) async -> ActionsEntry {
        ActionsEntry(groupId: configuration.group?.chosenId)
    }

    func timeline(for configuration: GroupWidgetIntent, in context: Context) async -> Timeline<ActionsEntry> {
        Timeline(entries: [ActionsEntry(groupId: configuration.group?.chosenId)], policy: .never)
    }
}

private struct QuickActionsView: View {
    let groupId: String?
    @Environment(\.widgetFamily) private var family

    var body: some View {
        if #available(iOS 17.0, *) {
            actions.containerBackground(for: .widget) { Color(uiColor: .systemBackground) }
        } else {
            actions.padding(12).background(Color(uiColor: .systemBackground))
        }
    }

    private var actions: some View {
        QuickActions(groupId: groupId, style: family == .systemSmall ? .list : .row)
    }
}

/// The app's three quick actions, on their own or beside the schedule.
struct QuickActions: View {
    enum Style {
        /// Labeled icons side by side, across a widget of their own.
        case row
        /// The same with smaller icons, below the lessons.
        case compactRow
        /// Icons alone, next to the lessons.
        case icons
        /// One line each, in the small size.
        case list
    }

    private struct Action {
        let path: String
        let label: LocalizedStringKey
        /// The first one the system has is shown: book pages arrived with iOS 17.
        let symbols: [String]

        var image: Image {
            Image(systemName: symbols.first { UIImage(systemName: $0) != nil } ?? symbols[0])
        }
    }

    private static let all = [
        Action(path: "new-task", label: "New Task", symbols: ["checklist"]),
        Action(path: "scan-documents", label: "Scan", symbols: ["doc.viewfinder"]),
        Action(path: "new-note", label: "New Note", symbols: ["book.pages", "book"])
    ]

    let groupId: String?
    let style: Style

    var body: some View {
        switch style {
        case .row, .compactRow:
            HStack(spacing: 0) { buttons }
        case .icons:
            VStack(spacing: 0) { buttons }
        case .list:
            if #available(iOS 17.0, *) { list }
        }
    }

    /// All labels get the largest size the longest of them fits in.
    @available(iOS 17.0, *)
    private var list: some View {
        ViewThatFits(in: .horizontal) {
            VStack(spacing: 0) { buttons }.font(.body.weight(.medium))
            VStack(spacing: 0) { buttons }.font(.subheadline.weight(.medium))
            VStack(spacing: 0) { buttons }.font(.footnote.weight(.medium))
        }
    }

    private var buttons: some View {
        ForEach(Self.all, id: \.path) { action in
            button(action)
                .frame(maxWidth: style == .icons ? nil : .infinity, maxHeight: style == .compactRow ? nil : .infinity)
                .accessibilityLabel(Text(action.label))
        }
    }

    @ViewBuilder
    private func button(_ action: Action) -> some View {
        if style == .list {
            if #available(iOS 17.0, *) {
                Button(intent: WidgetActionIntent(action: action.path, groupId: groupId)) { content(action) }
                    .buttonStyle(.plain)
            }
        } else if let url = link(action.path) {
            Link(destination: url) { content(action) }
        }
    }

    private func link(_ path: String) -> URL? {
        guard let app = Bundle.main.object(forInfoDictionaryKey: "AppScheme") as? String,
              var link = URLComponents(string: app + "://widget/" + path) else { return nil }
        if let groupId { link.queryItems = [URLQueryItem(name: "group", value: groupId)] }
        return link.url
    }

    @ViewBuilder
    private func content(_ action: Action) -> some View {
        switch style {
        case .row:
            VStack(spacing: 9) {
                icon(action, size: 52)
                label(action).font(.subheadline.weight(.medium))
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .contentShape(Rectangle())
        case .compactRow:
            VStack(spacing: 5) {
                icon(action, size: 40)
                label(action).font(.caption.weight(.medium))
            }
            .frame(maxWidth: .infinity)
            .contentShape(Rectangle())
        case .icons:
            icon(action, size: 34)
                .frame(maxHeight: .infinity)
                .contentShape(Rectangle())
        case .list:
            // Without the circles of the other sizes, the labels fit unshortened.
            HStack(spacing: 8) {
                action.image
                    .font(.system(size: 17, weight: .medium))
                    .foregroundStyle(Color.primary)
                    .frame(width: 20)
                    .accessibilityHidden(true)
                label(action)
                Spacer(minLength: 0)
            }
            .frame(maxHeight: .infinity)
            .contentShape(Rectangle())
        }
    }

    private func icon(_ action: Action, size: CGFloat) -> some View {
        action.image
            .font(.system(size: size * 0.44, weight: .medium))
            .foregroundStyle(Color.primary)
            .frame(width: size, height: size)
            .background(Color.primary.opacity(0.07), in: Circle())
            .accessibilityHidden(true)
    }

    private func label(_ action: Action) -> some View {
        Text(action.label)
            .foregroundStyle(Color.primary)
            .lineLimit(1)
            .minimumScaleFactor(0.72)
    }
}
