import AppIntents

/// The app's Siri phrases (English: Siri has no Greek). Each phrase names the app, as Apple requires.
struct AdmoneoShortcuts: AppShortcutsProvider {
  static var appShortcuts: [AppShortcut] {
    AppShortcut(
      intent: AddReminderIntent(),
      phrases: ["Add a reminder in \(.applicationName)", "Remind me in \(.applicationName)", "New \(.applicationName) reminder"],
      shortTitle: LocalizedStringResource("Add reminder", table: "Siri"),
      systemImageName: "plus.circle"
    )
    AppShortcut(
      intent: NextReminderIntent(),
      phrases: ["What's next in \(.applicationName)", "My next reminder in \(.applicationName)", "What's next on \(.applicationName)"],
      shortTitle: LocalizedStringResource("Next reminder", table: "Siri"),
      systemImageName: "bell"
    )
    AppShortcut(
      intent: MarkNextDoneIntent(),
      phrases: ["Mark my next \(.applicationName) reminder done", "Done with my next \(.applicationName) reminder"],
      shortTitle: LocalizedStringResource("Mark next done", table: "Siri"),
      systemImageName: "checkmark.circle"
    )
    AppShortcut(
      intent: NewNoteIntent(),
      phrases: ["New note in \(.applicationName)", "New \(.applicationName) note"],
      shortTitle: LocalizedStringResource("New note", table: "Siri"),
      systemImageName: "square.and.pencil"
    )
    AppShortcut(
      intent: OpenNotesIntent(),
      phrases: ["Show my notes in \(.applicationName)", "Open \(.applicationName) notes"],
      shortTitle: LocalizedStringResource("Open notes", table: "Siri"),
      systemImageName: "note.text"
    )
  }
}
