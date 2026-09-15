//
//  AppSettings.swift
//  SummrBetTracker
//

import Foundation

nonisolated enum TrackingMode: String, Codable, CaseIterable, Sendable {
    case dollars
    case units
}

nonisolated enum ThemePreference: String, Codable, CaseIterable, Sendable {
    case system
    case light
    case dark
}

nonisolated enum DefaultTab: String, Codable, CaseIterable, Sendable {
    case dashboard
    case bets
}

/// Persisted user preferences.
nonisolated struct AppSettings: Codable, Sendable {
    var trackingMode: TrackingMode
    var unitSize: Double
    var themePreference: ThemePreference
    var hasLifetimeUnlock: Bool
    var subscriptionActive: Bool
    var onboardingComplete: Bool
    var enabledLeagues: [String]
    var enabledSportsbooks: [String]
    var defaultTab: DefaultTab

    static let `default` = AppSettings(
        trackingMode: .dollars,
        unitSize: 25,
        themePreference: .system,
        hasLifetimeUnlock: false,
        subscriptionActive: false,
        onboardingComplete: false,
        enabledLeagues: ["NFL", "NCAAF", "NBA", "NCAAM", "MLB", "WBC", "NHL"],
        enabledSportsbooks: [
            "bet365", "BetMGM", "Caesars", "DraftKings", "DraftKings P6",
            "Fanatics", "FanDuel", "PrizePicks", "theScore Bet",
        ],
        defaultTab: .dashboard
    )

    init(
        trackingMode: TrackingMode = .dollars,
        unitSize: Double = 25,
        themePreference: ThemePreference = .system,
        hasLifetimeUnlock: Bool = false,
        subscriptionActive: Bool = false,
        onboardingComplete: Bool = false,
        enabledLeagues: [String] = [],
        enabledSportsbooks: [String] = [],
        defaultTab: DefaultTab = .dashboard
    ) {
        self.trackingMode = trackingMode
        self.unitSize = unitSize
        self.themePreference = themePreference
        self.hasLifetimeUnlock = hasLifetimeUnlock
        self.subscriptionActive = subscriptionActive
        self.onboardingComplete = onboardingComplete
        self.enabledLeagues = enabledLeagues
        self.enabledSportsbooks = enabledSportsbooks
        self.defaultTab = defaultTab
    }

    /// Tolerates older payloads that are missing newer keys.
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        let fallback = AppSettings.default
        trackingMode = try c.decodeIfPresent(TrackingMode.self, forKey: .trackingMode) ?? fallback.trackingMode
        unitSize = try c.decodeIfPresent(Double.self, forKey: .unitSize) ?? fallback.unitSize
        themePreference = try c.decodeIfPresent(ThemePreference.self, forKey: .themePreference) ?? fallback.themePreference
        hasLifetimeUnlock = try c.decodeIfPresent(Bool.self, forKey: .hasLifetimeUnlock) ?? false
        subscriptionActive = try c.decodeIfPresent(Bool.self, forKey: .subscriptionActive) ?? false
        onboardingComplete = try c.decodeIfPresent(Bool.self, forKey: .onboardingComplete) ?? false
        enabledLeagues = try c.decodeIfPresent([String].self, forKey: .enabledLeagues) ?? fallback.enabledLeagues
        enabledSportsbooks = try c.decodeIfPresent([String].self, forKey: .enabledSportsbooks) ?? fallback.enabledSportsbooks
        defaultTab = try c.decodeIfPresent(DefaultTab.self, forKey: .defaultTab) ?? fallback.defaultTab
    }
}
