//
//  ChartCarouselCard.swift
//  SummrBetTracker
//

import SwiftUI

/// A titled page inside `ChartCarouselCard`.
struct CarouselSlide: Identifiable {
    let id = UUID()
    let title: String
    let content: AnyView

    init<Content: View>(title: String, @ViewBuilder content: () -> Content) {
        self.title = title
        self.content = AnyView(content())
    }
}

/// Swipeable card of related charts with a pill page indicator beneath it.
struct ChartCarouselCard: View {
    let slides: [CarouselSlide]

    @Environment(\.palette) private var palette
    @Environment(\.isDarkTheme) private var isDark
    @State private var selection = 0

    var body: some View {
        VStack(spacing: 10) {
            TabView(selection: $selection) {
                ForEach(Array(slides.enumerated()), id: \.element.id) { index, slide in
                    VStack(alignment: .leading, spacing: 14) {
                        Text(slide.title)
                            .font(.system(size: 14, weight: .semibold))
                            .foregroundStyle(palette.textSecondary)
                        slide.content
                        Spacer(minLength: 0)
                    }
                    .padding(18)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .tag(index)
                }
            }
            .tabViewStyle(.page(indexDisplayMode: .never))
            .frame(height: carouselHeight)
            .cardChrome(palette, isDark: isDark, cornerRadius: 18, elevated: true)

            HStack(spacing: 6) {
                ForEach(slides.indices, id: \.self) { index in
                    Capsule()
                        .fill(index == selection ? palette.teal : palette.border)
                        .frame(width: index == selection ? 18 : 6, height: 6)
                        .animation(.snappy(duration: 0.25), value: selection)
                }
            }
        }
    }

    /// Fixed so paging doesn't resize the card between slides.
    private var carouselHeight: CGFloat { 300 }
}
