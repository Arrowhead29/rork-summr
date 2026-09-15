//
//  DashboardView.swift
//  SummrBetTracker
//

import SwiftUI

/// Overview screen: hero net card, headline stats, calendar and chart carousels.
struct DashboardView: View {
    @Environment(AppStore.self) private var store
    @Environment(\.palette) private var palette
    @Environment(\.isDarkTheme) private var isDark

    private var bets: [Bet] { store.bets }
    private var mode: TrackingMode { store.trackingMode }
    private var unitSize: Double { store.unitSize }

    var body: some View {
        ZStack {
            palette.background.ignoresSafeArea()

            if bets.isEmpty {
                emptyState
            } else {
                content
            }
        }
        .wordmarkNavigationTitle()
    }

    // MARK: - Empty

    private var emptyState: some View {
        VStack(spacing: 0) {
            heroCard.padding(16)
            Spacer(minLength: 0)
        }
        .overlay {
            EmptyStateView(
                systemImage: "ticket",
                title: "No Bets Yet",
                subtitle: "Start tracking your bets\nto see your performance",
                hint: "Tap + to add a bet"
            )
        }
    }

    // MARK: - Content

    private var content: some View {
        ScrollView {
            VStack(spacing: 12) {
                heroCard

                HStack(spacing: 8) {
                    StatCard(
                        label: "Win %",
                        value: String(format: "%.1f%%", winRate),
                        color: winRate >= 50 ? palette.win : palette.loss,
                        delay: 0.12
                    )
                    StatCard(
                        label: "ROI",
                        value: String(format: "%.1f%%", roi),
                        color: roi >= 0 ? palette.win : palette.loss,
                        delay: 0.19
                    )
                    StatCard(label: "Bets", value: bets.count.formatted(), delay: 0.26)
                }
                .padding(.bottom, 4)

                ProfitCalendarView(bets: bets, mode: mode, unitSize: unitSize)
                    .entrance(delay: 0.2, offset: 18)

                profitOverTimeCard
                    .entrance(delay: 0.36, offset: 18)

                ChartCarouselCard(slides: profitSlides)
                    .entrance(delay: 0.4, offset: 18)

                ChartCarouselCard(slides: distributionSlides)
                    .entrance(delay: 0.44, offset: 18)
            }
            .padding(16)
            .padding(.bottom, 24)
        }
        .scrollIndicators(.hidden)
    }

    private var heroCard: some View {
        HeroNetCard(
            title: "All-Time Net",
            amount: Calculations.format(totalProfit, mode: mode, unitSize: unitSize),
            amountColor: palette.profitColor(totalProfit),
            metrics: [
                HeroMetric(
                    label: "Today's Net",
                    value: Calculations.format(todayProfit, mode: mode, unitSize: unitSize),
                    color: palette.profitColor(todayProfit)
                ),
                HeroMetric(
                    label: "Open Wagers",
                    value: Calculations.formatAbs(openWagers, mode: mode, unitSize: unitSize)
                ),
                HeroMetric(
                    label: "Potential",
                    value: Calculations.formatAbs(potentialPayout, mode: mode, unitSize: unitSize)
                ),
            ]
        )
        .entrance(delay: 0.05, offset: 12)
    }

    private var profitOverTimeCard: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text("Profit Over Time")
                .font(.system(size: 14, weight: .semibold))
                .foregroundStyle(palette.textSecondary)

            ProfitLineChart(points: profitPoints, height: 200, mode: mode, unitSize: unitSize)
        }
        .padding(18)
        .frame(maxWidth: .infinity, alignment: .leading)
        .cardChrome(palette, isDark: isDark, cornerRadius: 18, elevated: true)
    }

    // MARK: - Slides

    private var profitSlides: [CarouselSlide] {
        [
            CarouselSlide(title: "Profit by League") {
                ProfitBarChart(data: bars(by: { $0.league ?? $0.sport }), height: 190, mode: mode, unitSize: unitSize)
            },
            CarouselSlide(title: "Profit by Sport") {
                ProfitBarChart(data: bars(by: { $0.sport }), height: 190, mode: mode, unitSize: unitSize)
            },
            CarouselSlide(title: "Profit by Sportsbook") {
                ProfitBarChart(data: bars(by: { $0.sportsbook }), height: 190, mode: mode, unitSize: unitSize)
            },
        ]
    }

    private var distributionSlides: [CarouselSlide] {
        [
            CarouselSlide(title: "League Distribution") {
                DistributionDonutChart(data: donut(by: { $0.league ?? $0.sport }), size: 170)
            },
            CarouselSlide(title: "Sport Distribution") {
                DistributionDonutChart(data: donut(by: { $0.sport }), size: 170)
            },
            CarouselSlide(title: "Sportsbook Distribution") {
                DistributionDonutChart(data: donut(by: { $0.sportsbook }), size: 170)
            },
        ]
    }

    // MARK: - Derived data

    private var totalProfit: Double { Calculations.totalProfit(bets) }
    private var todayProfit: Double { Calculations.todayProfit(bets) }
    private var openWagers: Double { Calculations.openWagers(bets) }
    private var potentialPayout: Double { Calculations.potentialPayout(bets) }
    private var roi: Double { Calculations.roi(bets) }
    private var winRate: Double { Calculations.winRate(bets) }

    private var profitPoints: [ProfitPoint] {
        Calculations.profitOverTime(bets).map { ProfitPoint(date: $0.date, cumulative: $0.cumulative) }
    }

    private func bars(by key: @escaping (Bet) -> String?) -> [BarDatum] {
        Calculations.profitGrouped(bets, by: key)
            .prefix(10)
            .map { BarDatum(label: $0.label, value: $0.value) }
    }

    private func donut(by key: @escaping (Bet) -> String?) -> [DonutDatum] {
        Calculations.countGrouped(bets, by: key)
            .map { DonutDatum(label: $0.label, count: $0.count) }
    }
}
