//
//  Theme.swift
//  SummrBetTracker
//

import SwiftUI

/// The full colour token set for one appearance.
nonisolated struct Palette: Sendable {
    let background: Color
    let backgroundLight: Color
    let card: Color
    let cardLight: Color
    let border: Color

    let teal: Color
    let fuschia: Color
    let orange: Color

    let win: Color
    let winBg: Color
    let loss: Color
    let lossBg: Color
    let push: Color
    let pushBg: Color
    let pending: Color
    let pendingBg: Color

    let chipActiveBg: Color

    let textPrimary: Color
    let textSecondary: Color
    let textMuted: Color

    let tabInactive: Color
    let tabActive: Color

    let inputBg: Color
    let inputBorder: Color
    let placeholder: Color
}

extension Palette {
    static let dark = Palette(
        background: Color(hex: 0x0A0E1A),
        backgroundLight: Color(hex: 0x111627),
        card: Color(hex: 0x161B2E),
        cardLight: Color(hex: 0x1C2240),
        border: Color(hex: 0x232847),
        teal: Color(hex: 0x00B2A9),
        fuschia: Color(hex: 0xEF426F),
        orange: Color(hex: 0xFF8200),
        win: Color(hex: 0x00B2A9),
        winBg: Color(hex: 0x00B2A9, alpha: 0.12),
        loss: Color(hex: 0xEF426F),
        lossBg: Color(hex: 0xEF426F, alpha: 0.12),
        push: Color(hex: 0xFF8200),
        pushBg: Color(hex: 0xFF8200, alpha: 0.12),
        pending: Color(hex: 0x64748B),
        pendingBg: Color(hex: 0x64748B, alpha: 0.12),
        chipActiveBg: Color(hex: 0x00B2A9, alpha: 0.14),
        textPrimary: Color(hex: 0xF1F5F9),
        textSecondary: Color(hex: 0x94A3B8),
        textMuted: Color(hex: 0x64748B),
        tabInactive: Color(hex: 0x475569),
        tabActive: Color(hex: 0x00B2A9),
        inputBg: Color(hex: 0x161B2E),
        inputBorder: Color(hex: 0x232847),
        placeholder: Color(hex: 0x475569)
    )

    static let light = Palette(
        background: Color(hex: 0xF8F9FA),
        backgroundLight: Color(hex: 0xFFFFFF),
        card: Color(hex: 0xFFFFFF),
        cardLight: Color(hex: 0xF1F5F9),
        border: Color(hex: 0xE2E8F0),
        teal: Color(hex: 0x00B2A9),
        fuschia: Color(hex: 0xEF426F),
        orange: Color(hex: 0xFF8200),
        win: Color(hex: 0x00948C),
        winBg: Color(hex: 0x00948C, alpha: 0.20),
        loss: Color(hex: 0xD63860),
        lossBg: Color(hex: 0xD63860, alpha: 0.20),
        push: Color(hex: 0xD96B00),
        pushBg: Color(hex: 0xD96B00, alpha: 0.20),
        pending: Color(hex: 0x64748B),
        pendingBg: Color(hex: 0x64748B, alpha: 0.20),
        chipActiveBg: Color(hex: 0x00948C, alpha: 0.14),
        textPrimary: Color(hex: 0x0F172A),
        textSecondary: Color(hex: 0x334155),
        textMuted: Color(hex: 0x64748B),
        tabInactive: Color(hex: 0x94A3B8),
        tabActive: Color(hex: 0x00B2A9),
        inputBg: Color(hex: 0xF1F5F9),
        inputBorder: Color(hex: 0xCBD5E1),
        placeholder: Color(hex: 0x94A3B8)
    )

    /// Colour for the result of a settled bet.
    func color(for status: BetResult) -> Color {
        switch status {
        case .win: win
        case .loss: loss
        case .push: push
        case .pending: textMuted
        }
    }

    /// Tinted background for a settled bet card.
    func background(for status: BetResult) -> Color {
        switch status {
        case .win: winBg
        case .loss: lossBg
        case .push: pushBg
        case .pending: card
        }
    }

    /// Profit colour, dimmed to muted when flat.
    func profitColor(_ value: Double) -> Color {
        if value > 0 { return win }
        if value < 0 { return loss }
        return textMuted
    }

    /// The signature teal → fuschia → orange brand sweep.
    var brandGradient: LinearGradient {
        LinearGradient(
            stops: [
                .init(color: teal, location: 0),
                .init(color: fuschia, location: 0.35),
                .init(color: orange, location: 1),
            ],
            startPoint: .leading,
            endPoint: .trailing
        )
    }

    /// Subtle top-lit fill used on hero and chart cards.
    var cardGradient: LinearGradient {
        LinearGradient(colors: [cardLight, card], startPoint: .top, endPoint: .bottom)
    }
}

// MARK: - Environment

private struct PaletteKey: EnvironmentKey {
    static let defaultValue = Palette.dark
}

private struct IsDarkKey: EnvironmentKey {
    static let defaultValue = true
}

extension EnvironmentValues {
    var palette: Palette {
        get { self[PaletteKey.self] }
        set { self[PaletteKey.self] = newValue }
    }

    var isDarkTheme: Bool {
        get { self[IsDarkKey.self] }
        set { self[IsDarkKey.self] = newValue }
    }
}

// MARK: - Helpers

extension Color {
    init(hex: UInt32, alpha: Double = 1) {
        self.init(
            .sRGB,
            red: Double((hex >> 16) & 0xFF) / 255,
            green: Double((hex >> 8) & 0xFF) / 255,
            blue: Double(hex & 0xFF) / 255,
            opacity: alpha
        )
    }
}

/// Shared card chrome: rounded fill, hairline stroke, depth shadow.
nonisolated struct CardChrome: ViewModifier {
    let palette: Palette
    let isDark: Bool
    var fill: Color?
    var strokeColor: Color?
    var cornerRadius: CGFloat = 16
    var elevated: Bool = false

    func body(content: Content) -> some View {
        content
            .background(fill ?? palette.card, in: .rect(cornerRadius: cornerRadius))
            .overlay {
                RoundedRectangle(cornerRadius: cornerRadius)
                    .strokeBorder(
                        strokeColor ?? (isDark ? Color.white.opacity(0.08) : palette.border),
                        lineWidth: strokeColor == nil ? 0.5 : 1.5
                    )
            }
            .shadow(
                color: .black.opacity(isDark ? (elevated ? 0.55 : 0.4) : (elevated ? 0.10 : 0.07)),
                radius: elevated ? 18 : 8,
                y: elevated ? 12 : 4
            )
    }
}

extension View {
    func cardChrome(
        _ palette: Palette,
        isDark: Bool,
        fill: Color? = nil,
        stroke: Color? = nil,
        cornerRadius: CGFloat = 16,
        elevated: Bool = false
    ) -> some View {
        modifier(CardChrome(
            palette: palette,
            isDark: isDark,
            fill: fill,
            strokeColor: stroke,
            cornerRadius: cornerRadius,
            elevated: elevated
        ))
    }
}

/// Fades and lifts a view in after an optional delay — the app's entrance motion.
nonisolated struct EntranceTransition: ViewModifier {
    let delay: Double
    var offset: CGFloat = 16
    var scale: CGFloat = 1

    @State private var appeared = false

    func body(content: Content) -> some View {
        content
            .opacity(appeared ? 1 : 0)
            .scaleEffect(appeared ? 1 : scale)
            .offset(y: appeared ? 0 : offset)
            .onAppear {
                withAnimation(.spring(response: 0.5, dampingFraction: 0.78).delay(delay)) {
                    appeared = true
                }
            }
    }
}

extension View {
    func entrance(delay: Double = 0, offset: CGFloat = 16, scale: CGFloat = 1) -> some View {
        modifier(EntranceTransition(delay: delay, offset: offset, scale: scale))
    }
}

/// iOS home-screen style wiggle signalling that reorder mode is active.
private struct JiggleModifier: ViewModifier {
    let active: Bool
    var phase: Double = 0

    @State private var isJiggling = false

    func body(content: Content) -> some View {
        content
            .rotationEffect(.degrees(isJiggling ? -1.3 : 1.3))
            .onAppear { if active { scheduleStart() } }
            .onChange(of: active) { _, nowActive in
                if nowActive { scheduleStart() } else { stop() }
            }
    }

    /// Staggers the start so cards don't all sway in perfect sync.
    private func scheduleStart() {
        guard !isJiggling else { return }
        if phase > 0 {
            Task { @MainActor in
                try? await Task.sleep(for: .seconds(phase))
                start()
            }
        } else {
            start()
        }
    }

    private func start() {
        withAnimation(.easeInOut(duration: 0.16).repeatForever(autoreverses: true)) {
            isJiggling = true
        }
    }

    private func stop() {
        withAnimation(.snappy(duration: 0.2)) { isJiggling = false }
    }
}

extension View {
    /// Applies a repeating side-to-side wiggle while `active`.
    func jiggle(active: Bool, phase: Double = 0) -> some View {
        modifier(JiggleModifier(active: active, phase: phase))
    }
}
