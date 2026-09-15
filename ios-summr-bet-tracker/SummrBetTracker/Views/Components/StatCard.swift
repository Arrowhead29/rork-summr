//
//  StatCard.swift
//  SummrBetTracker
//

import SwiftUI

/// Compact metric tile used in the dashboard stats row.
struct StatCard: View {
    let label: String
    let value: String
    var color: Color?
    var delay: Double = 0

    @Environment(\.palette) private var palette
    @Environment(\.isDarkTheme) private var isDark

    var body: some View {
        VStack(spacing: 4) {
            Text(value)
                .font(.system(size: 18, weight: .bold))
                .foregroundStyle(color ?? palette.textPrimary)
                .lineLimit(1)
                .minimumScaleFactor(0.7)
            Text(label.uppercased())
                .font(.system(size: 11))
                .kerning(0.5)
                .foregroundStyle(palette.textMuted)
                .lineLimit(1)
        }
        .frame(maxWidth: .infinity)
        .padding(14)
        .cardChrome(palette, isDark: isDark, cornerRadius: 14)
        .entrance(delay: delay, offset: 14, scale: 0.94)
    }
}
