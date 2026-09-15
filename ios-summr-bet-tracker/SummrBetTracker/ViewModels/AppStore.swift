//
//  AppStore.swift
//  SummrBetTracker
//

import Foundation
import Observation
import SwiftUI

/// Single source of truth for bets, promos and settings.
@Observable
final class AppStore {
    private(set) var bets: [Bet] = []
    private(set) var promos: [Promo] = []
    var settings: AppSettings = .default {
        didSet { persistence.save(settings, to: Keys.settings) }
    }

    /// Most recently added bet — drives the highlighted entrance animation.
    private(set) var newBetID: String?
    private(set) var newPromoID: String?

    static let freeBetLimit = 50

    private let persistence = PersistenceService()

    private enum Keys {
        static let bets = "bets"
        static let promos = "promos"
        static let settings = "settings"
    }

    init() {
        settings = persistence.load(AppSettings.self, from: Keys.settings) ?? .default
        bets = persistence.load([Bet].self, from: Keys.bets) ?? []
        promos = persistence.load([Promo].self, from: Keys.promos) ?? []
    }

    // MARK: - Entitlements

    var isPro: Bool { settings.hasLifetimeUnlock || settings.subscriptionActive }
    var canAddBet: Bool { isPro || bets.count < Self.freeBetLimit }

    var trackingMode: TrackingMode { settings.trackingMode }
    var unitSize: Double { settings.unitSize }

    // MARK: - Bets

    func addBet(_ bet: Bet) {
        var stored = bet
        stored.recalculateProfit()
        bets.insert(stored, at: 0)
        persistBets()
        flagNewBet(stored.id)
    }

    func updateBet(id: String, _ mutate: (inout Bet) -> Void) {
        guard let index = bets.firstIndex(where: { $0.id == id }) else { return }
        var bet = bets[index]
        mutate(&bet)
        bet.updatedAt = Date()
        bet.recalculateProfit()
        bets[index] = bet
        persistBets()
    }

    func deleteBet(id: String) {
        bets.removeAll { $0.id == id }
        persistBets()
    }

    func deleteAllBets() {
        bets.removeAll()
        persistBets()
    }

    /// Applies a reordered slice back onto the master list, preserving the
    /// original absolute positions occupied by that group.
    func reorderGroup(_ reordered: [Bet]) {
        let ids = Set(reordered.map(\.id))
        let positions = bets.indices.filter { ids.contains(bets[$0].id) }
        guard positions.count == reordered.count else { return }
        var updated = bets
        for (offset, position) in positions.enumerated() {
            updated[position] = reordered[offset]
        }
        bets = updated
        persistBets()
    }

    func bet(id: String) -> Bet? {
        bets.first { $0.id == id }
    }

    private func persistBets() {
        persistence.save(bets, to: Keys.bets)
    }

    private func flagNewBet(_ id: String) {
        newBetID = id
        Task { @MainActor [weak self] in
            try? await Task.sleep(for: .seconds(2))
            if self?.newBetID == id { self?.newBetID = nil }
        }
    }

    // MARK: - Promos

    func addPromo(_ promo: Promo) {
        promos.insert(promo, at: 0)
        persistPromos()
        newPromoID = promo.id
        let id = promo.id
        Task { @MainActor [weak self] in
            try? await Task.sleep(for: .seconds(2))
            if self?.newPromoID == id { self?.newPromoID = nil }
        }
    }

    func updatePromo(id: String, _ mutate: (inout Promo) -> Void) {
        guard let index = promos.firstIndex(where: { $0.id == id }) else { return }
        var promo = promos[index]
        mutate(&promo)
        promo.updatedAt = Date()
        promos[index] = promo
        persistPromos()
    }

    func deletePromo(id: String) {
        promos.removeAll { $0.id == id }
        persistPromos()
    }

    private func persistPromos() {
        persistence.save(promos, to: Keys.promos)
    }

    // MARK: - Import / Export

    /// Pretty-printed JSON payload of every bet plus current settings.
    func exportPayload() -> String {
        let payload = ExportPayload(bets: bets, settings: settings, exportedAt: Date())
        return PersistenceService.exportJSON(payload) ?? "[]"
    }

    /// Imports bets from a JSON string, accepting either a bare array or an
    /// object with a `bets` key. Returns the count added.
    func importJSON(_ text: String) -> ImportResult {
        if let payload = PersistenceService.decodeJSON(ExportPayload.self, from: text) {
            return merge(payload.bets)
        }
        if let list = PersistenceService.decodeJSON([Bet].self, from: text) {
            return merge(list)
        }
        return importRowByRow(text)
    }

    /// Fallback for payloads that fail a whole-file decode: parses with
    /// JSONSerialization and decodes each bet individually, mirroring the Expo
    /// app so one malformed row can never reject the entire file.
    private func importRowByRow(_ text: String) -> ImportResult {
        guard let any = try? JSONSerialization.jsonObject(with: Data(text.utf8)) else {
            return ImportResult(imported: 0, errors: ["That file isn't valid JSON."])
        }
        let rows: [[String: Any]]
        if let dict = any as? [String: Any] {
            rows = (dict["bets"] as? [Any] ?? []).compactMap { $0 as? [String: Any] }
        } else if let array = any as? [Any] {
            rows = array.compactMap { $0 as? [String: Any] }
        } else {
            rows = []
        }
        guard !rows.isEmpty else {
            return ImportResult(imported: 0, errors: ["No bets were found in that file."])
        }
        var parsed: [Bet] = []
        var unparsable = 0
        for row in rows {
            guard let data = try? JSONSerialization.data(withJSONObject: row),
                  let json = String(data: data, encoding: .utf8),
                  let bet = PersistenceService.decodeJSON(Bet.self, from: json) else {
                unparsable += 1
                continue
            }
            parsed.append(bet)
        }
        guard !parsed.isEmpty else {
            return ImportResult(imported: 0, errors: ["Found \(rows.count) row(s) but none could be parsed as bets."])
        }
        let result = merge(parsed)
        var errors = result.errors
        if unparsable > 0 {
            errors.append("\(unparsable) row(s) skipped — could not be parsed.")
        }
        return ImportResult(imported: result.imported, errors: errors)
    }

    private func merge(_ incoming: [Bet]) -> ImportResult {
        let valid = incoming.filter { $0.amount > 0 && !$0.odds.isEmpty }
        guard !valid.isEmpty else {
            return ImportResult(imported: 0, errors: ["No valid bets found in that file."])
        }
        let existing = Set(bets.map(\.id))
        var prepared: [Bet] = []
        for bet in valid {
            var copy = bet
            if existing.contains(copy.id) { copy.id = Calculations.generateID() }
            copy.recalculateProfit()
            prepared.append(copy)
        }
        bets.insert(contentsOf: prepared, at: 0)
        persistBets()
        let skipped = incoming.count - valid.count
        return ImportResult(
            imported: prepared.count,
            errors: skipped > 0 ? ["\(skipped) row(s) skipped — missing stake or odds."] : []
        )
    }
}

nonisolated struct ExportPayload: Codable, Sendable {
    var bets: [Bet]
    var settings: AppSettings
    var exportedAt: Date

    private enum CodingKeys: String, CodingKey {
        case bets, settings, exportedAt
    }

    /// Tolerates payloads that are missing settings or the export timestamp.
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        bets = try c.decodeIfPresent([Bet].self, forKey: .bets) ?? []
        settings = try c.decodeIfPresent(AppSettings.self, forKey: .settings) ?? .default
        exportedAt = try c.decodeIfPresent(Date.self, forKey: .exportedAt) ?? Date()
    }

    init(bets: [Bet], settings: AppSettings, exportedAt: Date) {
        self.bets = bets
        self.settings = settings
        self.exportedAt = exportedAt
    }
}

nonisolated struct ImportResult: Sendable {
    let imported: Int
    let errors: [String]
}
