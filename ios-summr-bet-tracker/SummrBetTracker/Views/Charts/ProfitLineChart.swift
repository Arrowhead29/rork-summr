//
//  ProfitLineChart.swift
//  SummrBetTracker
//

import SwiftUI

nonisolated struct ProfitPoint: Identifiable, Sendable {
    let id = UUID()
    let date: Date
    let cumulative: Double
}

/// Cumulative profit line with gradient fill, axis labels and a drag tooltip.
struct ProfitLineChart: View {
    let points: [ProfitPoint]
    let height: CGFloat
    let mode: TrackingMode
    let unitSize: Double

    @Environment(\.palette) private var palette
    @State private var selectedIndex: Int?
    @State private var drawProgress: CGFloat = 0

    private let yLabelWidth: CGFloat = 44
    private let xLabelHeight: CGFloat = 20
    private let topInset: CGFloat = 16
    private let rightInset: CGFloat = 12

    var body: some View {
        if points.count < 2 {
            Text("Add more bets to see trends")
                .font(.system(size: 13))
                .foregroundStyle(palette.textMuted)
                .frame(maxWidth: .infinity)
                .frame(height: height)
        } else {
            chart
        }
    }

    private var chart: some View {
        GeometryReader { geo in
            let plotWidth = geo.size.width - yLabelWidth - rightInset
            let plotHeight = height - topInset - xLabelHeight
            let values = points.map(\.cumulative)
            let minValue = min(values.min() ?? 0, 0)
            let maxValue = max(values.max() ?? 0, 0)
            let range = maxValue - minValue == 0 ? 1 : maxValue - minValue

            let resolved: [CGPoint] = points.enumerated().map { index, point in
                CGPoint(
                    x: yLabelWidth + (plotWidth * CGFloat(index) / CGFloat(points.count - 1)),
                    y: topInset + plotHeight - CGFloat((point.cumulative - minValue) / range) * plotHeight
                )
            }

            ZStack(alignment: .topLeading) {
                areaShape(resolved, baseline: topInset + plotHeight)
                    .fill(
                        LinearGradient(
                            colors: [palette.teal.opacity(0.3), palette.teal.opacity(0)],
                            startPoint: .top,
                            endPoint: .bottom
                        )
                    )
                    .opacity(drawProgress)

                lineShape(resolved)
                    .trim(from: 0, to: drawProgress)
                    .stroke(
                        LinearGradient(
                            colors: [palette.teal, palette.teal, palette.orange],
                            startPoint: .leading,
                            endPoint: .trailing
                        ),
                        style: StrokeStyle(lineWidth: 2.5, lineCap: .round, lineJoin: .round)
                    )

                marker(resolved)
                yAxisLabels(minValue: minValue, range: range, plotHeight: plotHeight)
                xAxisLabels(resolved)
                tooltip(resolved, width: geo.size.width)
            }
            .frame(width: geo.size.width, height: height)
            .contentShape(.rect)
            .gesture(dragGesture(resolved))
        }
        .frame(height: height)
        .onAppear {
            withAnimation(.easeOut(duration: 0.7)) { drawProgress = 1 }
        }
        .onChange(of: points.count) { _, _ in
            drawProgress = 0
            selectedIndex = nil
            withAnimation(.easeOut(duration: 0.7)) { drawProgress = 1 }
        }
    }

    private func dragGesture(_ resolved: [CGPoint]) -> some Gesture {
        DragGesture(minimumDistance: 0)
            .onChanged { value in
                guard !resolved.isEmpty else { return }
                let closest = resolved.enumerated().min {
                    abs($0.element.x - value.location.x) < abs($1.element.x - value.location.x)
                }
                selectedIndex = closest?.offset
            }
            .onEnded { _ in
                Task { @MainActor in
                    try? await Task.sleep(for: .seconds(2.5))
                    selectedIndex = nil
                }
            }
    }

    private func lineShape(_ resolved: [CGPoint]) -> Path {
        var path = Path()
        for (index, point) in resolved.enumerated() {
            index == 0 ? path.move(to: point) : path.addLine(to: point)
        }
        return path
    }

    private func areaShape(_ resolved: [CGPoint], baseline: CGFloat) -> Path {
        var path = lineShape(resolved)
        guard let last = resolved.last, let first = resolved.first else { return path }
        path.addLine(to: CGPoint(x: last.x, y: baseline))
        path.addLine(to: CGPoint(x: first.x, y: baseline))
        path.closeSubpath()
        return path
    }

    @ViewBuilder
    private func marker(_ resolved: [CGPoint]) -> some View {
        if let index = selectedIndex, index < resolved.count {
            let point = resolved[index]
            Circle()
                .fill(palette.fuschia.opacity(0.2))
                .frame(width: 20, height: 20)
                .overlay { Circle().fill(palette.fuschia).frame(width: 10, height: 10) }
                .position(point)
        } else if let last = resolved.last {
            let isPositive = (points.last?.cumulative ?? 0) >= 0
            let color = isPositive ? palette.win : palette.loss
            Circle()
                .fill(color.opacity(0.3))
                .frame(width: 14, height: 14)
                .overlay { Circle().fill(color).frame(width: 8, height: 8) }
                .position(last)
                .opacity(drawProgress)
        }
    }

    private func yAxisLabels(minValue: Double, range: Double, plotHeight: CGFloat) -> some View {
        ForEach(0...3, id: \.self) { step in
            let value = minValue + (range / 3) * Double(step)
            let y = topInset + plotHeight - CGFloat((value - minValue) / range) * plotHeight
            Text(Calculations.formatAxis(value, mode: mode, unitSize: unitSize))
                .font(.system(size: 9))
                .foregroundStyle(palette.textMuted)
                .frame(width: yLabelWidth - 6, alignment: .trailing)
                .position(x: (yLabelWidth - 6) / 2, y: y)
        }
    }

    private func xAxisLabels(_ resolved: [CGPoint]) -> some View {
        let count = min(4, points.count)
        let indices = (0..<count).map { step -> Int in
            count == 1 ? 0 : Int((Double(step) / Double(count - 1) * Double(points.count - 1)).rounded())
        }
        return ForEach(Array(indices.enumerated()), id: \.offset) { _, index in
            Text(points[index].date.formatted(.dateTime.month(.defaultDigits).day()))
                .font(.system(size: 9))
                .foregroundStyle(palette.textMuted)
                .frame(width: 40)
                .position(x: resolved[index].x, y: height - xLabelHeight / 2)
        }
    }

    @ViewBuilder
    private func tooltip(_ resolved: [CGPoint], width: CGFloat) -> some View {
        if let index = selectedIndex, index < points.count {
            let point = points[index]
            let isPositive = point.cumulative >= 0
            let tooltipWidth: CGFloat = 112
            let anchorX = min(max(resolved[index].x, tooltipWidth / 2), width - tooltipWidth / 2)

            VStack(spacing: 2) {
                Text(point.date.formatted(.dateTime.month(.defaultDigits).day().year(.twoDigits)))
                    .font(.system(size: 10, weight: .medium))
                    .foregroundStyle(palette.textMuted)
                Text(Calculations.formatAxis(point.cumulative, mode: mode, unitSize: unitSize))
                    .font(.system(size: 14, weight: .bold))
                    .foregroundStyle(isPositive ? palette.win : palette.loss)
            }
            .padding(.horizontal, 10)
            .padding(.vertical, 6)
            .frame(width: tooltipWidth)
            .background(palette.card, in: .rect(cornerRadius: 10))
            .overlay {
                RoundedRectangle(cornerRadius: 10)
                    .strokeBorder((isPositive ? palette.win : palette.loss).opacity(0.25), lineWidth: 1)
            }
            .shadow(color: .black.opacity(0.25), radius: 6, y: 2)
            .position(x: anchorX, y: max(26, resolved[index].y - 34))
            .allowsHitTesting(false)
        }
    }
}
