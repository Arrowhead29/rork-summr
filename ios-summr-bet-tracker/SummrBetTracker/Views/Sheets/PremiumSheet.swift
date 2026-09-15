//
//  PremiumSheet.swift
//  SummrBetTracker
//

import SwiftUI

/// Upgrade prompt shown when the free bet limit is reached.
struct PremiumSheet: View {
    @Environment(AppStore.self) private var store
    @Environment(\.palette) private var palette
    @Environment(\.isDarkTheme) private var isDark
    @Environment(\.dismiss) private var dismiss

    @State private var appeared = false

    private let features: [(icon: String, text: String)] = [
        ("infinity", "Unlimited bet tracking"),
        ("chart.bar.fill", "Advanced analytics"),
        ("bolt.fill", "Priority features"),
    ]

    var body: some View {
        ZStack {
            palette.background.ignoresSafeArea()

            VStack(spacing: 0) {
                ZStack {
                    RoundedRectangle(cornerRadius: 20)
                        .fill(palette.brandGradient)
                        .frame(width: 64, height: 64)
                    Image(systemName: "crown.fill")
                        .font(.system(size: 28))
                        .foregroundStyle(.white)
                }
                .padding(.bottom, 16)

                Text("Upgrade to Pro")
                    .font(.system(size: 24, weight: .bold))
                    .foregroundStyle(palette.textPrimary)
                    .padding(.bottom, 6)

                Text("You have reached the \(AppStore.freeBetLimit) bet free limit")
                    .font(.system(size: 14))
                    .foregroundStyle(palette.textSecondary)
                    .multilineTextAlignment(.center)
                    .padding(.bottom, 24)

                VStack(alignment: .leading, spacing: 12) {
                    ForEach(features, id: \.text) { feature in
                        HStack(spacing: 12) {
                            Image(systemName: feature.icon)
                                .font(.system(size: 16))
                                .foregroundStyle(palette.teal)
                                .frame(width: 22)
                            Text(feature.text)
                                .font(.system(size: 15))
                                .foregroundStyle(palette.textPrimary)
                        }
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.bottom, 28)

                Button {
                    purchase(lifetime: false)
                } label: {
                    Text("Monthly — $4.99/mo")
                        .font(.system(size: 16, weight: .bold))
                        .foregroundStyle(.white)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 16)
                        .background(
                            LinearGradient(
                                colors: [palette.teal, palette.fuschia],
                                startPoint: .leading,
                                endPoint: .trailing
                            ),
                            in: .rect(cornerRadius: 14)
                        )
                }
                .buttonStyle(.plain)
                .padding(.bottom, 10)

                Button {
                    purchase(lifetime: true)
                } label: {
                    Text("Lifetime — $29.99")
                        .font(.system(size: 15, weight: .semibold))
                        .foregroundStyle(palette.textPrimary)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 14)
                        .overlay {
                            RoundedRectangle(cornerRadius: 14)
                                .strokeBorder(palette.border, lineWidth: 1)
                        }
                }
                .buttonStyle(.plain)
                .padding(.bottom, 12)

                Text("Restore Purchases")
                    .font(.system(size: 13))
                    .foregroundStyle(palette.textMuted)
            }
            .padding(28)
            .cardChrome(palette, isDark: isDark, cornerRadius: 24, elevated: true)
            .padding(24)
            .scaleEffect(appeared ? 1 : 0.9)
            .opacity(appeared ? 1 : 0)
            .overlay(alignment: .topTrailing) {
                Button {
                    dismiss()
                } label: {
                    Image(systemName: "xmark")
                        .font(.system(size: 16))
                        .foregroundStyle(palette.textMuted)
                        .frame(width: 44, height: 44)
                        .contentShape(.rect)
                }
                .buttonStyle(.plain)
                .padding(28)
            }
        }
        .onAppear {
            withAnimation(.spring(response: 0.45, dampingFraction: 0.75)) { appeared = true }
        }
    }

    private func purchase(lifetime: Bool) {
        Haptics.success()
        if lifetime {
            store.settings.hasLifetimeUnlock = true
        } else {
            store.settings.subscriptionActive = true
        }
        dismiss()
    }
}
