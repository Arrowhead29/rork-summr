//
//  OnboardingView.swift
//  SummrBetTracker
//

import SwiftUI

/// First-launch setup flow: leagues, sportsbooks, tracking mode and unit size.
struct OnboardingView: View {
    /// When true the flow is being replayed from Settings and won't re-save.
    var isRevisit: Bool = false

    @Environment(AppStore.self) private var store
    @Environment(\.palette) private var palette
    @Environment(\.isDarkTheme) private var isDark
    @Environment(\.dismiss) private var dismiss

    @State private var step = 0
    @State private var trackingMode: TrackingMode = .dollars
    @State private var unitSize = "25"
    @State private var enabledLeagues: [String] = AppSettings.default.enabledLeagues
    @State private var enabledSportsbooks: [String] = AppSettings.default.enabledSportsbooks
    @State private var didLoad = false

    /// Steps shown in the progress dots — the unit-size step only appears for units.
    private var visibleSteps: [Int] {
        trackingMode == .units ? [0, 1, 2, 3, 4, 5] : [0, 1, 2, 3, 5]
    }

    private var buttonLabel: String {
        switch step {
        case 0: "Get Started"
        case 5: isRevisit ? "Done" : "Add First Bet"
        default: "Continue"
        }
    }

    var body: some View {
        ZStack {
            palette.background.ignoresSafeArea()

            VStack(spacing: 0) {
                topBar
                    .padding(.bottom, 40)

                currentStep
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                    .id(step)
                    .transition(.asymmetric(
                        insertion: .move(edge: .trailing).combined(with: .opacity),
                        removal: .move(edge: .leading).combined(with: .opacity)
                    ))

                Button {
                    advance()
                } label: {
                    Text(buttonLabel)
                        .font(.system(size: 17, weight: .bold))
                        .foregroundStyle(.white)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 18)
                        .background(palette.brandGradient, in: .rect(cornerRadius: 16))
                }
                .buttonStyle(.plain)
                .padding(.top, 20)
            }
            .padding(.horizontal, 24)
            .padding(.top, 40)
            .padding(.bottom, 50)
        }
        .animation(.spring(response: 0.4, dampingFraction: 0.85), value: step)
        .onAppear(perform: loadIfNeeded)
    }

    private var topBar: some View {
        HStack {
            ZStack(alignment: .leading) {
                Color.clear.frame(width: 60, height: 28)
                if step > 0 {
                    Button {
                        Haptics.light()
                        goBack()
                    } label: {
                        Text("Back")
                            .font(.system(size: 16, weight: .semibold))
                            .foregroundStyle(palette.textMuted)
                    }
                    .buttonStyle(.plain)
                }
            }

            HStack(spacing: 8) {
                ForEach(visibleSteps, id: \.self) { index in
                    Capsule()
                        .fill(step >= index ? palette.teal : palette.border)
                        .frame(width: step >= index ? 24 : 8, height: 8)
                        .animation(.snappy(duration: 0.25), value: step)
                }
            }
            .frame(maxWidth: .infinity)

            Color.clear.frame(width: 60, height: 28)
        }
    }

    @ViewBuilder
    private var currentStep: some View {
        switch step {
        case 0:
            welcomeStep

        case 1:
            VStack(spacing: 16) {
                heading("Your Leagues", "Select the leagues you bet on")

                ScrollView {
                    VStack(alignment: .leading, spacing: 8) {
                        ForEach(SportsData.leaguesBySport, id: \.sport) { group in
                            VStack(alignment: .leading, spacing: 8) {
                                Text(group.sport.uppercased())
                                    .font(.system(size: 11, weight: .bold))
                                    .kerning(0.8)
                                    .foregroundStyle(palette.textMuted)
                                    .padding(.leading, 2)

                                FlowLayout(spacing: 8, alignment: .leading) {
                                    ForEach(group.leagues, id: \.self) { league in
                                        chip(league, isSelected: enabledLeagues.contains(league)) {
                                            toggle(league, in: &enabledLeagues)
                                        }
                                    }
                                }
                            }
                            .padding(.bottom, 8)
                        }
                    }
                    .padding(.bottom, 16)
                }
                .scrollIndicators(.hidden)
                .frame(maxHeight: 380)
            }

        case 2:
            VStack(spacing: 16) {
                heading("Your Sportsbooks", "Select the sportsbooks you use")

                ScrollView {
                    FlowLayout(spacing: 10) {
                        ForEach(SportsData.sportsbooks.filter { $0 != "Other" }.sorted(), id: \.self) { book in
                            chip(book, isSelected: enabledSportsbooks.contains(book)) {
                                toggle(book, in: &enabledSportsbooks)
                            }
                        }
                    }
                    .padding(.horizontal, 8)
                    .padding(.bottom, 16)
                }
                .scrollIndicators(.hidden)
                .frame(maxHeight: 380)
            }

        case 3:
            VStack(spacing: 16) {
                heading("How do you track?", "Choose your preferred tracking mode")

                HStack(spacing: 16) {
                    modeCard(icon: "dollarsign", label: "Dollars", mode: .dollars)
                    modeCard(icon: "number", label: "Units", mode: .units)
                }
                .padding(.top, 12)
            }

        case 4:
            VStack(spacing: 16) {
                heading("Set Unit Size", "How much is one unit worth?")

                HStack(spacing: 0) {
                    Text("$")
                        .font(.system(size: 28, weight: .semibold))
                        .foregroundStyle(palette.textMuted)
                    TextField("", text: $unitSize, prompt: Text("25").foregroundColor(palette.placeholder))
                        .keyboardType(.decimalPad)
                        .multilineTextAlignment(.center)
                        .font(.system(size: 28, weight: .bold))
                        .foregroundStyle(palette.textPrimary)
                        .frame(minWidth: 90)
                }
                .padding(.horizontal, 20)
                .padding(.vertical, 12)
                .frame(maxWidth: .infinity)
                .background(palette.card, in: .rect(cornerRadius: 16))
                .padding(.top, 8)
            }

        default:
            readyStep
        }
    }

    private var welcomeStep: some View {
        VStack(spacing: 16) {
            Image("logo")
                .resizable()
                .aspectRatio(contentMode: .fit)
                .frame(width: 150, height: 150)
                .padding(.bottom, 12)

            Text("Welcome to Summr")
                .font(.system(size: 28, weight: .heavy))
                .foregroundStyle(palette.textPrimary)
                .multilineTextAlignment(.center)

            Text("Track your bets. Analyze your edge. Win more.")
                .font(.system(size: 16))
                .foregroundStyle(palette.textSecondary)
                .multilineTextAlignment(.center)
                .lineSpacing(4)
                .frame(maxWidth: 280)
        }
    }

    private var readyStep: some View {
        VStack(spacing: 16) {
            Image("logo")
                .resizable()
                .aspectRatio(contentMode: .fit)
                .frame(width: 150, height: 150)
                .padding(.bottom, 12)

            Text("You're Ready")
                .font(.system(size: 28, weight: .heavy))
                .foregroundStyle(palette.textPrimary)

            Text("Start tracking your bets and discover your edge")
                .font(.system(size: 16))
                .foregroundStyle(palette.textSecondary)
                .multilineTextAlignment(.center)
                .lineSpacing(4)
                .frame(maxWidth: 280)
        }
    }

    private func heading(_ title: String, _ subtitle: String) -> some View {
        VStack(spacing: 8) {
            Text(title)
                .font(.system(size: 28, weight: .heavy))
                .foregroundStyle(palette.textPrimary)
                .multilineTextAlignment(.center)

            Text(subtitle)
                .font(.system(size: 16))
                .foregroundStyle(palette.textSecondary)
                .multilineTextAlignment(.center)
                .frame(maxWidth: 280)
        }
    }

    private func chip(_ label: String, isSelected: Bool, action: @escaping () -> Void) -> some View {
        Button {
            Haptics.light()
            action()
        } label: {
            Text(label)
                .font(.system(size: 14, weight: .semibold))
                .foregroundStyle(isSelected ? palette.textPrimary : palette.textMuted)
                .padding(.horizontal, 14)
                .padding(.vertical, 9)
                .background(isSelected ? palette.cardLight : palette.inputBg, in: .rect(cornerRadius: 10))
                .overlay {
                    RoundedRectangle(cornerRadius: 10)
                        .strokeBorder(isSelected ? palette.teal : .clear, lineWidth: 1.5)
                }
        }
        .buttonStyle(.plain)
    }

    private func modeCard(icon: String, label: String, mode: TrackingMode) -> some View {
        let isSelected = trackingMode == mode
        return Button {
            Haptics.light()
            withAnimation(.snappy(duration: 0.2)) { trackingMode = mode }
        } label: {
            VStack(spacing: 12) {
                Image(systemName: icon)
                    .font(.system(size: 30))
                    .foregroundStyle(isSelected ? palette.teal : palette.textMuted)
                Text(label)
                    .font(.system(size: 16, weight: .semibold))
                    .foregroundStyle(isSelected ? palette.textPrimary : palette.textMuted)
            }
            .frame(maxWidth: .infinity)
            .padding(.vertical, 24)
            .background(isSelected ? palette.cardLight : palette.inputBg, in: .rect(cornerRadius: 18))
            .overlay {
                RoundedRectangle(cornerRadius: 18)
                    .strokeBorder(isSelected ? palette.teal : .clear, lineWidth: 2)
            }
        }
        .buttonStyle(.plain)
    }

    // MARK: - Navigation

    private func loadIfNeeded() {
        guard !didLoad else { return }
        didLoad = true
        trackingMode = store.settings.trackingMode
        unitSize = Calculations.formatPlain(store.settings.unitSize)
        enabledLeagues = store.settings.enabledLeagues
        enabledSportsbooks = store.settings.enabledSportsbooks
    }

    private func toggle(_ value: String, in list: inout [String]) {
        if let index = list.firstIndex(of: value) {
            list.remove(at: index)
        } else {
            list.append(value)
        }
    }

    private func goBack() {
        if step == 5 && trackingMode != .units {
            step = 3
        } else {
            step -= 1
        }
    }

    private func advance() {
        Haptics.light()
        switch step {
        case 3:
            step = trackingMode == .units ? 4 : 5
        case 5:
            finish()
        default:
            step += 1
        }
    }

    private func finish() {
        store.settings.trackingMode = trackingMode
        store.settings.unitSize = Double(unitSize) ?? 25
        store.settings.enabledLeagues = enabledLeagues
        store.settings.enabledSportsbooks = enabledSportsbooks
        store.settings.onboardingComplete = true
        dismiss()
    }
}
