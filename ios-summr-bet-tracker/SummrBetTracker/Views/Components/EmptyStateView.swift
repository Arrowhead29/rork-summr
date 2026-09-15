//
//  EmptyStateView.swift
//  SummrBetTracker
//

import SwiftUI

/// Centred empty state with a gradient icon badge and a bouncing "tap +" hint.
struct EmptyStateView: View {
    let systemImage: String
    let title: String
    let subtitle: String
    let hint: String

    @Environment(\.palette) private var palette
    @State private var bounce = false

    var body: some View {
        ZStack {
            VStack(spacing: 12) {
                ZStack {
                    Circle()
                        .fill(
                            LinearGradient(
                                colors: [palette.teal.opacity(0.19), palette.fuschia.opacity(0.19)],
                                startPoint: .topLeading,
                                endPoint: .bottomTrailing
                            )
                        )
                        .frame(width: 80, height: 80)
                    Image(systemName: systemImage)
                        .font(.system(size: 34))
                        .foregroundStyle(palette.teal)
                }
                .padding(.bottom, 8)

                Text(title)
                    .font(.system(size: 22, weight: .bold))
                    .foregroundStyle(palette.textPrimary)

                Text(subtitle)
                    .font(.system(size: 15))
                    .foregroundStyle(palette.textMuted)
                    .multilineTextAlignment(.center)
                    .lineSpacing(4)
            }
            .padding(.horizontal, 40)
            .padding(.top, 60)
            .frame(maxWidth: .infinity, maxHeight: .infinity)

            VStack(spacing: 4) {
                Text(hint)
                    .font(.system(size: 14, weight: .medium))
                    .foregroundStyle(palette.textMuted)
                Image(systemName: "chevron.down")
                    .font(.system(size: 17, weight: .semibold))
                    .foregroundStyle(palette.teal)
                    .offset(y: bounce ? 8 : 0)
            }
            .frame(maxHeight: .infinity, alignment: .bottom)
            .padding(.bottom, 50)
        }
        .allowsHitTesting(false)
        .onAppear {
            withAnimation(.easeInOut(duration: 0.55).repeatForever(autoreverses: true)) {
                bounce = true
            }
        }
    }
}
