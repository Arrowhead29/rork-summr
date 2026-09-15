//
//  BetsView.swift
//  SummrBetTracker
//

import SwiftUI
import UniformTypeIdentifiers
import UIKit

nonisolated enum DateRangeFilter: String, CaseIterable, Identifiable, Sendable {
    case all, today, yesterday, week, month, year

    var id: String { rawValue }

    var label: String {
        switch self {
        case .all: "All"
        case .today: "Today"
        case .yesterday: "Yesterday"
        case .week: "Prev Week"
        case .month: "Prev Month"
        case .year: "Prev Year"
        }
    }

    /// Label for the hero card's period metric.
    var netLabel: String {
        switch self {
        case .all, .today: "Today's Net"
        case .yesterday: "Yesterday's Net"
        case .week: "Week's Net"
        case .month: "Month's Net"
        case .year: "Year's Net"
        }
    }

    func contains(_ date: Date) -> Bool {
        let calendar = Calendar.current
        let now = Date()
        switch self {
        case .all:
            return true
        case .today:
            return calendar.isDateInToday(date)
        case .yesterday:
            return calendar.isDateInYesterday(date)
        case .week:
            guard let cutoff = calendar.date(byAdding: .day, value: -7, to: now) else { return true }
            return date >= cutoff
        case .month:
            guard let cutoff = calendar.date(byAdding: .day, value: -30, to: now) else { return true }
            return date >= cutoff
        case .year:
            guard let cutoff = calendar.date(byAdding: .year, value: -1, to: now) else { return true }
            return date >= cutoff
        }
    }
}

/// Grouping of bets that share a placement day.
private struct DayGroup: Identifiable {
    let id: Date
    let label: String
    var bets: [Bet]
}

/// Bets list with filters, privacy mode, multi-select sharing and drag reorder.
struct BetsView: View {
    @Environment(AppStore.self) private var store
    @Environment(\.palette) private var palette
    @Environment(\.isDarkTheme) private var isDark

    @State private var statusFilter: BetResult?
    @State private var dateFilter: DateRangeFilter = .today
    @State private var leagueFilter: String?
    @State private var sportsbookFilter: String?
    @State private var filtersExpanded = false
    @State private var privacyMode = false
    @State private var selectMode = false
    @State private var selectedIDs: Set<String> = []
    @State private var detailBet: Bet?
    @State private var shareSheetPresented = false
    @State private var reorderMode = false
    @State private var draggingBetID: String?
    @State private var autoExitTask: Task<Void, Never>?
    @State private var scrollPosition = ScrollPosition()
    @State private var scrollOffsetY: CGFloat = 0
    @State private var viewportSize: CGSize = .zero
    @State private var cardFrames: [String: CGRect] = [:]
    @State private var autoScrollVelocity: CGFloat = 0
    @State private var autoScrollTask: Task<Void, Never>?

    private var bets: [Bet] { store.bets }
    private var mode: TrackingMode { store.trackingMode }
    private var unitSize: Double { store.unitSize }

    var body: some View {
        ZStack(alignment: .bottom) {
            palette.background.ignoresSafeArea()

            if bets.isEmpty {
                emptyState
            } else {
                list
                if selectMode && !selectedIDs.isEmpty { shareBar }
            }
        }
        .wordmarkNavigationTitle()
        .onChange(of: reorderMode) { _, active in
            active ? scheduleAutoExit() : autoExitTask?.cancel()
        }
        .sheet(item: $detailBet) { bet in
            BetDetailSheet(betID: bet.id)
        }
        .sheet(isPresented: $shareSheetPresented) {
            ShareBetsSheet(
                bets: filteredBets.filter { selectedIDs.contains($0.id) },
                privacyMode: privacyMode
            )
        }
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

    // MARK: - List

    private var list: some View {
        ScrollView {
            // Lazy so a 2,000+ bet list stays responsive during drag reorder.
            LazyVStack(spacing: 0) {
                heroCard.padding(.bottom, 12)
                toolbar
                if filtersExpanded { filters }

                if groupedBets.isEmpty {
                    filteredEmptyState
                } else {
                    ForEach(groupedBets) { group in
                        VStack(alignment: .leading, spacing: 6) {
                            Text(group.label.uppercased())
                                .font(.system(size: 11, weight: .bold))
                                .kerning(0.8)
                                .foregroundStyle(palette.textMuted)
                                .padding(.leading, 2)

                            ForEach(Array(group.bets.enumerated()), id: \.element.id) { index, bet in
                                betRow(
                                    bet,
                                    delay: store.newBetID == bet.id ? 0 : min(Double(index) * 0.04, 0.3)
                                )
                            }
                        }
                        .padding(.bottom, 8)
                    }
                }
            }
            .padding(16)
            .padding(.bottom, selectMode && !selectedIDs.isEmpty ? 90 : 24)
        }
        .scrollIndicators(.hidden)
        .coordinateSpace(name: "betsViewport")
        .scrollPosition($scrollPosition)
        .onScrollGeometryChange(for: CGFloat.self) { $0.contentOffset.y } action: { _, new in
            scrollOffsetY = new
        }
        .background(
            GeometryReader { geo in
                Color.clear
                    .onAppear { viewportSize = geo.size }
                    .onChange(of: geo.size) { _, newSize in viewportSize = newSize }
            }
        )
        // Viewport-level drop tracker: feeds edge auto-scrolling whenever the
        // drag passes over a gap between cards. Cards sit on top and handle
        // their own drops, forwarding their hover position too.
        .onDrop(of: [.plainText], delegate: ViewportTrackingDropDelegate(
            isDragging: { draggingBetID != nil },
            onHover: { dragMoved(viewportY: $0) },
            onSessionEnd: { endDrag() }
        ))
        .animation(.snappy(duration: 0.25), value: filtersExpanded)
        .animation(.snappy(duration: 0.25), value: reorderMode)
    }

    /// In reorder mode cards become native drag sources/targets; otherwise a
    /// tappable button with a long-press that enters reorder mode.
    @ViewBuilder
    private func betRow(_ bet: Bet, delay: Double) -> some View {
        if reorderMode {
            BetCard(
                bet: bet,
                privacyMode: privacyMode,
                selectMode: false,
                isSelected: false,
                isNew: false,
                delay: 0,
                animatesEntrance: false
            )
            .jiggle(
                active: draggingBetID != bet.id,
                phase: Double(bet.id.hashValue.magnitude % 8) * 0.022
            )
            .opacity(draggingBetID == bet.id ? 0.3 : 1)
            .background(
                GeometryReader { geo in
                    Color.clear
                        .onAppear { cardFrames[bet.id] = geo.frame(in: .named("betsViewport")) }
                        .onChange(of: geo.frame(in: .named("betsViewport"))) { _, frame in
                            cardFrames[bet.id] = frame
                        }
                }
            )
            .contentShape(.rect)
            .onDrag {
                startDrag(bet)
                return NSItemProvider(object: bet.id as NSString)
            }
            .onDrop(of: [.plainText], delegate: ReorderDropDelegate(
                itemID: bet.id,
                draggingID: { draggingBetID },
                cardFrame: { cardFrames[bet.id] },
                onMove: { dragging, target in moveInGroup(draggingID: dragging, targetID: target) },
                onHover: { dragMoved(viewportY: $0) },
                onEnd: endDrag
            ))
        } else {
            PressableBetCard(
                bet: bet,
                privacyMode: privacyMode,
                selectMode: selectMode,
                isSelected: selectedIDs.contains(bet.id),
                isNew: store.newBetID == bet.id,
                delay: delay,
                onTap: { handleTap(bet) },
                onLongPress: { enterReorderMode() }
            )
        }
    }

    private var heroCard: some View {
        HeroNetCard(
            title: "All-Time Net",
            amount: Calculations.format(stats.allTime, mode: mode, unitSize: unitSize),
            amountColor: palette.profitColor(stats.allTime),
            metrics: [
                HeroMetric(
                    label: dateFilter.netLabel,
                    value: Calculations.format(displayedPeriodProfit, mode: mode, unitSize: unitSize),
                    color: palette.profitColor(displayedPeriodProfit)
                ),
                HeroMetric(
                    label: "Open Wagers",
                    value: Calculations.formatAbs(stats.openWagers, mode: mode, unitSize: unitSize)
                ),
                HeroMetric(
                    label: "Potential",
                    value: Calculations.formatAbs(stats.potential, mode: mode, unitSize: unitSize)
                ),
            ],
            privacyMode: privacyMode,
            onTogglePrivacy: {
                Haptics.light()
                withAnimation(.snappy(duration: 0.25)) { privacyMode.toggle() }
            }
        )
        .entrance(delay: 0.05, offset: 12)
    }

    private var toolbar: some View {
        HStack {
            Button {
                Haptics.light()
                filtersExpanded.toggle()
            } label: {
                HStack(spacing: 6) {
                    Image(systemName: "slider.horizontal.3")
                        .font(.system(size: 13, weight: .semibold))
                    Text(activeFilterCount > 0 ? "Filters (\(activeFilterCount))" : "Filters")
                        .font(.system(size: 13, weight: .semibold))
                    Image(systemName: filtersExpanded ? "chevron.up" : "chevron.down")
                        .font(.system(size: 11, weight: .semibold))
                }
                .foregroundStyle(activeFilterCount > 0 ? palette.teal : palette.textSecondary)
                .padding(.vertical, 8)
                .contentShape(.rect)
            }
            .buttonStyle(.plain)

            Spacer()

            if selectMode || reorderMode {
                Button {
                    Haptics.light()
                    exitReorderMode()
                } label: {
                    Text("Cancel")
                        .font(.system(size: 12, weight: .bold))
                        .foregroundStyle(palette.teal)
                        .padding(.horizontal, 12)
                        .padding(.vertical, 6)
                        .background(palette.cardLight, in: .rect(cornerRadius: 8))
                        .overlay {
                            RoundedRectangle(cornerRadius: 8)
                                .strokeBorder(palette.teal, lineWidth: 1.5)
                        }
                }
                .buttonStyle(.plain)
            } else {
                HStack(spacing: 2) {
                    Button {
                        Haptics.light()
                        selectMode = true
                    } label: {
                        Image(systemName: "square.and.arrow.up")
                            .font(.system(size: 15, weight: .medium))
                            .foregroundStyle(palette.textSecondary)
                            .frame(width: 44, height: 38)
                            .contentShape(.rect)
                    }
                    .buttonStyle(.plain)

                    // Explicit reorder entry — the long-press gesture stays, but
                    // this button always works regardless of gesture races.
                    Button {
                        Haptics.light()
                        withAnimation(.snappy(duration: 0.25)) { reorderMode = true }
                    } label: {
                        Image(systemName: "arrow.up.arrow.down")
                            .font(.system(size: 15, weight: .medium))
                            .foregroundStyle(palette.textSecondary)
                            .frame(width: 44, height: 38)
                            .contentShape(.rect)
                    }
                    .buttonStyle(.plain)
                }
            }
        }
        .padding(.bottom, 4)
    }

    private var filters: some View {
        VStack(spacing: 2) {
            chipRow(DateRangeFilter.allCases.map { ($0.label, $0 == dateFilter) }) { index in
                Haptics.light()
                dateFilter = DateRangeFilter.allCases[index]
            }

            chipRow(statusOptions.map { ($0.label, $0.value == statusFilter) }) { index in
                Haptics.light()
                statusFilter = statusOptions[index].value
            }

            if !availableLeagues.isEmpty {
                let options = ["All"] + availableLeagues
                chipRow(options.enumerated().map { index, label in
                    (label, index == 0 ? leagueFilter == nil : leagueFilter == label)
                }) { index in
                    Haptics.light()
                    leagueFilter = index == 0 ? nil : options[index]
                }
            }

            if !availableSportsbooks.isEmpty {
                let options = ["All"] + availableSportsbooks
                chipRow(options.enumerated().map { index, label in
                    (label, index == 0 ? sportsbookFilter == nil : sportsbookFilter == label)
                }) { index in
                    Haptics.light()
                    sportsbookFilter = index == 0 ? nil : options[index]
                }
            }
        }
        .padding(.bottom, 8)
    }

    private func chipRow(
        _ items: [(String, Bool)],
        onSelect: @escaping (Int) -> Void
    ) -> some View {
        ScrollView(.horizontal) {
            HStack(spacing: 6) {
                ForEach(Array(items.enumerated()), id: \.offset) { index, item in
                    Button {
                        onSelect(index)
                    } label: {
                        Text(item.0)
                            .font(.system(size: 12, weight: .semibold))
                            .foregroundStyle(item.1 ? palette.textPrimary : palette.textSecondary)
                            .padding(.horizontal, 13)
                            .padding(.vertical, 6)
                            .background(item.1 ? palette.chipActiveBg : palette.card, in: .rect(cornerRadius: 10))
                            .overlay {
                                RoundedRectangle(cornerRadius: 10)
                                    .strokeBorder(item.1 ? palette.teal : .clear, lineWidth: 1.5)
                            }
                    }
                    .buttonStyle(.plain)
                }
            }
            .padding(.vertical, 3)
        }
        .scrollIndicators(.hidden)
    }

    private var filteredEmptyState: some View {
        VStack(spacing: 6) {
            Image(systemName: "list.clipboard")
                .font(.system(size: 34))
                .foregroundStyle(palette.textMuted)
                .padding(.bottom, 6)
            Text("No bets found")
                .font(.system(size: 18, weight: .bold))
                .foregroundStyle(palette.textPrimary)
            Text("Try adjusting your filters")
                .font(.system(size: 14))
                .foregroundStyle(palette.textSecondary)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 60)
    }

    private var shareBar: some View {
        Button {
            Haptics.medium()
            shareSheetPresented = true
        } label: {
            HStack(spacing: 8) {
                Image(systemName: "square.and.arrow.up")
                    .font(.system(size: 15, weight: .semibold))
                Text("Share \(selectedIDs.count) Bet\(selectedIDs.count == 1 ? "" : "s")")
                    .font(.system(size: 15, weight: .bold))
            }
            .foregroundStyle(.white)
            .frame(maxWidth: .infinity)
            .padding(.vertical, 14)
            .background(palette.teal, in: .rect(cornerRadius: 14))
        }
        .buttonStyle(.plain)
        .padding(.horizontal, 16)
        .padding(.top, 12)
        .padding(.bottom, 8)
        .background(palette.background)
        .overlay(alignment: .top) {
            Rectangle().fill(palette.border).frame(height: 1)
        }
        .transition(.move(edge: .bottom).combined(with: .opacity))
    }

    // MARK: - Actions

    private func handleTap(_ bet: Bet) {
        if reorderMode { return }
        Haptics.light()
        if selectMode {
            if selectedIDs.contains(bet.id) {
                selectedIDs.remove(bet.id)
            } else {
                selectedIDs.insert(bet.id)
            }
            return
        }
        detailBet = bet
    }

    // MARK: - Reorder

    /// Long-press a bet card to enter reorder mode (mirrors the Expo app).
    private func enterReorderMode() {
        guard !selectMode, !reorderMode else { return }
        Haptics.medium()
        withAnimation(.snappy(duration: 0.25)) { reorderMode = true }
    }

    private func exitReorderMode() {
        withAnimation(.snappy(duration: 0.25)) { reorderMode = false }
        selectMode = false
        selectedIDs.removeAll()
        draggingBetID = nil
        stopAutoScroll()
    }

    /// Reorder mode self-exits after 5 idle seconds, like the Expo app.
    private func scheduleAutoExit() {
        autoExitTask?.cancel()
        autoExitTask = Task { @MainActor in
            try? await Task.sleep(for: .seconds(5))
            guard !Task.isCancelled else { return }
            withAnimation(.snappy(duration: 0.25)) { reorderMode = false }
            draggingBetID = nil
            stopAutoScroll()
        }
    }

    private func startDrag(_ bet: Bet) {
        autoExitTask?.cancel()
        stopAutoScroll()
        guard draggingBetID != bet.id else { return }
        Haptics.medium()
        draggingBetID = bet.id
    }

    private func endDrag() {
        stopAutoScroll()
        guard draggingBetID != nil else { return }
        draggingBetID = nil
        Haptics.light()
    }

    // MARK: - Drag auto-scroll

    /// Keeps the list scrolling while a drag hovers near the viewport's top or
    /// bottom edge, so long-distance moves don't need drop-and-scroll cycles.
    private func dragMoved(viewportY y: CGFloat) {
        guard draggingBetID != nil, viewportSize.height > 100 else { return }
        let zone: CGFloat = 110
        let maxSpeed: CGFloat = 900
        var velocity: CGFloat = 0
        if y < zone {
            let closeness = max(0, 1 - y / zone)
            velocity = -maxSpeed * closeness * closeness
        } else if y > viewportSize.height - zone {
            let distance = max(0, viewportSize.height - y)
            let closeness = max(0, 1 - distance / zone)
            velocity = maxSpeed * closeness * closeness
        }
        autoScrollVelocity = velocity
        if velocity != 0 { startAutoScrollLoop() }
    }

    private func startAutoScrollLoop() {
        guard autoScrollTask == nil else { return }
        autoScrollTask = Task { @MainActor in
            var lastTick = Date()
            while !Task.isCancelled {
                let velocity = autoScrollVelocity
                guard velocity != 0 else { break }
                let now = Date()
                let delta = velocity * CGFloat(now.timeIntervalSince(lastTick))
                lastTick = now
                // iOS 18 has no scrollBy; track the live content offset via
                // onScrollGeometryChange and scroll to the absolute value.
                var transaction = Transaction()
                transaction.disablesAnimations = true
                withTransaction(transaction) {
                    scrollPosition.scrollTo(x: 0, y: scrollOffsetY + delta)
                }
                try? await Task.sleep(for: .nanoseconds(16_000_000))
            }
            autoScrollTask = nil
        }
    }

    private func stopAutoScroll() {
        autoScrollVelocity = 0
        autoScrollTask?.cancel()
        autoScrollTask = nil
    }

    /// Shuffles the dragged bet within its day group, live, as the drag passes
    /// over neighbouring cards. Commits straight to the store so the order
    /// survives even if the session ends without a formal drop.
    private func moveInGroup(draggingID: String, targetID: String) {
        guard let group = groupedBets.first(where: { group in
            group.bets.contains { $0.id == draggingID }
        }),
        let from = group.bets.firstIndex(where: { $0.id == draggingID }),
        let to = group.bets.firstIndex(where: { $0.id == targetID }),
        from != to else { return }

        var reordered = group.bets
        reordered.move(fromOffsets: IndexSet(integer: from), toOffset: to > from ? to + 1 : to)
        withAnimation(.snappy(duration: 0.25)) {
            store.reorderGroup(reordered)
        }
        Haptics.light()
    }

    // MARK: - Derived data

    private var statusOptions: [(label: String, value: BetResult?)] {
        [("All", nil)] + BetResult.allCases.map { ($0.filterLabel, $0) }
    }

    private var activeFilterCount: Int {
        var count = 0
        if statusFilter != nil { count += 1 }
        if dateFilter != .all { count += 1 }
        if leagueFilter != nil { count += 1 }
        if sportsbookFilter != nil { count += 1 }
        return count
    }

    private var availableLeagues: [String] {
        Set(bets.compactMap { bet -> String? in
            let value = bet.league ?? bet.sport
            return value.isEmpty ? nil : value
        })
        .sorted { $0.lowercased() < $1.lowercased() }
    }

    private var availableSportsbooks: [String] {
        Set(bets.compactMap { $0.sportsbook }.filter { !$0.isEmpty })
            .sorted { $0.lowercased() < $1.lowercased() }
    }

    private var filteredBets: [Bet] {
        let position = Dictionary(
            bets.enumerated().map { ($1.id, $0) },
            uniquingKeysWith: { first, _ in first }
        )
        return bets
            .filter { bet in
                if let statusFilter, bet.status != statusFilter { return false }
                if !dateFilter.contains(bet.date) { return false }
                if let leagueFilter, (bet.league ?? bet.sport) != leagueFilter { return false }
                if let sportsbookFilter, bet.sportsbook != sportsbookFilter { return false }
                return true
            }
            .sorted { lhs, rhs in
                let calendar = Calendar.current
                let lhsDay = calendar.startOfDay(for: lhs.date)
                let rhsDay = calendar.startOfDay(for: rhs.date)
                if lhsDay != rhsDay { return lhsDay > rhsDay }
                // Master-list position breaks same-day ties so drag-reorder
                // order inside a day group survives re-sorting (Expo parity).
                return (position[lhs.id] ?? 0) < (position[rhs.id] ?? 0)
            }
    }

    private var groupedBets: [DayGroup] {
        let calendar = Calendar.current
        var groups: [DayGroup] = []
        var index: [Date: Int] = [:]

        for bet in filteredBets {
            let day = calendar.startOfDay(for: bet.date)
            if let position = index[day] {
                groups[position].bets.append(bet)
            } else {
                index[day] = groups.count
                groups.append(DayGroup(id: day, label: Self.groupLabel(for: day), bets: [bet]))
            }
        }
        return groups
    }

    private static func groupLabel(for date: Date) -> String {
        let calendar = Calendar.current
        if calendar.isDateInToday(date) { return "Today" }
        if calendar.isDateInYesterday(date) { return "Yesterday" }
        return date.formatted(.dateTime.weekday(.abbreviated).month(.abbreviated).day().year())
    }

    private var stats: (allTime: Double, today: Double, period: Double, openWagers: Double, potential: Double) {
        let settled = bets.filter { $0.status != .pending }
        let allTime = settled.reduce(0) { $0 + $1.profit }
        let today = Calculations.todayProfit(bets)
        let period = filteredBets.filter { $0.status != .pending }.reduce(0) { $0 + $1.profit }
        let pending = bets.filter { $0.status == .pending && dateFilter.contains($0.date) }
        let open = pending.filter { !$0.isFreeBet }.reduce(0) { $0 + $1.amount }
        let potential = pending.reduce(0) { $0 + $1.toWin }
        return (allTime, today, period, open, potential)
    }

    private var displayedPeriodProfit: Double {
        dateFilter == .all ? stats.today : stats.period
    }
}

/// Drop target for a bet card while reordering. `dropEntered` shuffles the
/// dragged card live as the drag passes over its neighbours; `dropUpdated`
/// forwards the hover position (converted to viewport space) for auto-scroll.
private struct ReorderDropDelegate: DropDelegate {
    let itemID: String
    let draggingID: () -> String?
    let cardFrame: () -> CGRect?
    let onMove: (String, String) -> Void
    let onHover: (CGFloat) -> Void
    let onEnd: () -> Void

    func validateDrop(info: DropInfo) -> Bool {
        draggingID() != nil
    }

    func dropEntered(info: DropInfo) {
        guard let dragging = draggingID(), dragging != itemID else { return }
        onMove(dragging, itemID)
    }

    func dropUpdated(info: DropInfo) -> DropProposal? {
        if let frame = cardFrame() {
            onHover(frame.minY + info.location.y)
        }
        return DropProposal(operation: .move)
    }

    func performDrop(info: DropInfo) -> Bool {
        onEnd()
        return true
    }

    /// Cleans up if the drag is cancelled without a formal drop (e.g. system
    /// gesture), so the card doesn't stay dimmed in reorder mode.
    func dropSessionDidEnd(_ session: UIDropSession) {
        onEnd()
    }
}

/// Full-viewport drop tracker behind the card targets. Only receives drag
/// positions over gaps, but that keeps auto-scroll velocity fresh when the
/// finger is between cards.
private struct ViewportTrackingDropDelegate: DropDelegate {
    let isDragging: () -> Bool
    let onHover: (CGFloat) -> Void
    let onSessionEnd: () -> Void

    func validateDrop(info: DropInfo) -> Bool {
        isDragging()
    }

    func dropUpdated(info: DropInfo) -> DropProposal? {
        onHover(info.location.y)
        return DropProposal(operation: .move)
    }

    func performDrop(info: DropInfo) -> Bool {
        false
    }

    func dropSessionDidEnd(_ session: UIDropSession) {
        onSessionEnd()
    }
}

/// Press-in scale feedback matching the shared card interaction.
struct BetCardButtonStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed ? 0.97 : 1)
            .animation(.spring(response: 0.3, dampingFraction: 0.7), value: configuration.isPressed)
    }
}

/// Bet card with a direct tap + long-press gesture pair. A `Button`'s internal
/// gesture recognizer was swallowing the long-press on device, so the card is
/// not wrapped in one — gestures are attached to the card itself instead.
private struct PressableBetCard: View {
    let bet: Bet
    var privacyMode: Bool
    var selectMode: Bool
    var isSelected: Bool
    var isNew: Bool
    var delay: Double
    let onTap: () -> Void
    let onLongPress: () -> Void

    @State private var pressed = false

    var body: some View {
        BetCard(
            bet: bet,
            privacyMode: privacyMode,
            selectMode: selectMode,
            isSelected: isSelected,
            isNew: isNew,
            delay: delay
        )
        .scaleEffect(pressed ? 0.97 : 1)
        .contentShape(.rect)
        // Tap fires on quick release; after a successful long-press the tap is
        // swallowed because reorder mode is already active (guarded in onTap).
        .onTapGesture(perform: onTap)
        .onLongPressGesture(minimumDuration: 0.45, maximumDistance: 30) {
            onLongPress()
        } onPressingChanged: { pressing in
            withAnimation(.spring(response: 0.3, dampingFraction: 0.7)) {
                pressed = pressing
            }
        }
    }
}
