//
//  ShareBetsSheet.swift
//  SummrBetTracker
//

import SwiftUI

/// Preview of the selected bets plus a native share action.
struct ShareBetsSheet: View {
    let bets: [Bet]
    var privacyMode: Bool

    @Environment(AppStore.self) private var store
    @Environment(\.palette) private var palette
    @Environment(\.isDarkTheme) private var isDark
    @Environment(\.dismiss) private var dismiss

    @State private var hideAmounts: Bool

    init(bets: [Bet], privacyMode: Bool) {
        self.bets = bets
        self.privacyMode = privacyMode
        _hideAmounts = State(initialValue: privacyMode)
    }

    private var totalProfit: Double {
        bets.filter { $0.status != .pending }.reduce(0) { $0 + $1.profit }
    }

    var body: some View {
        NavigationStack {
            VStack(spacing: 0) {
                ScrollView {
                    VStack(spacing: 12) {
                        summaryCard

                        ForEach(bets) { bet in
                            BetCard(bet: bet, privacyMode: hideAmounts)
                        }
                    }
                    .padding(16)
                }
                .scrollIndicators(.hidden)

                footer
            }
            .background(palette.background)
            .navigationTitle("Share Bets")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Button {
                        Haptics.light()
                        withAnimation(.snappy(duration: 0.2)) { hideAmounts.toggle() }
                    } label: {
                        Image(systemName: hideAmounts ? "eye.slash" : "eye")
                            .foregroundStyle(palette.textMuted)
                    }
                }
                ToolbarItem(placement: .topBarTrailing) {
                    Button {
                        dismiss()
                    } label: {
                        Image(systemName: "xmark").foregroundStyle(palette.textMuted)
                    }
                }
            }
        }
        .presentationDetents([.large])
        .presentationContentInteraction(.scrolls)
    }

    private var summaryCard: some View {
        VStack(spacing: 4) {
            Text("\(bets.count) BET\(bets.count == 1 ? "" : "S")")
                .font(.system(size: 12, weight: .medium))
                .kerning(0.8)
                .foregroundStyle(palette.textMuted)

            if hideAmounts {
                Text("Privacy Mode")
                    .font(.system(size: 14, weight: .semibold))
                    .kerning(1.5)
                    .foregroundStyle(palette.textMuted)
                    .padding(.top, 4)
            } else {
                Text(Calculations.format(totalProfit, mode: store.trackingMode, unitSize: store.unitSize))
                    .font(.system(size: 32, weight: .heavy))
                    .foregroundStyle(palette.profitColor(totalProfit))
                    .lineLimit(1)
                    .minimumScaleFactor(0.6)
            }
        }
        .frame(maxWidth: .infinity)
        .padding(20)
        .background(palette.cardGradient, in: .rect(cornerRadius: 20))
        .overlay {
            RoundedRectangle(cornerRadius: 20)
                .strokeBorder(isDark ? Color.white.opacity(0.08) : palette.border, lineWidth: 0.5)
        }
    }

    private var footer: some View {
        ShareLink(item: shareText) {
            HStack(spacing: 8) {
                Image(systemName: "square.and.arrow.up")
                    .font(.system(size: 15, weight: .semibold))
                Text("Share")
                    .font(.system(size: 15, weight: .bold))
            }
            .foregroundStyle(.white)
            .frame(maxWidth: .infinity)
            .padding(.vertical, 14)
            .background(palette.teal, in: .rect(cornerRadius: 14))
        }
        .padding(.horizontal, 16)
        .padding(.top, 12)
        .padding(.bottom, 8)
        .background(palette.background)
        .overlay(alignment: .top) {
            Rectangle().fill(palette.border).frame(height: 1)
        }
    }

    /// Plain-text slip of the selected bets for the share sheet.
    private var shareText: String {
        var lines: [String] = []
        for bet in bets {
            var line = bet.displayTitle
            if !hideAmounts {
                line += " — $\(Calculations.formatPlain(bet.amount)) to win $\(Calculations.formatPlain(bet.toWin))"
            }
            line += " (\(Calculations.formatOdds(bet.odds))) · \(bet.status.label)"
            lines.append(line)
        }
        if !hideAmounts {
            lines.append("")
            lines.append("Net: \(Calculations.format(totalProfit, mode: store.trackingMode, unitSize: store.unitSize))")
        }
        lines.append("")
        lines.append("Tracked with Summr")
        return lines.joined(separator: "\n")
    }
}
