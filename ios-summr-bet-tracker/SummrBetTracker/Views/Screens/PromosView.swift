//
//  PromosView.swift
//  SummrBetTracker
//

import SwiftUI

/// List of saved sportsbook promos and boosts.
struct PromosView: View {
    @Environment(AppStore.self) private var store
    @Environment(\.palette) private var palette
    @Environment(\.isDarkTheme) private var isDark

    @State private var editingPromo: Promo?

    private var promos: [Promo] {
        store.promos.sorted { $0.createdAt > $1.createdAt }
    }

    /// Deletes the promos swiped away from the list.
    private func deletePromos(at offsets: IndexSet) {
        for index in offsets where promos.indices.contains(index) {
            store.deletePromo(id: promos[index].id)
        }
        Haptics.medium()
    }

    var body: some View {
        ZStack {
            palette.background.ignoresSafeArea()

            if promos.isEmpty {
                EmptyStateView(
                    systemImage: "tag",
                    title: "No Promos Yet",
                    subtitle: "Track available sportsbook promos\nand boosts in one place",
                    hint: "Tap + to add a promo"
                )
            } else {
                List {
                    ForEach(Array(promos.enumerated()), id: \.element.id) { index, promo in
                        Button {
                            Haptics.light()
                            editingPromo = promo
                        } label: {
                            PromoCard(
                                promo: promo,
                                isNew: store.newPromoID == promo.id,
                                delay: store.newPromoID == promo.id ? 0 : min(Double(index) * 0.05, 0.35)
                            )
                        }
                        .buttonStyle(BetCardButtonStyle())
                        .listRowInsets(EdgeInsets(top: 0, leading: 16, bottom: 0, trailing: 16))
                        .listRowSeparator(.hidden)
                        .listRowBackground(Color.clear)
                    }
                    .onDelete { offsets in
                        deletePromos(at: offsets)
                    }
                }
                .listStyle(.plain)
                .scrollContentBackground(.hidden)
                .listRowSpacing(12)
                .contentMargins(.top, 16, for: .scrollContent)
                .contentMargins(.bottom, 24, for: .scrollContent)
                .scrollIndicators(.hidden)
            }
        }
        .wordmarkNavigationTitle()
        .sheet(item: $editingPromo) { promo in
            PromoFormSheet(editingPromo: promo)
        }
    }
}

/// Card summarising one promo's book, leagues, boost and max stake.
struct PromoCard: View {
    let promo: Promo
    var isNew: Bool = false
    var delay: Double = 0

    @Environment(\.palette) private var palette
    @Environment(\.isDarkTheme) private var isDark

    private var metaLine: String {
        var parts: [String] = []
        if !promo.leagues.isEmpty { parts.append(promo.leagues.joined(separator: ", ")) }
        if promo.percentage > 0 { parts.append("\(Calculations.formatPlain(promo.percentage))%") }
        if !promo.details.isEmpty { parts.append(promo.details) }
        return parts.joined(separator: "  ·  ")
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 8) {
                Text(promo.sportsbook)
                    .font(.system(size: 16, weight: .bold))
                    .kerning(-0.2)
                    .foregroundStyle(palette.textPrimary)
                    .lineLimit(1)

                Spacer(minLength: 4)

                if promo.maxBet > 0 {
                    Text(Calculations.formatCurrencyAbs(promo.maxBet))
                        .font(.system(size: 15, weight: .bold))
                        .foregroundStyle(palette.win)
                }
            }

            if !metaLine.isEmpty {
                Text(metaLine)
                    .font(.system(size: 13))
                    .foregroundStyle(palette.textSecondary)
                    .lineSpacing(3)
                    .lineLimit(2)
                    .multilineTextAlignment(.leading)
            }
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .cardChrome(palette, isDark: isDark, cornerRadius: 14)
        .entrance(delay: delay, offset: isNew ? 30 : 14, scale: isNew ? 0.9 : 1)
    }
}
