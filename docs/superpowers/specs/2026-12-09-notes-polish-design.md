# Notes polish (owner feedback on PR #32)

## Why
The owner tried the Notes tab and found three problems:
- A new note that is left empty flashes into the list and then disappears.
- The filter row is long.
- The category rows look misaligned.

The aim is a calmer Notes tab that only saves what the user means to keep.

## Decisions by the owner
- **Search:** matches text anywhere inside a word, in English and in Greek. This is done (679fb0a).
- **New notes:**
  - The + button always makes a text note. Checklist is reached from the note's ⋯ menu ("Convert to checklist").
  - A new note is saved only when the user presses **Save**.
  - Existing notes keep saving automatically.
- **Filters:** show only the active filter, as one button ("All notes ▾"). Tapping it opens a list of every filter.
- **Categories editor:** remove the coloured dot on the left of each row. Align the icon with the title.
- **Spacing:** add space between the filter button and the first note.

## Design
1. **The + button opens a new-note screen that is not saved yet.** The note is not in the database.
   - **Header:** Cancel on the left, Save on the right.
     - Save is disabled while the note is empty. Emptiness uses the same rule as today (`isEmptyNote`).
   - **Saving:** Save creates the note with its title, body or items, kind, and the category of the active filter (as today). The screen then closes back to the list.
   - **Leaving without saving:** Cancel, swipe-down or Back with something typed asks "Discard this note?" with the choices Keep editing / Discard. An empty draft just closes.
   - **⋯ menu on a new note:** only "Convert to checklist" / "Convert to text". Pin, Make reminder, Archive and Delete appear once the note is saved.
   - Remove the new-note chooser (`showNewNoteChooser`) and its strings if nothing else uses them.
2. **Existing notes are unchanged.** They still autosave. The `deleteIfEmpty` clean-up stays for notes that are emptied later.
3. **The filter button** sits under the search bar and shows the active filters, then ▾:
   - one filter: its icon and name ("🛒 Groceries ▾")
   - two: both names ("Groceries, Work ▾")
   - three or more: a count ("3 filters ▾")
   - none: "All notes ▾"

   **More than one filter can be active (owner request):**
   - **Categories and "No category"** can be ticked together. The list then shows notes that are in **any** of the ticked ones, so Groceries + Work shows both.
   - **Archived** is a switch on top of the rest. On its own it shows every archived note. With categories ticked, it shows the archived notes in those categories. Archived notes are never mixed with active ones.
   - **All notes** clears every tick.
   - **New notes:** a note created while exactly one category is ticked goes into that category. In every other case it gets no category.
   - Drag-to-reorder in "My order" works in any filtered view, as it does today for a single category.

   Tapping the button opens a sheet with:
   - All notes
   - each category (icon + name)
   - No category
   - Archived
   - a separator, then Edit categories

   Each row shows a ✓ when it is ticked. Tapping a row ticks or unticks it without closing the sheet, and the list behind updates straight away. A Done button closes the sheet.

   The type changes from a single `NotesFilter` to `{ categoryIds: string[]; noCategory: boolean; archived: boolean }`. "All notes" is empty lists with both flags false.
   - The sheet is the same on iOS and Android, because Android's native alert holds only 3 buttons. It is an expo-router form-sheet route, like the existing sheets.
   - It must work at large text.
4. **Spacing:** use a theme spacing token between the filter button and the list (space.md, checked on the SE).
5. **Category rows:** show the icon in the category colour. Drop the dot. Centre the icon vertically on the title's line.

## Out of scope
- Saving behaviour for existing notes.
- The Home "pinned notes" card.
- Sync.

## Testing
- Unit tests:
  - the view model for the new-note save/discard flow
  - the filter sheet
  - the category row without the dot
- Maestro flows 10 to 14 need updating where they rely on the chooser, on autosave of new notes, or on the chips.
- Screenshots on the SE at large and accessibility-extra-large text, English and Greek.
