//
//  ProfitBarChart.swift
//  SummrBetTracker
//

import SwiftUI

nonisolated struct BarDatum: Identifiable, Sendable {
    let id = UUID()
    let label: String
    let value: Double
}

/// Vertical bars with animated growth and value captions above each column.
struct ProfitBarChart: View {
    let data: [BarDatum]
    let height: CGFloat
    let mode: TrackingMode
    let unitSize: Double

    @Environment(\.palette) private var palette
    @State private var progress: CGFloat = 0

    private let valueLabelHeight: CGFloat = 18
    private let xLabelHeight: CGFloat = 20

    var body: some View {
        if data.isEmpty {
            Text("No data yet")
                .font(.system(size: 13))
                .foregroundStyle(palette.textMuted)
                .frame(maxWidth: .infinity)
                .frame(height: height)
        } else {
            chart
        }
    }

    private var chart: some View {
        let visible = Array(data.prefix(10))
        let maxValue = max(visible.map { abs($0.value) }.max() ?? 1, 1)
        let barArea = height - xLabelHeight - valueLabelHeight

        return HStack(alignment: .bottom, spacing: 4) {
            ForEach(visible) { item in
                let barHeight = max(4, CGFloat(abs(item.value) / maxValue) * barArea)
                let isPositive = item.value >= 0
                let color = isPositive ? palette.win : palette.loss

                VStack(spacing: 4) {
                    VStack(spacing: 2) {
                        Text(Calculations.formatBarValue(item.value, mode: mode, unitSize: unitSize))
                            .font(.system(size: 8, weight: .semibold))
                            .foregroundStyle(color)
                            .lineLimit(1)
                            .minimumScaleFactor(0.7)
                            .frame(height: valueLabelHeight)
                            .opacity(progress)

                        Spacer(minLength: 0)

                        UnevenRoundedRectangle(
                            topLeadingRadius: 6,
                            bottomLeadingRadius: 0,
                            bottomTrailingRadius: 0,
                            topTrailingRadius: 6
                        )
                        .fill(color)
                        .frame(height: barHeight * progress)
                    }
                    .frame(height: barArea + valueLabelHeight)

                    Text(item.label.count > 4 ? String(item.label.prefix(4)) : item.label)
                        .font(.system(size: 9))
                        .foregroundStyle(palette.textMuted)
                        .lineLimit(1)
                        .frame(height: xLabelHeight - 4)
                }
                .frame(maxWidth: 40)
            }
        }
        .frame(maxWidth: .infinity)
        .frame(height: height)
        .onAppear {
            withAnimation(.easeOut(duration: 0.55)) { progress = 1 }
        }
        .onChange(of: data.count) { _, _ in
            progress = 0
            withAnimation(.easeOut(duration: 0.55)) { progress = 1 }
        }
    }
}
