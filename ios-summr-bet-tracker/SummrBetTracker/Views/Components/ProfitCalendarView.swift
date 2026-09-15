//
//  ProfitCalendarView.swift
//  SummrBetTracker
//

import SwiftUI

/// Month grid heat map of daily net profit with prev/next navigation.
struct ProfitCalendarView: View {
    let bets: [Bet]
    let mode: TrackingMode
    let unitSize: Double

    @Environment(\.palette) private var palette
    @Environment(\.isDarkTheme) private var isDark

    @State private var anchor = Date()

    private let calendar = Calendar.current
    private let weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]

    private var dailyProfit: [Date: Double] { Calculations.dailyProfit(bets) }

    private var monthTotal: Double {
        dailyProfit
            .filter { calendar.isDate($0.key, equalTo: anchor, toGranularity: .month) }
            .reduce(0) { $0 + $1.value }
    }

    /// Calendar cells padded with leading/trailing blanks to fill whole weeks.
    private var cells: [Date?] {
        guard
            let monthStart = calendar.date(from: calendar.dateComponents([.year, .month], from: anchor)),
            let range = calendar.range(of: .day, in: .month, for: monthStart)
        else { return [] }

        let leading = calendar.component(.weekday, from: monthStart) - 1
        var result: [Date?] = Array(repeating: nil, count: leading)
        for day in range {
            result.append(calendar.date(byAdding: .day, value: day - 1, to: monthStart))
        }
        let remainder = result.count % 7
        if remainder != 0 {
            result.append(contentsOf: Array(repeating: nil, count: 7 - remainder))
        }
        return result
    }

    var body: some View {
        VStack(spacing: 0) {
            header
            weekdayRow
            grid
        }
        .padding(14)
        .cardChrome(palette, isDark: isDark, cornerRadius: 18, elevated: true)
    }

    private var header: some View {
        HStack {
            navButton(systemImage: "chevron.left", delta: -1)

            VStack(spacing: 2) {
                Text(anchor.formatted(.dateTime.month(.wide).year()))
                    .font(.system(size: 15, weight: .bold))
                    .foregroundStyle(palette.textPrimary)
                Text(Calculations.formatCompact(monthTotal, mode: mode, unitSize: unitSize))
                    .font(.system(size: 13, weight: .semibold))
                    .foregroundStyle(palette.profitColor(monthTotal))
                    .contentTransition(.numericText())
            }
            .frame(maxWidth: .infinity)

            navButton(systemImage: "chevron.right", delta: 1)
        }
        .padding(.bottom, 14)
    }

    private func navButton(systemImage: String, delta: Int) -> some View {
        Button {
            withAnimation(.snappy(duration: 0.25)) {
                anchor = calendar.date(byAdding: .month, value: delta, to: anchor) ?? anchor
            }
        } label: {
            Image(systemName: systemImage)
                .font(.system(size: 15, weight: .semibold))
                .foregroundStyle(palette.textSecondary)
                .frame(width: 32, height: 32)
                .background(palette.cardLight, in: .rect(cornerRadius: 10))
                .contentShape(.rect)
        }
        .buttonStyle(.plain)
    }

    private var weekdayRow: some View {
        HStack(spacing: 2) {
            ForEach(weekdays, id: \.self) { day in
                Text(day)
                    .font(.system(size: 11, weight: .semibold))
                    .foregroundStyle(palette.textMuted)
                    .frame(maxWidth: .infinity)
            }
        }
        .padding(.bottom, 4)
    }

    private var grid: some View {
        VStack(spacing: 3) {
            ForEach(Array(stride(from: 0, to: cells.count, by: 7)), id: \.self) { start in
                HStack(spacing: 2) {
                    ForEach(0..<7, id: \.self) { offset in
                        let index = start + offset
                        if index < cells.count, let date = cells[index] {
                            dayCell(date)
                        } else {
                            Color.clear.frame(maxWidth: .infinity).aspectRatio(1, contentMode: .fit)
                        }
                    }
                }
            }
        }
    }

    private func dayCell(_ date: Date) -> some View {
        let day = calendar.startOfDay(for: date)
        let profit = dailyProfit[day]
        let isToday = calendar.isDateInToday(date)
        let isWin = (profit ?? 0) > 0
        let isLoss = (profit ?? 0) < 0
        let isZero = profit == 0

        let fill: Color = {
            if isToday { return palette.orange.opacity(0.08) }
            if isWin { return palette.winBg }
            if isLoss { return palette.lossBg }
            if isZero { return palette.pendingBg }
            return palette.backgroundLight
        }()

        let numberColor: Color = {
            if isToday { return palette.orange }
            if isWin { return palette.win }
            if isLoss { return palette.loss }
            return palette.textSecondary
        }()

        return ZStack(alignment: .topLeading) {
            fill

            Text("\(calendar.component(.day, from: date))")
                .font(.system(size: 9, weight: .heavy))
                .foregroundStyle(numberColor)
                .padding(3)

            if let profit {
                Text(Calculations.formatCompact(profit, mode: mode, unitSize: unitSize))
                    .font(.system(size: 8, weight: .bold))
                    .foregroundStyle(isZero ? palette.textMuted : (isWin ? palette.win : palette.loss))
                    .lineLimit(1)
                    .minimumScaleFactor(0.6)
                    .padding(.horizontal, 2)
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
            }
        }
        .frame(maxWidth: .infinity)
        .aspectRatio(1, contentMode: .fit)
        .clipShape(.rect(cornerRadius: 8))
        .overlay {
            if isToday {
                RoundedRectangle(cornerRadius: 8)
                    .strokeBorder(palette.orange, lineWidth: 1.5)
            }
        }
    }
}
