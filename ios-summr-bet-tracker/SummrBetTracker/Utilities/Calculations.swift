//
//  Calculations.swift
//  SummrBetTracker
//

import Foundation

/// Pure betting math and display formatting, mirroring the shared app logic.
nonisolated enum Calculations {
    // MARK: - IDs

    static func generateID() -> String {
        let stamp = String(Int(Date().timeIntervalSince1970 * 1000), radix: 36)
        let random = String(Int.random(in: 0..<Int(pow(36.0, 7.0))), radix: 36)
        return stamp + random
    }

    // MARK: - Odds

    /// Payout (not including stake) for American odds at a given stake.
    static func toWin(odds: String, stake: Double) -> Double {
        guard let numeric = Int(odds.replacingOccurrences(of: "+", with: "")) else { return 0 }
        if numeric > 0 {
            return stake * Double(numeric) / 100
        }
        guard numeric != 0 else { return 0 }
        return stake * 100 / Double(abs(numeric))
    }

    /// Derives American odds from a stake and desired payout.
    static func odds(stake: Double, toWin: Double) -> String {
        guard stake > 0, toWin > 0 else { return "" }
        if toWin >= stake {
            return "+\(Int((toWin / stake * 100).rounded()))"
        }
        return "-\(Int((stake / toWin * 100).rounded()))"
    }

    /// Normalises stored odds for display (always signed).
    static func formatOdds(_ odds: String) -> String {
        let trimmed = odds.replacingOccurrences(of: "+", with: "")
        guard let numeric = Int(trimmed) else { return odds }
        return numeric > 0 ? "+\(numeric)" : "\(numeric)"
    }

    // MARK: - Profit

    static func profit(amount: Double, toWin: Double, status: BetResult, isFreeBet: Bool) -> Double {
        switch status {
        case .win: toWin
        case .loss: isFreeBet ? 0 : -amount
        case .push, .pending: 0
        }
    }

    static func totalProfit(_ bets: [Bet]) -> Double {
        bets.reduce(0) { $0 + $1.profit }
    }

    /// Return on investment across settled bets, ignoring free-bet stakes.
    static func roi(_ bets: [Bet]) -> Double {
        let settled = bets.filter { $0.status != .pending }
        let realStake = settled.filter { !$0.isFreeBet }.reduce(0) { $0 + $1.amount }
        guard realStake > 0 else { return 0 }
        return settled.reduce(0) { $0 + $1.profit } / realStake * 100
    }

    static func winRate(_ bets: [Bet]) -> Double {
        let settled = bets.filter { $0.status != .pending }
        guard !settled.isEmpty else { return 0 }
        let wins = settled.filter { $0.status == .win }.count
        return Double(wins) / Double(settled.count) * 100
    }

    static func todayProfit(_ bets: [Bet]) -> Double {
        let calendar = Calendar.current
        return bets
            .filter { $0.status != .pending && calendar.isDateInToday($0.date) }
            .reduce(0) { $0 + $1.profit }
    }

    /// Total at-risk money on unsettled, non-free bets.
    static func openWagers(_ bets: [Bet]) -> Double {
        bets.filter { $0.status == .pending && !$0.isFreeBet }.reduce(0) { $0 + $1.amount }
    }

    static func potentialPayout(_ bets: [Bet]) -> Double {
        bets.filter { $0.status == .pending }.reduce(0) { $0 + $1.toWin }
    }

    // MARK: - Aggregations

    /// Sums settled profit keyed by an arbitrary bet attribute, sorted high to low.
    static func profitGrouped(_ bets: [Bet], by key: (Bet) -> String?) -> [(label: String, value: Double)] {
        var totals: [String: Double] = [:]
        for bet in bets where bet.status != .pending {
            guard let label = key(bet), !label.isEmpty else { continue }
            totals[label, default: 0] += bet.profit
        }
        return totals
            .map { (label: $0.key, value: $0.value) }
            .sorted { $0.value > $1.value }
    }

    /// Counts bets keyed by an attribute, sorted most to least frequent.
    static func countGrouped(_ bets: [Bet], by key: (Bet) -> String?) -> [(label: String, count: Int)] {
        var counts: [String: Int] = [:]
        for bet in bets {
            let label = key(bet).flatMap { $0.isEmpty ? nil : $0 } ?? "Other"
            counts[label, default: 0] += 1
        }
        return counts
            .map { (label: $0.key, count: $0.value) }
            .sorted { $0.count > $1.count }
    }

    /// Cumulative settled profit per calendar day, oldest first.
    static func profitOverTime(_ bets: [Bet]) -> [(date: Date, cumulative: Double)] {
        let settled = bets.filter { $0.status != .pending }.sorted { $0.date < $1.date }
        guard !settled.isEmpty else { return [] }

        let calendar = Calendar.current
        var running: Double = 0
        var byDay: [Date: Double] = [:]
        var order: [Date] = []

        for bet in settled {
            running += bet.profit
            let day = calendar.startOfDay(for: bet.date)
            if byDay[day] == nil { order.append(day) }
            byDay[day] = running
        }

        return order.compactMap { day in
            byDay[day].map { (date: day, cumulative: $0) }
        }
    }

    /// Net settled profit for each day, used by the calendar heat map.
    static func dailyProfit(_ bets: [Bet]) -> [Date: Double] {
        let calendar = Calendar.current
        var map: [Date: Double] = [:]
        for bet in bets where bet.status != .pending {
            let day = calendar.startOfDay(for: bet.date)
            map[day, default: 0] += bet.profit
        }
        return map
    }

    // MARK: - Formatting

    private static func grouped(_ value: Double, minFraction: Int, maxFraction: Int) -> String {
        let formatter = NumberFormatter()
        formatter.numberStyle = .decimal
        formatter.locale = Locale(identifier: "en_US")
        formatter.minimumFractionDigits = minFraction
        formatter.maximumFractionDigits = maxFraction
        return formatter.string(from: NSNumber(value: value)) ?? "0"
    }

    /// Signed currency, e.g. `+$1,250.00` / `-$40.00`.
    static func formatCurrency(_ amount: Double) -> String {
        if amount == 0 { return "$0.00" }
        let sign = amount > 0 ? "+" : "-"
        return sign + "$" + grouped(abs(amount), minFraction: 2, maxFraction: 2)
    }

    /// Unsigned currency that drops cents on whole numbers.
    static func formatCurrencyAbs(_ amount: Double) -> String {
        let value = abs(amount)
        let isWhole = value.truncatingRemainder(dividingBy: 1) == 0
        return "$" + grouped(value, minFraction: isWhole ? 0 : 2, maxFraction: isWhole ? 0 : 2)
    }

    /// Signed unit value, e.g. `+2.40u`.
    static func formatUnits(_ amount: Double, unitSize: Double) -> String {
        guard unitSize > 0 else { return "0u" }
        let units = amount / unitSize
        if units == 0 { return "0.00u" }
        let sign = units > 0 ? "+" : ""
        return sign + String(format: "%.2f", units) + "u"
    }

    static func formatUnitsAbs(_ amount: Double, unitSize: Double) -> String {
        guard unitSize > 0 else { return "0u" }
        return String(format: "%.2f", abs(amount) / unitSize) + "u"
    }

    /// Signed amount in whichever tracking mode is active.
    static func format(_ amount: Double, mode: TrackingMode, unitSize: Double) -> String {
        mode == .units ? formatUnits(amount, unitSize: unitSize) : formatCurrency(amount)
    }

    /// Unsigned amount in whichever tracking mode is active.
    static func formatAbs(_ amount: Double, mode: TrackingMode, unitSize: Double) -> String {
        mode == .units ? formatUnitsAbs(amount, unitSize: unitSize) : formatCurrencyAbs(amount)
    }

    /// Compact form for tight spaces like calendar cells (`+1.2k`).
    static func formatCompact(_ amount: Double, mode: TrackingMode, unitSize: Double) -> String {
        if mode == .units { return formatUnits(amount, unitSize: unitSize) }
        if amount == 0 { return "$0.00" }
        let sign = amount > 0 ? "+" : "-"
        let value = abs(amount)
        if value >= 1000 {
            return sign + String(format: "%.1fk", value / 1000)
        }
        return sign + "$" + String(format: "%.2f", value)
    }

    /// Axis / bar labels that shed precision as magnitude grows.
    static func formatAxis(_ value: Double, mode: TrackingMode, unitSize: Double) -> String {
        if mode == .units {
            guard unitSize > 0 else { return "0u" }
            let units = value / unitSize
            return abs(units) >= 100
                ? String(format: "%.0fu", units)
                : String(format: "%.1fu", units)
        }
        if abs(value) >= 1000 { return String(format: "%.1fk", value / 1000) }
        return String(format: "%.0f", value)
    }

    static func formatBarValue(_ value: Double, mode: TrackingMode, unitSize: Double) -> String {
        if mode == .units {
            guard unitSize > 0 else { return "0u" }
            let units = value / unitSize
            if abs(units) >= 100 { return String(format: "%.0fu", units) }
            if abs(units) >= 10 { return String(format: "%.1fu", units) }
            return String(format: "%.2fu", units)
        }
        if abs(value) >= 1000 { return String(format: "%.1fk", value / 1000) }
        if abs(value) >= 100 { return String(format: "%.0f", value) }
        return String(format: "%.1f", value)
    }

    /// Plain stake / payout numbers on bet cards.
    static func formatPlain(_ value: Double) -> String {
        let isWhole = value.truncatingRemainder(dividingBy: 1) == 0
        return grouped(value, minFraction: isWhole ? 0 : 2, maxFraction: isWhole ? 0 : 2)
    }
}
