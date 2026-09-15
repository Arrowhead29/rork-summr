//
//  DistributionDonutChart.swift
//  SummrBetTracker
//

import SwiftUI

nonisolated struct DonutDatum: Identifiable, Sendable {
    let id = UUID()
    let label: String
    let count: Int
}

/// Ring chart with a total in the middle and a wrapping legend underneath.
struct DistributionDonutChart: View {
    let data: [DonutDatum]
    let size: CGFloat

    @Environment(\.palette) private var palette
    @State private var progress: CGFloat = 0

    private static let colors: [Color] = [
        Color(hex: 0x00B2A9), Color(hex: 0xEF426F), Color(hex: 0xFF8200),
        Color(hex: 0x3FE997), Color(hex: 0x818CF8), Color(hex: 0x38BDF8),
        Color(hex: 0xFB923C), Color(hex: 0xA78BFA),
    ]

    private var total: Int { data.reduce(0) { $0 + $1.count } }

    var body: some View {
        if data.isEmpty {
            Text("No data yet")
                .font(.system(size: 13))
                .foregroundStyle(palette.textMuted)
                .frame(width: size, height: size)
        } else {
            VStack(spacing: 12) {
                ring
                legend
            }
            .frame(maxWidth: .infinity)
            .onAppear {
                withAnimation(.easeOut(duration: 0.6)) { progress = 1 }
            }
            .onChange(of: data.count) { _, _ in
                progress = 0
                withAnimation(.easeOut(duration: 0.6)) { progress = 1 }
            }
        }
    }

    private var ring: some View {
        let strokeWidth: CGFloat = 16
        let diameter = size - 20

        return ZStack {
            Circle()
                .strokeBorder(palette.border, lineWidth: strokeWidth)
                .frame(width: diameter, height: diameter)

            ForEach(Array(segments.enumerated()), id: \.element.id) { index, segment in
                Circle()
                    .trim(from: segment.start, to: segment.start + (segment.end - segment.start) * progress)
                    .stroke(
                        Self.colors[index % Self.colors.count],
                        style: StrokeStyle(lineWidth: strokeWidth, lineCap: .round)
                    )
                    .frame(width: diameter, height: diameter)
                    .rotationEffect(.degrees(-90))
            }

            VStack(spacing: 0) {
                Text(total.formatted())
                    .font(.system(size: 22, weight: .bold))
                    .foregroundStyle(palette.textPrimary)
                Text("bets")
                    .font(.system(size: 11))
                    .foregroundStyle(palette.textMuted)
            }
        }
        .frame(width: size, height: size)
    }

    private struct Segment: Identifiable {
        let id: UUID
        let start: CGFloat
        let end: CGFloat
    }

    private var segments: [Segment] {
        guard total > 0 else { return [] }
        var cursor: CGFloat = 0
        return data.map { datum in
            let fraction = CGFloat(datum.count) / CGFloat(total)
            let segment = Segment(id: datum.id, start: cursor, end: cursor + fraction)
            cursor += fraction
            return segment
        }
    }

    private var legend: some View {
        FlowLayout(spacing: 8) {
            ForEach(Array(data.prefix(8).enumerated()), id: \.element.id) { index, item in
                HStack(spacing: 4) {
                    Circle()
                        .fill(Self.colors[index % Self.colors.count])
                        .frame(width: 8, height: 8)
                    Text(item.label)
                        .font(.system(size: 11))
                        .foregroundStyle(palette.textSecondary)
                        .lineLimit(1)
                        .frame(maxWidth: 70)
                    Text(item.count.formatted())
                        .font(.system(size: 11))
                        .foregroundStyle(palette.textMuted)
                }
                .padding(.horizontal, 8)
                .padding(.vertical, 4)
                .background(palette.card, in: .rect(cornerRadius: 8))
            }
        }
    }
}

/// Wraps subviews onto as many rows as needed — used for legends and chip grids.
nonisolated struct FlowLayout: Layout {
    var spacing: CGFloat = 8
    var alignment: HorizontalAlignment = .center

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let maxWidth = proposal.width ?? .infinity
        let rows = computeRows(maxWidth: maxWidth, subviews: subviews)
        let height = rows.reduce(0) { $0 + $1.height } + spacing * CGFloat(max(0, rows.count - 1))
        let width = rows.map(\.width).max() ?? 0
        return CGSize(width: min(width, maxWidth), height: height)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        let rows = computeRows(maxWidth: bounds.width, subviews: subviews)
        var y = bounds.minY

        for row in rows {
            var x: CGFloat = switch alignment {
            case .leading: bounds.minX
            case .trailing: bounds.maxX - row.width
            default: bounds.minX + (bounds.width - row.width) / 2
            }

            for index in row.indices {
                let size = subviews[index].sizeThatFits(.unspecified)
                subviews[index].place(
                    at: CGPoint(x: x, y: y + (row.height - size.height) / 2),
                    proposal: ProposedViewSize(size)
                )
                x += size.width + spacing
            }
            y += row.height + spacing
        }
    }

    private struct Row {
        var indices: [Int] = []
        var width: CGFloat = 0
        var height: CGFloat = 0
    }

    private func computeRows(maxWidth: CGFloat, subviews: Subviews) -> [Row] {
        var rows: [Row] = []
        var current = Row()

        for index in subviews.indices {
            let size = subviews[index].sizeThatFits(.unspecified)
            let projected = current.indices.isEmpty ? size.width : current.width + spacing + size.width

            if projected > maxWidth, !current.indices.isEmpty {
                rows.append(current)
                current = Row(indices: [index], width: size.width, height: size.height)
            } else {
                current.indices.append(index)
                current.width = projected
                current.height = max(current.height, size.height)
            }
        }

        if !current.indices.isEmpty { rows.append(current) }
        return rows
    }
}
