//
//  SportsData.swift
//  SummrBetTracker
//

import Foundation

/// Static reference lists for sports, leagues and sportsbooks.
nonisolated enum SportsData {
    static let sports = [
        "Football", "Basketball", "Baseball", "Hockey", "Soccer", "Tennis",
        "Golf", "MMA", "Boxing", "Softball", "Cricket", "Rugby", "Other",
    ]

    static let betTypes = [
        "Moneyline", "Spread", "Over/Under", "Prop", "Futures",
        "Parlay", "Teaser", "Live Bet", "Other",
    ]

    static let leagues = [
        "NFL", "NBA", "MLB", "NHL", "NCAAF", "NCAAM", "NCAAW", "NCAAB", "NCAAH",
        "MLS", "Premier League", "La Liga", "Serie A", "Bundesliga", "Ligue 1",
        "Champions League", "World Cup", "UFC", "PGA Tour", "LIV", "TGL",
        "ATP", "WTA", "WNBA", "CFL", "UFL", "WBC", "NCAA Softball",
        "Olympic Basketball", "Olympic Hockey", "Other",
    ]

    static let leagueToSport: [String: String] = [
        "NFL": "Football", "NCAAF": "Football", "CFL": "Football", "UFL": "Football",
        "NBA": "Basketball", "NCAAM": "Basketball", "NCAAW": "Basketball",
        "WNBA": "Basketball", "Olympic Basketball": "Basketball",
        "MLB": "Baseball", "NCAAB": "Baseball", "WBC": "Baseball",
        "NHL": "Hockey", "NCAAH": "Hockey", "Olympic Hockey": "Hockey",
        "MLS": "Soccer", "Premier League": "Soccer", "La Liga": "Soccer",
        "Serie A": "Soccer", "Bundesliga": "Soccer", "Ligue 1": "Soccer",
        "Champions League": "Soccer", "World Cup": "Soccer",
        "UFC": "MMA",
        "PGA Tour": "Golf", "LIV": "Golf", "TGL": "Golf",
        "ATP": "Tennis", "WTA": "Tennis",
        "NCAA Softball": "Softball",
        "Other": "Other",
    ]

    static let sportsbooks = [
        "Bally Bet", "Betr", "bet365", "BetMGM", "BetOnline", "BetRivers",
        "Boom Fantasy", "Bovada", "Caesars", "Circa", "DraftKings",
        "DraftKings P6", "FanDuel", "Fanatics", "Fliff", "Hard Rock Bet",
        "PrizePicks", "Sleeper", "theScore Bet", "Underdog", "WynnBet", "Other",
    ]

    /// Display order for grouping leagues by their parent sport.
    static let sportOrder = [
        "Football", "Basketball", "Baseball", "Hockey",
        "Soccer", "Tennis", "Golf", "MMA",
    ]

    /// Leagues grouped under each sport, skipping the catch-all "Other".
    static let leaguesBySport: [(sport: String, leagues: [String])] = sportOrder.compactMap { sport in
        let matches = leagues.filter { $0 != "Other" && leagueToSport[$0] == sport }
        return matches.isEmpty ? nil : (sport, matches)
    }
}
