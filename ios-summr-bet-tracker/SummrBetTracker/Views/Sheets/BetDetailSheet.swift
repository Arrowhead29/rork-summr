//
//  BetDetailSheet.swift
//  SummrBetTracker
//

import SwiftUI

/// Detail sheet for a single bet: settle it, toggle leg results, edit or delete.
struct BetDetailSheet: View {
    let betID: String

    @Environment(AppStore.self) private var store
    @Environment(\.palette) private var palette
    @Environment(\.isDarkTheme) private var isDark
    @Environment(\.dismiss) private var dismiss

    @State private var editPresented = false
    @State private var deleteConfirmPresented = false

    private var bet: Bet? { store.bet(id: betID) }

    var body: some View {
        NavigationStack {
            Group {
                if let bet {
                    content(bet)
                } else {
                    Text("Bet not found")
                        .font(.system(size: 16))
                        .foregroundStyle(palette.textMuted)
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                }
            }
            .background(palette.background)
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    HStack(spacing: 14) {
                        Button {
                            Haptics.medium()
                            deleteConfirmPresented = true
                        } label: {
                            Image(systemName: "trash")
                                .foregroundStyle(palette.loss)
                        }

                        Button {
                            Haptics.light()
                            editPresented = true
                        } label: {
                            Image(systemName: "pencil")
                                .foregroundStyle(palette.orange)
                        }
                    }
                }
                ToolbarItem(placement: .topBarTrailing) {
                    Button {
                        dismiss()
                    } label: {
                        Image(systemName: "xmark")
                            .foregroundStyle(palette.textMuted)
                    }
                }
            }
        }
        .presentationDetents([.medium, .large])
        .presentationContentInteraction(.scrolls)
        .sheet(isPresented: $editPresented) {
            if let bet {
                BetFormSheet(mode: .edit(bet))
            }
        }
        .confirmationDialog(
            "Delete this bet?",
            isPresented: $deleteConfirmPresented,
            titleVisibility: .visible
        ) {
            Button("Delete", role: .destructive) {
                Haptics.warning()
                store.deleteBet(id: betID)
                dismiss()
            }
            Button("Cancel", role: .cancel) {}
        }
    }

    private func content(_ bet: Bet) -> some View {
        ScrollView {
            VStack(spacing: 12) {
                statusPicker(bet)
                profitCard(bet)
                selectionsCard(bet)
                detailsCard(bet)

                if let note = bet.note, !note.isEmpty {
                    noteCard(note)
                }
            }
            .padding(16)
            .padding(.bottom, 20)
        }
        .scrollIndicators(.hidden)
    }

    private func statusPicker(_ bet: Bet) -> some View {
        HStack(spacing: 8) {
            ForEach([BetResult.win, .loss, .push, .pending], id: \.self) { status in
                let isSelected = bet.status == status
                Button {
                    Haptics.light()
                    withAnimation(.snappy(duration: 0.25)) {
                        store.updateBet(id: bet.id) { $0.status = status }
                    }
                } label: {
                    Text(status.label.uppercased())
                        .font(.system(size: 13, weight: .heavy))
                        .foregroundStyle(isSelected ? palette.color(for: status) : palette.textMuted)
                        .opacity(isSelected ? 1 : 0.4)
                        .padding(.horizontal, 14)
                        .padding(.vertical, 8)
                        .background(
                            isSelected ? palette.background(for: status) : .clear,
                            in: .rect(cornerRadius: 10)
                        )
                }
                .buttonStyle(.plain)
            }
        }
        .frame(maxWidth: .infinity)
        .padding(.bottom, 4)
    }

    private func profitCard(_ bet: Bet) -> some View {
        VStack(spacing: 4) {
            Text(profitLabel(bet.status))
                .font(.system(size: 13))
                .foregroundStyle(palette.textMuted)

            Text(bet.status == .pending
                 ? "—"
                 : Calculations.format(bet.profit, mode: store.trackingMode, unitSize: store.unitSize))
                .font(.system(size: 32, weight: .heavy))
                .foregroundStyle(bet.status == .pending ? palette.textMuted : palette.profitColor(bet.profit))
                .contentTransition(.numericText())
                .lineLimit(1)
                .minimumScaleFactor(0.6)
        }
        .frame(maxWidth: .infinity)
        .padding(20)
        .cardChrome(palette, isDark: isDark)
    }

    private func profitLabel(_ status: BetResult) -> String {
        switch status {
        case .win: "Profit"
        case .loss: "Loss"
        case .push: "Profit / Loss"
        case .pending: "Profit"
        }
    }

    private func selectionsCard(_ bet: Bet) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text("Selections")
                .font(.system(size: 12, weight: .semibold))
                .foregroundStyle(palette.textMuted)
                .padding(.bottom, 2)

            if bet.isParlay, let legs = bet.parlayLegs, !legs.isEmpty {
                ForEach(legs) { leg in
                    HStack {
                        Text(leg.betType.isEmpty ? leg.team : "\(leg.team) \(leg.betType)")
                            .font(.system(size: 13, weight: .semibold))
                            .foregroundStyle(palette.textPrimary)
                            .lineLimit(1)

                        Spacer(minLength: 8)

                        HStack(spacing: 8) {
                            ForEach([BetResult.win, .loss, .push, .pending], id: \.self) { status in
                                Button {
                                    Haptics.light()
                                    store.updateBet(id: bet.id) { stored in
                                        stored.parlayLegs = stored.parlayLegs?.map { candidate in
                                            var updated = candidate
                                            if updated.id == leg.id { updated.status = status }
                                            return updated
                                        }
                                    }
                                } label: {
                                    LegStatusDot(status: status, size: 16)
                                        .opacity(leg.status == status ? 1 : 0.2)
                                        .frame(width: 26, height: 30)
                                        .contentShape(.rect)
                                }
                                .buttonStyle(.plain)
                            }
                        }
                    }
                }
            } else {
                Text(bet.displayTitle)
                    .font(.system(size: 13, weight: .semibold))
                    .foregroundStyle(palette.textPrimary)
                    .lineLimit(1)
                    .padding(.vertical, 4)
            }
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .cardChrome(palette, isDark: isDark)
    }

    private func detailsCard(_ bet: Bet) -> some View {
        VStack(spacing: 0) {
            detailRow("Date", bet.date.formatted(.dateTime.month(.defaultDigits).day().year(.twoDigits)))
            if let sportsbook = bet.sportsbook, !sportsbook.isEmpty {
                detailRow("Sportsbook", sportsbook)
            }
            if let league = bet.league, !league.isEmpty {
                detailRow("League", league)
            }
            if bet.isFreeBet {
                detailRow("Free Bet", "Yes", valueColor: palette.teal)
            }
            detailRow("Stake", Calculations.formatCurrencyAbs(bet.amount))
            detailRow("To Win", Calculations.formatCurrencyAbs(bet.toWin))
            detailRow("Odds", Calculations.formatOdds(bet.odds), isLast: true)
        }
        .padding(16)
        .cardChrome(palette, isDark: isDark)
    }

    private func detailRow(
        _ label: String,
        _ value: String,
        valueColor: Color? = nil,
        isLast: Bool = false
    ) -> some View {
        VStack(spacing: 0) {
            HStack {
                Text(label)
                    .font(.system(size: 14))
                    .foregroundStyle(palette.textMuted)
                Spacer()
                Text(value)
                    .font(.system(size: 14, weight: .semibold))
                    .foregroundStyle(valueColor ?? palette.textPrimary)
            }
            .padding(.vertical, 10)

            if !isLast {
                Rectangle().fill(palette.border).frame(height: 0.5)
            }
        }
    }

    private func noteCard(_ note: String) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text("Notes")
                .font(.system(size: 12, weight: .semibold))
                .foregroundStyle(palette.textMuted)
            Text(note)
                .font(.system(size: 14))
                .foregroundStyle(palette.textSecondary)
                .lineSpacing(4)
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .cardChrome(palette, isDark: isDark)
    }
}
