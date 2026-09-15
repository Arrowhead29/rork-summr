//
//  SummrBetTrackerApp.swift
//  SummrBetTracker
//

import SwiftUI

@main
struct SummrBetTrackerApp: App {
    @State private var store = AppStore()

    var body: some Scene {
        WindowGroup {
            ContentView()
                .environment(store)
        }
    }
}
