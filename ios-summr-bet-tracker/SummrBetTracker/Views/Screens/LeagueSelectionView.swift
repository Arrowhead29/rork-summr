//
//  LeagueSelectionView.swift
//  SummrBetTracker
//

import SwiftUI

/// Toggles which leagues appear in bet and promo pickers.
struct LeagueSelectionView: View {
    @Environment(AppStore.self) private var store
    @Environment(\.palette) private var palette
    @Environment(\.isDarkTheme) private var isDark

    private var enabled: [String] { store.settings.enabledLeagues }

    var body: some View {
        ZStack {
            palette.background.ignoresSafeArea()

            ScrollView {
                VStack(alignment: .leading, spacing: 0) {
                    Text("Select which leagues appear in your drop-downs when adding or editing bets.")
                        .font(.system(size: 13))
                        .foregroundStyle(palette.textMuted)
                        .lineSpacing(4)
                        .padding(.leading, 4)
                        .padding(.bottom, 16)

                    HStack(spacing: 10) {
                        Button {
                            Haptics.medium()
                            store.settings.enabledLeagues = SportsData.leagues.filter { $0 != "Other" }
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
                            store.settings.enabledLeagues = []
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

                    ForEach(Array(SportsData.leaguesBySport.enumerated()), id: \.element.sport) { index, group in
                        VStack(alignment: .leading, spacing: 8) {
                            Text(group.sport.uppercased())
                                .font(.system(size: 12, weight: .bold))
                                .kerning(0.8)
                                .foregroundStyle(palette.textMuted)
                                .padding(.leading, 4)

                            VStack(spacing: 0) {
                                ForEach(Array(group.leagues.enumerated()), id: \.element) { legIndex, league in
                                    if legIndex > 0 {
                                        Rectangle()
                                            .fill(palette.border)
                                            .frame(height: 1)
                                            .padding(.leading, 16)
                                    }
                                    toggleRow(league)
                                }
                            }
                            .cardChrome(palette, isDark: isDark, elevated: true)
                        }
                        .padding(.bottom, 20)
                        .entrance(delay: min(Double(index) * 0.05, 0.3))
                    }
                }
                .padding(16)
                .padding(.bottom, 24)
            }
            .scrollIndicators(.hidden)
        }
        .navigationTitle("Leagues")
        .navigationBarTitleDisplayMode(.inline)
    }

    private func toggleRow(_ league: String) -> some View {
        let isSelected = enabled.contains(league)
        return Button {
            Haptics.light()
            var updated = enabled
            if let index = updated.firstIndex(of: league) {
                updated.remove(at: index)
            } else {
                updated.append(league)
            }
            store.settings.enabledLeagues = updated
        } label: {
            HStack {
                Text(league)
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

/// Rounded checkbox used across the selection screens.
struct SelectionCheckbox: View {
    let isSelected: Bool

    @Environment(\.palette) private var palette

    var body: some View {
        RoundedRectangle(cornerRadius: 7)
            .fill(isSelected ? palette.teal : palette.cardLight)
            .frame(width: 24, height: 24)
            .overlay {
                RoundedRectangle(cornerRadius: 7)
                    .strokeBorder(isSelected ? palette.teal : palette.border, lineWidth: 1.5)
            }
            .overlay {
                if isSelected {
                    Image(systemName: "checkmark")
                        .font(.system(size: 12, weight: .bold))
                        .foregroundStyle(.white)
                }
            }
            .animation(.snappy(duration: 0.18), value: isSelected)
    }
}
