import SwiftUI
import TownLensKit
import WidgetKit

@main
struct TownLensWidgets: WidgetBundle {
    var body: some Widget { StatusWidget() }
}

struct StatusWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "status", provider: StatusProvider()) { e in
            StatusWidgetView(entry: e)
                .containerBackground(for: .widget) { Ink.ground }
                .widgetURL(URL(string: "townlens://status"))
        }
        .configurationDisplayName("Caño Negro")
        .description(Lang.system == .es ? "El agua del humedal en la última pasada del radar." : "The wetland's water on the latest radar pass.")
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular, .accessoryInline, .accessoryCircular])
    }
}

/// The widget reads its own bundled copy of the pass list (App Groups may not be available with a free Apple ID).
struct StatusProvider: TimelineProvider {
    func load() -> Status? {
        guard let root = Bundle.main.url(forResource: "Data", withExtension: nil), let s = try? DataStore(root: root) else { return nil }
        return s.status()
    }

    func placeholder(in context: Context) -> StatusEntry { StatusEntry(date: .now, status: load()) }
    func getSnapshot(in context: Context, completion: @escaping (StatusEntry) -> Void) { completion(StatusEntry(date: .now, status: load())) }
    func getTimeline(in context: Context, completion: @escaping (Timeline<StatusEntry>) -> Void) {
        completion(Timeline(entries: [StatusEntry(date: .now, status: load())], policy: .after(.now.addingTimeInterval(6 * 3600))))
    }
}

