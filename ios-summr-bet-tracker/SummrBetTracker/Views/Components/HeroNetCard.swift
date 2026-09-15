//
//  HeroNetCard.swift
//  SummrBetTracker
//

import SwiftUI

/// One of the three small metrics below the hero number.
nonisolated struct HeroMetric: Identifiable {
    let id = UUID()
    let label: String
    let value: String
    var color: Color?

    init(label: String, value: String, color: Color? = nil) {
        self.label = label
        self.value = value
        self.color = color
    }
}

/// The "All-Time Net" summary card shared by the Dashboard and Bets screens.
struct HeroNetCard: View {
    let title: String
    let amount: String
    let amountColor: Color
    let metrics: [HeroMetric]

    /// When non-nil a privacy eye is drawn in the corner.
    var privacyMode: Bool?
    var onTogglePrivacy: (() -> Void)?

    @Environment(\.palette) private var palette
    @Environment(\.isDarkTheme) private var isDark

    private var isHidden: Bool { privacyMode == true }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            if isHidden {
                Text("Privacy Mode")
                    .font(.system(size: 14, weight: .semibold))
                    .kerning(1.5)
                    .foregroundStyle(palette.textMuted)
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 8)
                    .padding(.top, 4)
            } else {
                Text(title.uppercased())
                    .font(.system(size: 12, weight: .medium))
                    .kerning(0.8)
                    .foregroundStyle(palette.textMuted)
                    .padding(.bottom, 6)

                Text(amount)
                    .font(.system(size: 38, weight: .heavy))
                    .kerning(-1)
                    .foregroundStyle(amountColor)
                    .contentTransition(.numericText())
                    .lineLimit(1)
                    .minimumScaleFactor(0.6)
                    .padding(.bottom, 4)

                Rectangle()
                    .fill(palette.border)
                    .frame(height: 1)
                    .padding(.vertical, 14)

                HStack(spacing: 0) {
                    ForEach(Array(metrics.enumerated()), id: \.element.id) { index, metric in
                        if index > 0 {
                            Rectangle()
                                .fill(palette.border)
                                .frame(width: 1, height: 32)
                        }
                        VStack(spacing: 4) {
                            Text(metric.label.uppercased())
                                .font(.system(size: 10, weight: .medium))
                                .kerning(0.5)
                                .foregroundStyle(palette.textMuted)
                                .lineLimit(1)
                                .minimumScaleFactor(0.8)
                            Text(metric.value)
                                .font(.system(size: 15, weight: .bold))
                                .foregroundStyle(metric.color ?? palette.textPrimary)
                                .contentTransition(.numericText())
                                .lineLimit(1)
                                .minimumScaleFactor(0.7)
                        }
                        .frame(maxWidth: .infinity)
                    }
                }
            }
        }
        .padding(20)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(palette.cardGradient, in: .rect(cornerRadius: 20))
        .overlay {
            RoundedRectangle(cornerRadius: 20)
                .strokeBorder(isDark ? Color.white.opacity(0.08) : palette.border, lineWidth: 0.5)
        }
        .overlay(alignment: .topTrailing) {
            if privacyMode != nil, let onTogglePrivacy {
                Button {
                    onTogglePrivacy()
                } label: {
                    Image(systemName: isHidden ? "eye.slash" : "eye")
                        .font(.system(size: 17))
                        .foregroundStyle(palette.textMuted)
                        .frame(width: 44, height: 44)
                        .contentShape(.rect)
                }
                .buttonStyle(.plain)
                .padding(.top, 2)
                .padding(.trailing, 4)
            }
        }
        .shadow(color: .black.opacity(isDark ? 0.55 : 0.10), radius: 18, y: 12)
    }
}
