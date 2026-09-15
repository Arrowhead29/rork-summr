//
//  PersistenceService.swift
//  SummrBetTracker
//

import Foundation

/// JSON file storage for bets, promos and settings inside Application Support.
nonisolated struct PersistenceService: Sendable {
    private let directory: URL

    private static let encoder: JSONEncoder = {
        let encoder = JSONEncoder()
        encoder.dateEncodingStrategy = .iso8601
        encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
        return encoder
    }()

    private static let decoder: JSONDecoder = {
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .iso8601
        return decoder
    }()

    init() {
        let base = FileManager.default
            .urls(for: .applicationSupportDirectory, in: .userDomainMask)
            .first ?? FileManager.default.temporaryDirectory
        directory = base.appendingPathComponent("Summr", isDirectory: true)
        try? FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
    }

    private func url(_ name: String) -> URL {
        directory.appendingPathComponent("\(name).json")
    }

    func load<T: Decodable>(_ type: T.Type, from name: String) -> T? {
        let fileURL = url(name)
        guard FileManager.default.fileExists(atPath: fileURL.path) else { return nil }
        do {
            let data = try Data(contentsOf: fileURL)
            return try Self.decoder.decode(type, from: data)
        } catch {
            print("[Persistence] Failed to load \(name): \(error.localizedDescription)")
            return nil
        }
    }

    func save<T: Encodable>(_ value: T, to name: String) {
        do {
            let data = try Self.encoder.encode(value)
            try data.write(to: url(name), options: .atomic)
        } catch {
            print("[Persistence] Failed to save \(name): \(error.localizedDescription)")
        }
    }

    /// Encodes a value as a pretty-printed JSON string for export/sharing.
    static func exportJSON<T: Encodable>(_ value: T) -> String? {
        guard let data = try? encoder.encode(value) else { return nil }
        return String(data: data, encoding: .utf8)
    }

    static func decodeJSON<T: Decodable>(_ type: T.Type, from string: String) -> T? {
        guard let data = string.data(using: .utf8) else { return nil }
        return try? decoder.decode(type, from: data)
    }
}
