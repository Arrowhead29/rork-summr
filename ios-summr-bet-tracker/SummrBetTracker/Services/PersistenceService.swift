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

    private static let decoder: JSONDecoder = makeDecoder()

    /// Tolerant date decoding: accepts ISO-8601 with or without fractional
    /// seconds, a handful of common formats, and epoch seconds/millis.
    /// Expo exports use `new Date().toISOString()` which includes milliseconds.
    private static func makeDecoder() -> JSONDecoder {
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .custom { decoder in
            let container = try decoder.singleValueContainer()
            if let seconds = try? container.decode(Double.self) {
                return seconds > 100_000_000_000
                    ? Date(timeIntervalSince1970: seconds / 1000)
                    : Date(timeIntervalSince1970: seconds)
            }
            let string = try container.decode(String.self).trimmingCharacters(in: .whitespaces)
            if let date = Self.parseDate(string) {
                return date
            }
            return Date()
        }
        return decoder
    }

    private static let isoFractional: ISO8601DateFormatter = {
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return formatter
    }()

    private static let isoPlain = ISO8601DateFormatter()

    private static let fallbackDateFormatters: [DateFormatter] = {
        let styles = [
            "yyyy-MM-dd'T'HH:mm:ss.SSSZ",
            "yyyy-MM-dd'T'HH:mm:ssZ",
            "yyyy-MM-dd'T'HH:mm:ss.SSSZZZZZ",
            "yyyy-MM-dd'T'HH:mm:ssZZZZZ",
            "yyyy-MM-dd",
            "MM/dd/yyyy",
        ]
        return styles.map { style in
            let formatter = DateFormatter()
            formatter.dateFormat = style
            formatter.locale = Locale(identifier: "en_US_POSIX")
            return formatter
        }
    }()

    private static func parseDate(_ string: String) -> Date? {
        if let date = isoFractional.date(from: string) { return date }
        if let date = isoPlain.date(from: string) { return date }
        for formatter in fallbackDateFormatters {
            if let date = formatter.date(from: string) { return date }
        }
        return nil
    }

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
