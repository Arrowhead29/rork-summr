//
//  Bet.swift
//  SummrBetTracker
//

import Foundation

/// Settlement state of a wager or an individual parlay leg.
nonisolated enum BetResult: String, Codable, CaseIterable, Sendable {
    case pending
    case win
    case loss
    case push

    /// Short uppercase label used on cards and pickers.
    var label: String {
        switch self {
        case .pending: "Open"
        case .win: "Won"
        case .loss: "Lost"
        case .push: "Pushed"
        }
    }

    var filterLabel: String {
        switch self {
        case .pending: "Open"
        case .win: "Won"
        case .loss: "Lost"
        case .push: "Pushed"
        }
    }
}

/// One selection inside a parlay.
nonisolated struct ParlayLeg: Codable, Identifiable, Hashable, Sendable {
    var id: String
    var team: String
    var betType: String
    var status: BetResult

    private enum CodingKeys: String, CodingKey {
        case id, team, betType, status
    }

    private static func legacyString(_ c: KeyedDecodingContainer<CodingKeys>, _ name: String) -> String? {
        guard let key = CodingKeys(stringValue: name) else { return nil }
        return (try? c.decodeIfPresent(String.self, forKey: key)) ?? nil
    }

    /// Tolerates loosely spelled leg statuses ("won", "lost", …).
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decodeIfPresent(String.self, forKey: .id) ?? Calculations.generateID()
        team = try c.decodeIfPresent(String.self, forKey: .team) ?? ""
        betType = try c.decodeIfPresent(String.self, forKey: .betType) ?? ""
        let raw = ((try? c.decodeIfPresent(String.self, forKey: .status)) ?? nil)
            ?? Self.legacyString(c, "result")
        switch raw?.lowercased() {
        case "win", "won", "w": status = .win
        case "loss", "lost", "lose", "l": status = .loss
        case "push", "draw", "tie", "p": status = .push
        default: status = .pending
        }
    }

    init(id: String = Calculations.generateID(), team: String, betType: String, status: BetResult = .pending) {
        self.id = id
        self.team = team
        self.betType = betType
        self.status = status
    }
}

/// A tracked wager.
nonisolated struct Bet: Codable, Identifiable, Hashable, Sendable {
    var id: String
    var sport: String
    var league: String?
    var team: String?
    var player: String?
    var betType: String
    var odds: String
    var amount: Double
    var toWin: Double
    var profit: Double
    var status: BetResult
    var sportsbook: String?
    var isParlay: Bool
    var parlayLegs: [ParlayLeg]?
    var note: String?
    var isFreeBet: Bool
    var date: Date
    var createdAt: Date
    var updatedAt: Date

    init(
        id: String = Calculations.generateID(),
        sport: String,
        league: String? = nil,
        team: String? = nil,
        player: String? = nil,
        betType: String,
        odds: String,
        amount: Double,
        toWin: Double,
        status: BetResult = .pending,
        sportsbook: String? = nil,
        isParlay: Bool = false,
        parlayLegs: [ParlayLeg]? = nil,
        note: String? = nil,
        isFreeBet: Bool = false,
        date: Date = Date(),
        createdAt: Date = Date(),
        updatedAt: Date = Date()
    ) {
        self.id = id
        self.sport = sport
        self.league = league
        self.team = team
        self.player = player
        self.betType = betType
        self.odds = odds
        self.amount = amount
        self.toWin = toWin
        self.status = status
        self.sportsbook = sportsbook
        self.isParlay = isParlay
        self.parlayLegs = parlayLegs
        self.note = note
        self.isFreeBet = isFreeBet
        self.date = date
        self.createdAt = createdAt
        self.updatedAt = updatedAt
        self.profit = 0
        self.profit = Calculations.profit(amount: amount, toWin: toWin, status: status, isFreeBet: isFreeBet)
    }

    /// Recomputes `profit` from the current status / stake / payout.
    mutating func recalculateProfit() {
        profit = Calculations.profit(amount: amount, toWin: toWin, status: status, isFreeBet: isFreeBet)
    }

    private enum CodingKeys: String, CodingKey {
        case id, sport, league, team, player, betType, odds, amount, toWin, profit
        case status, sportsbook, isParlay, parlayLegs, note, isFreeBet, date, createdAt, updatedAt
    }

    /// Lookup for legacy keys that must not participate in encoding.
    private static func legacyKey(_ name: String) -> CodingKeys? {
        CodingKeys(stringValue: name)
    }

    private static func legacyString(_ c: KeyedDecodingContainer<CodingKeys>, _ name: String) -> String? {
        guard let key = legacyKey(name) else { return nil }
        return (try? c.decodeIfPresent(String.self, forKey: key)) ?? nil
    }

    private static func legacyDate(_ c: KeyedDecodingContainer<CodingKeys>, _ name: String) -> Date? {
        guard let key = legacyKey(name) else { return nil }
        return (try? c.decodeIfPresent(Date.self, forKey: key)) ?? nil
    }

    /// Mirrors the Expo app's `migrateBet`: tolerates missing fields, string
    /// numbers, legacy `result`/`placedAt`/`stakeAmount` keys and loosely
    /// spelled statuses so an older export always imports.
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decodeIfPresent(String.self, forKey: .id) ?? Calculations.generateID()
        sport = try c.decodeIfPresent(String.self, forKey: .sport) ?? ""
        league = Self.optionalString(c, .league)
        team = Self.optionalString(c, .team)
        player = Self.optionalString(c, .player)
        betType = try c.decodeIfPresent(String.self, forKey: .betType).flatMap { $0.isEmpty ? nil : $0 } ?? "Other"
        if let string = (try? c.decodeIfPresent(String.self, forKey: .odds)) ?? nil {
            odds = string
        } else if let number = (try? c.decodeIfPresent(Double.self, forKey: .odds)) ?? nil {
            odds = number == number.rounded() ? String(Int(number)) : String(number)
        } else {
            odds = ""
        }
        amount = Self.flexibleDouble(c, .amount) ?? Self.flexibleDouble(c, Self.legacyKey("stakeAmount")) ?? 0
        toWin = Self.flexibleDouble(c, .toWin) ?? 0
        status = Self.parseStatus(
            ((try? c.decodeIfPresent(String.self, forKey: .status)) ?? nil)
                ?? Self.legacyString(c, "result")
        )
        sportsbook = Self.optionalString(c, .sportsbook)
        isParlay = try c.decodeIfPresent(Bool.self, forKey: .isParlay) ?? false
        parlayLegs = try c.decodeIfPresent([ParlayLeg].self, forKey: .parlayLegs)
        note = Self.optionalString(c, .note)
        isFreeBet = try c.decodeIfPresent(Bool.self, forKey: .isFreeBet) ?? false
        date = (try c.decodeIfPresent(Date.self, forKey: .date))
            ?? Self.legacyDate(c, "placedAt")
            ?? Date()
        createdAt = try c.decodeIfPresent(Date.self, forKey: .createdAt) ?? Date()
        updatedAt = try c.decodeIfPresent(Date.self, forKey: .updatedAt) ?? Date()
        self.profit = 0
        self.profit = Calculations.profit(amount: amount, toWin: toWin, status: status, isFreeBet: isFreeBet)
    }

    private static func optionalString(_ c: KeyedDecodingContainer<CodingKeys>, _ key: CodingKeys) -> String? {
        let value = (try? c.decodeIfPresent(String.self, forKey: key)) ?? nil
        return (value?.isEmpty == false) ? value : nil
    }

    /// Accepts numbers or numeric strings (e.g. `"110"`).
    private static func flexibleDouble(_ c: KeyedDecodingContainer<CodingKeys>, _ key: CodingKeys?) -> Double? {
        guard let key else { return nil }
        let number = try? c.decodeIfPresent(Double.self, forKey: key)
        if let value = number { return value }
        let string = try? c.decodeIfPresent(String.self, forKey: key)
        if let value = string { return Double(value) }
        return nil
    }

    private static func parseStatus(_ raw: String?) -> BetResult {
        switch raw?.lowercased() {
        case "win", "won", "w": .win
        case "loss", "lost", "lose", "l": .loss
        case "push", "draw", "tie", "p": .push
        default: .pending
        }
    }

    /// Primary display line — team plus bet type, falling back to the sport.
    var displayTitle: String {
        let base = (team?.isEmpty == false ? team : nil) ?? sport
        return betType.isEmpty ? base : "\(base) \(betType)"
    }
}

/// A sportsbook promo or profit boost the user wants to remember.
nonisolated struct Promo: Codable, Identifiable, Hashable, Sendable {
    var id: String
    var sportsbook: String
    var leagues: [String]
    var percentage: Double
    var maxBet: Double
    var details: String
    var createdAt: Date
    var updatedAt: Date

    init(
        id: String = Calculations.generateID(),
        sportsbook: String,
        leagues: [String] = [],
        percentage: Double = 0,
        maxBet: Double = 0,
        details: String = "",
        createdAt: Date = Date(),
        updatedAt: Date = Date()
    ) {
        self.id = id
        self.sportsbook = sportsbook
        self.leagues = leagues
        self.percentage = percentage
        self.maxBet = maxBet
        self.details = details
        self.createdAt = createdAt
        self.updatedAt = updatedAt
    }
}
