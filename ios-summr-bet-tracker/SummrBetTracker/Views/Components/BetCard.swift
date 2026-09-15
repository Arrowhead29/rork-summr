//
//  BetCard.swift
//  SummrBetTracker
//

import SwiftUI

/// Row card summarising a single bet, including parlay leg breakdown.
struct BetCard: View {
    let bet: Bet
    var privacyMode: Bool = false
    var selectMode: Bool = false
    var isSelected: Bool = false
    var isNew: Bool = false
    var delay: Double = 0
    /// Reorder mode swaps rows for fresh views; skipping the entrance there
    /// keeps the transition straight into the jiggle animation.
    var animatesEntrance: Bool = true

    @Environment(\.palette) private var palette
    @Environment(\.isDarkTheme) private var isDark

    private var statusColor: Color { palette.color(for: bet.status) }

    private var fill: Color {
        if selectMode && isSelected { return palette.teal.opacity(0.10) }
        return bet.status == .pending ? palette.card : palette.background(for: bet.status)
    }

    private var stroke: Color? {
        if selectMode { return isSelected ? palette.teal : nil }
        guard bet.status != .pending else { return nil }
        return statusColor.opacity(0.3)
    }

    private var dateText: String {
        bet.date.formatted(.dateTime.month(.defaultDigits).day().year(.twoDigits))
    }

    private var metaLine: String {
        var parts = [dateText, bet.sportsbook ?? "Unknown"]
        if let league = bet.league, !league.isEmpty { parts.append(league) }
        return parts.joined(separator: " - ")
    }

    var body: some View {
        if animatesEntrance {
            content
                .entrance(delay: delay, offset: isNew ? 32 : 16, scale: isNew ? 0.9 : 1)
        } else {
            content
        }
    }

    private var content: some View {
        VStack(alignment: .leading, spacing: 0) {
            header
            details
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .cardChrome(palette, isDark: isDark, fill: fill, stroke: stroke)
    }

    private var header: some View {
        HStack(spacing: 6) {
            Text(metaLine)
                .font(.system(size: 11, weight: .medium))
                .foregroundStyle(palette.textMuted)
                .lineLimit(1)

            Spacer(minLength: 6)

            if selectMode {
                Circle()
                    .fill(isSelected ? palette.teal : .clear)
                    .frame(width: 16, height: 16)
                    .overlay {
                        Circle().strokeBorder(isSelected ? palette.teal : palette.textMuted, lineWidth: 1.5)
                    }
                    .overlay {
                        if isSelected {
                            Circle().fill(.white).frame(width: 8, height: 8)
                        }
                    }
            }

            Text(bet.status.label.uppercased())
                .font(.system(size: 11, weight: .bold))
                .kerning(0.5)
                .foregroundStyle(statusColor)
        }
        .padding(.bottom, 8)
    }

    private var details: some View {
        VStack(alignment: .leading, spacing: 2) {
            HStack(spacing: 6) {
                if bet.isFreeBet {
                    Text("FREE")
                        .font(.system(size: 9, weight: .bold))
                        .foregroundStyle(palette.background)
                        .padding(.horizontal, 5)
                        .padding(.vertical, 1)
                        .background(palette.fuschia, in: .rect(cornerRadius: 4))
                }

                if privacyMode {
                    Text(Calculations.formatOdds(bet.odds))
                        .font(.system(size: 13, weight: .bold))
                        .foregroundStyle(palette.teal)
                } else {
                    Text("$\(Calculations.formatPlain(bet.amount)) to win $\(Calculations.formatPlain(bet.toWin))")
                        .font(.system(size: 13))
                        .foregroundStyle(palette.textSecondary)
                        .lineLimit(1)
                    Text("(\(Calculations.formatOdds(bet.odds)))")
                        .font(.system(size: 13, weight: .bold))
                        .foregroundStyle(palette.teal)
                }

                Spacer(minLength: 4)

                if let note = bet.note, !note.isEmpty {
                    Text(note.uppercased())
                        .font(.system(size: 9, weight: .bold))
                        .foregroundStyle(palette.background)
                        .lineLimit(1)
                        .padding(.horizontal, 5)
                        .padding(.vertical, 1)
                        .background(palette.orange, in: .rect(cornerRadius: 4))
                        .frame(maxWidth: 120, alignment: .trailing)
                }
            }

            if bet.isParlay, let legs = bet.parlayLegs, !legs.isEmpty {
                ForEach(legs) { leg in
                    HStack {
                        Text(legTitle(leg))
                            .font(.system(size: 13, weight: .semibold))
                            .foregroundStyle(palette.textPrimary)
                            .lineLimit(1)
                        Spacer(minLength: 8)
                        LegStatusDot(status: leg.status)
                    }
                }
            } else {
                Text(bet.displayTitle)
                    .font(.system(size: 13, weight: .semibold))
                    .foregroundStyle(palette.textPrimary)
                    .lineLimit(1)
            }
        }
    }

    private func legTitle(_ leg: ParlayLeg) -> String {
        leg.betType.isEmpty ? leg.team : "\(leg.team) \(leg.betType)"
    }
}

/// Filled circle (or hollow ring when open) marking a parlay leg's result.
struct LegStatusDot: View {
    let status: BetResult
    var size: CGFloat = 14

    @Environment(\.palette) private var palette

    var body: some View {
        Circle()
            .fill(status == .pending ? .clear : palette.color(for: status))
            .frame(width: size, height: size)
            .overlay {
                if status == .pending {
                    Circle().strokeBorder(palette.textMuted, lineWidth: 1.5)
                }
            }
    }
}
