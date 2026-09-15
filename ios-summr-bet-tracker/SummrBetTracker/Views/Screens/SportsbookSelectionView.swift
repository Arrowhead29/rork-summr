//
//  SportsbookSelectionView.swift
//  SummrBetTracker
//

import SwiftUI

/// Toggles which sportsbooks appear in bet and promo pickers.
struct SportsbookSelectionView: View {
    @Environment(AppStore.self) private var store
    @Environment(\.palette) private var palette
    @Environment(\.isDarkTheme) private var isDark

    private var enabled: [String] { store.settings.enabledSportsbooks }

    private var books: [String] {
        SportsData.sportsbooks.filter { $0 != "Other" }.sorted()
    }

    var body: some View {
        ZStack {
            palette.background.ignoresSafeArea()

            ScrollView {
                VStack(alignment: .leading, spacing: 0) {
                    Text("Select which sportsbooks appear in your drop-downs when adding or editing bets.")
                        .font(.system(size: 13))
                        .foregroundStyle(palette.textMuted)
                        .lineSpacing(4)
                        .padding(.leading, 4)
                        .padding(.bottom, 16)

                    HStack(spacing: 10) {
                        Button {
                            Haptics.medium()
                            store.settings.enabledSportsbooks = books
                        } label: {
                            Text("Select All")
                                .font(.system(size: 14, weight: .semibold))
                                .foregroundStyle(.white)
                                .frame(maxWidth: .infinity)
                                .padding(.vertical, 10)
                                .background(palette.teal, in: .rect(cornerRadius: 10))
                        }
                        .buttonStyle(.plain)

                        Button {
                            Haptics.medium()
                            store.settings.enabledSportsbooks = []
                        } label: {
                            Text("Clear All")
                                .font(.system(size: 14, weight: .semibold))
                                .foregroundStyle(palette.textSecondary)
                                .frame(maxWidth: .infinity)
                                .padding(.vertical, 10)
                                .overlay {
                                    RoundedRectangle(cornerRadius: 10)
                                        .strokeBorder(palette.border, lineWidth: 1.5)
                                }
                        }
                        .buttonStyle(.plain)
                    }
                    .padding(.bottom, 20)

                    VStack(spacing: 0) {
                        ForEach(Array(books.enumerated()), id: \.element) { index, book in
                            if index > 0 {
                                Rectangle()
                                    .fill(palette.border)
                                    .frame(height: 1)
                                    .padding(.leading, 16)
                            }
                            toggleRow(book)
                        }
                    }
                    .cardChrome(palette, isDark: isDark, elevated: true)
                    .entrance(delay: 0.08)
                }
                .padding(16)
                .padding(.bottom, 24)
            }
            .scrollIndicators(.hidden)
        }
        .navigationTitle("Sportsbooks")
        .navigationBarTitleDisplayMode(.inline)
    }

    private func toggleRow(_ book: String) -> some View {
        let isSelected = enabled.contains(book)
        return Button {
            Haptics.light()
            var updated = enabled
            if let index = updated.firstIndex(of: book) {
                updated.remove(at: index)
            } else {
                updated.append(book)
            }
            store.settings.enabledSportsbooks = updated
        } label: {
            HStack {
                Text(book)
                    .font(.system(size: 15, weight: .medium))
                    .foregroundStyle(palette.textPrimary)
                Spacer()
                SelectionCheckbox(isSelected: isSelected)
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 14)
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
    }
}
