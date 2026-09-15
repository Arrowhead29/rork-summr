//
//  ExpoImportTests.swift
//  SummrBetTrackerTests
//

import Testing
import Foundation
@testable import SummrBetTracker

/// Regression tests for importing exports produced by the Expo app, which
/// writes ISO-8601 dates with fractional seconds and tolerates legacy keys.
struct ExpoImportTests {

    /// Mirrors `JSON.stringify({ bets, settings, exportedAt }, null, 2)` from
    /// the Expo app, including millisecond-precision timestamps.
    static let expoPayload = """
    {
      "bets": [
        {
          "id": "bet-1",
          "sport": "Football",
          "league": "NFL",
          "team": "Chiefs -1.5",
          "player": null,
          "betType": "Spread",
          "odds": "-110",
          "amount": 50,
          "toWin": 45.45,
          "profit": 45.45,
          "status": "win",
          "sportsbook": "DraftKings",
          "isParlay": false,
          "parlayLegs": null,
          "note": null,
          "isFreeBet": false,
          "date": "2026-01-03T21:04:05.904Z",
          "createdAt": "2026-01-03T21:04:05.904Z",
          "updatedAt": "2026-01-03T21:04:05.904Z"
        },
        {
          "id": "bet-2",
          "sport": "Basketball",
          "betType": "Moneyline",
          "odds": 150,
          "stakeAmount": "25.5",
          "result": "won",
          "isParlay": true,
          "parlayLegs": [
            { "id": "leg-1", "team": "Lakers", "betType": "ML", "status": "won" }
          ],
          "date": "2026-01-04T02:11:09.001Z"
        }
      ],
      "settings": {
        "trackingMode": "units",
        "unitSize": 25,
        "themePreference": "system",
        "hasLifetimeUnlock": false,
        "subscriptionActive": false,
        "onboardingComplete": true,
        "enabledLeagues": ["NFL"],
        "enabledSportsbooks": ["DraftKings"],
        "defaultTab": "bets"
      },
      "exportedAt": "2026-03-07T17:45:58.976Z"
    }
    """

    @Test func decodesExpoExportWithFractionalSeconds() throws {
        let payload = try #require(PersistenceService.decodeJSON(ExportPayload.self, from: Self.expoPayload))
        #expect(payload.bets.count == 2)
        #expect(payload.bets[0].status == .win)
        #expect(payload.bets[0].amount == 50)
        #expect(payload.exportedAt.year >= 2026)
    }

    @Test func decodesLegacyKeysAndStringNumbers() throws {
        let payload = try #require(PersistenceService.decodeJSON(ExportPayload.self, from: Self.expoPayload))
        let legacy = try #require(payload.bets.last)
        #expect(legacy.status == .win)
        #expect(legacy.amount == 25.5)
        #expect(legacy.odds == "150")
        #expect(legacy.isParlay)
        #expect(legacy.parlayLegs?.first?.status == .win)
        #expect(legacy.profit > 0)
    }

    @Test func decodesBareExpoBetArray() throws {
        let bets = try #require(PersistenceService.decodeJSON([Bet].self, from: "[{ \"id\": \"x\", \"sport\": \"Football\", \"betType\": \"Spread\", \"odds\": \"-110\", \"amount\": 10, \"date\": \"2026-02-01T10:00:00.000Z\" }]"))
        #expect(bets.count == 1)
        #expect(bets[0].id == "x")
        #expect(bets[0].betType == "Spread")
    }
}

private extension Date {
    var year: Int {
        Calendar.current.component(.year, from: self)
    }
}
