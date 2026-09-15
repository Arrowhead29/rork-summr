//
//  ContentView.swift
//  SummrBetTracker
//

import SwiftUI

/// Root shell: themed tab bar with a floating gradient add button.
struct ContentView: View {
    @Environment(AppStore.self) private var store
    @Environment(\.colorScheme) private var systemScheme

    @State private var selectedTab: Tab = .dashboard
    @State private var addBetPresented = false
    @State private var addPromoPresented = false
    @State private var onboardingPresented = false
    @State private var didApplyDefaultTab = false

    enum Tab: Hashable {
        case dashboard, bets, promos, settings
    }

    private var isDark: Bool {
        switch store.settings.themePreference {
        case .dark: true
        case .light: false
        case .system: systemScheme == .dark
        }
    }

    private var palette: Palette { isDark ? .dark : .light }

    var body: some View {
        ZStack(alignment: .bottom) {
            TabView(selection: $selectedTab) {
                NavigationStack {
                    DashboardView()
                }
                .tabItem {
                    Label("Dashboard", systemImage: "square.grid.2x2")
                }
                .tag(Tab.dashboard)

                NavigationStack {
                    BetsView()
                }
                .tabItem {
                    Label("Bets", systemImage: "ticket")
                }
                .tag(Tab.bets)

                NavigationStack {
                    PromosView()
                }
                .tabItem {
                    Label("Promos", systemImage: "tag")
                }
                .tag(Tab.promos)

                NavigationStack {
                    SettingsView()
                }
                .tabItem {
                    Label("Settings", systemImage: "gearshape")
                }
                .tag(Tab.settings)
            }
            .tint(palette.tabActive)

            addButton
        }
        .environment(\.palette, palette)
        .environment(\.isDarkTheme, isDark)
        .preferredColorScheme(isDark ? .dark : .light)
        .tabBarAppearance(palette: palette)
        .onAppear(perform: applyDefaultTabOnce)
        .fullScreenCover(isPresented: $onboardingPresented) {
            OnboardingView()
                .environment(\.palette, palette)
                .environment(\.isDarkTheme, isDark)
        }
        .sheet(isPresented: $addBetPresented) {
            BetFormSheet(mode: .add)
                .environment(\.palette, palette)
                .environment(\.isDarkTheme, isDark)
        }
        .sheet(isPresented: $addPromoPresented) {
            PromoFormSheet()
                .environment(\.palette, palette)
                .environment(\.isDarkTheme, isDark)
        }
    }

    /// Floating gradient FAB centred over the tab bar.
    private var addButton: some View {
        Button {
            Haptics.medium()
            if selectedTab == .promos {
                addPromoPresented = true
            } else {
                addBetPresented = true
            }
        } label: {
            Image(systemName: "plus")
                .font(.system(size: 26, weight: .heavy))
                .foregroundStyle(.white)
                .frame(width: 56, height: 56)
                .background(
                    LinearGradient(
                        colors: [palette.teal, palette.fuschia, palette.orange],
                        startPoint: .topLeading,
                        endPoint: .bottomTrailing
                    ),
                    in: .circle
                )
                .shadow(color: palette.fuschia.opacity(0.4), radius: 12, y: 4)
        }
        .buttonStyle(FABButtonStyle())
        .offset(y: -26)
        .accessibilityLabel(selectedTab == .promos ? "Add promo" : "Add bet")
    }

    private func applyDefaultTabOnce() {
        guard !didApplyDefaultTab else { return }
        didApplyDefaultTab = true

        if !store.settings.onboardingComplete {
            onboardingPresented = true
        }
        if store.settings.defaultTab == .bets {
            selectedTab = .bets
        }
    }
}

/// Springy press feedback for the floating add button.
private struct FABButtonStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed ? 0.9 : 1)
            .animation(.spring(response: 0.28, dampingFraction: 0.6), value: configuration.isPressed)
    }
}

/// Applies the branded tab bar colours to the shared UIKit appearance.
private struct TabBarAppearance: ViewModifier {
    let palette: Palette
    let isDark: Bool

    func body(content: Content) -> some View {
        content.onAppear(perform: apply)
            .onChange(of: isDark) { _, _ in apply() }
    }

    private func apply() {
        let appearance = UITabBarAppearance()
        appearance.configureWithOpaqueBackground()
        appearance.backgroundColor = UIColor(isDark ? Color(hex: 0x0D1121) : .white)
        appearance.shadowColor = UIColor(isDark ? Color(hex: 0x1A1F35) : Color(hex: 0xE2E8F0))

        let inactive = UIColor(palette.tabInactive)
        appearance.stackedLayoutAppearance.normal.iconColor = inactive
        appearance.stackedLayoutAppearance.normal.titleTextAttributes = [
            .foregroundColor: inactive,
            .font: UIFont.systemFont(ofSize: 11, weight: .semibold),
        ]

        let active = UIColor(palette.tabActive)
        appearance.stackedLayoutAppearance.selected.iconColor = active
        appearance.stackedLayoutAppearance.selected.titleTextAttributes = [
            .foregroundColor: active,
            .font: UIFont.systemFont(ofSize: 11, weight: .semibold),
        ]

        UITabBar.appearance().standardAppearance = appearance
        UITabBar.appearance().scrollEdgeAppearance = appearance

        let navAppearance = UINavigationBarAppearance()
        navAppearance.configureWithOpaqueBackground()
        navAppearance.backgroundColor = UIColor(palette.background)
        navAppearance.shadowColor = .clear
        navAppearance.titleTextAttributes = [.foregroundColor: UIColor(palette.textPrimary)]
        navAppearance.largeTitleTextAttributes = [.foregroundColor: UIColor(palette.textPrimary)]

        UINavigationBar.appearance().standardAppearance = navAppearance
        UINavigationBar.appearance().compactAppearance = navAppearance
        UINavigationBar.appearance().scrollEdgeAppearance = navAppearance
    }
}

extension View {
    fileprivate func tabBarAppearance(palette: Palette) -> some View {
        modifier(TabBarAppearance(palette: palette, isDark: palette.background == Palette.dark.background))
    }
}

#Preview {
    ContentView()
        .environment(AppStore())
}
