import SwiftUI
import WidgetKit

struct QuickActionsWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "quick-actions", provider: ActionsProvider()) { _ in
            QuickActionsView()
        }
        .configurationDisplayName("Quick Actions")
        .description("Create a task, scan documents, or start a note.")
        .supportedFamilies([.systemMedium])
    }
}

// These links work as soon as the widget is added, even before the first sync.
private struct ActionsProvider: TimelineProvider {
    struct Entry: TimelineEntry {
        let date = Date()
    }

    func placeholder(in context: Context) -> Entry { Entry() }

    func getSnapshot(in context: Context, completion: @escaping (Entry) -> Void) {
        completion(Entry())
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<Entry>) -> Void) {
        completion(Timeline(entries: [Entry()], policy: .never))
    }
}

private struct QuickActionsView: View {
    var body: some View {
        if #available(iOS 17.0, *) {
            actions.containerBackground(for: .widget) { Color(uiColor: .systemBackground) }
        } else {
            actions.padding(12).background(Color(uiColor: .systemBackground))
        }
    }

    private var actions: some View {
        HStack(spacing: 0) {
            action("New Task", path: "new-task", symbol: "checklist")
            action("Scan", path: "scan-documents", symbol: "doc.viewfinder")
            action("New Note", path: "new-note", symbol: "square.and.pencil")
        }
    }

    @ViewBuilder
    private func action(_ label: LocalizedStringKey, path: String, symbol: String) -> some View {
        if let app = Bundle.main.object(forInfoDictionaryKey: "AppScheme") as? String,
           let url = URL(string: app + "://widget/" + path) {
            Link(destination: url) {
                VStack(spacing: 9) {
                    Image(systemName: symbol)
                        .font(.system(size: 23, weight: .medium))
                        .foregroundStyle(Color.primary)
                        .frame(width: 52, height: 52)
                        .background(Color.primary.opacity(0.07), in: Circle())
                        .accessibilityHidden(true)
                    Text(label)
                        .font(.subheadline.weight(.medium))
                        .foregroundStyle(Color.primary)
                        .lineLimit(1)
                        .minimumScaleFactor(0.72)
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .contentShape(Rectangle())
            }
            .accessibilityLabel(Text(label))
        }
    }
}
