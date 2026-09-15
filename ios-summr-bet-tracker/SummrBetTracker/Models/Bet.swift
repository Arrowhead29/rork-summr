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
