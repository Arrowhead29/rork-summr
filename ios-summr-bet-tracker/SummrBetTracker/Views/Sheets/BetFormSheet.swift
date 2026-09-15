//
//  BetFormSheet.swift
//  SummrBetTracker
//

import SwiftUI

/// Editable parlay leg while the form is open.
private struct DraftLeg: Identifiable, Equatable {
    let id: String
    var team: String
    var betType: String
    var saved: Bool
    var wasEverSaved: Bool
    var savedTeam: String
    var savedBetType: String

    init(
        id: String = Calculations.generateID(),
        team: String = "",
        betType: String = "",
        saved: Bool = false,
        wasEverSaved: Bool = false
    ) {
        self.id = id
        self.team = team
        self.betType = betType
        self.saved = saved
        self.wasEverSaved = wasEverSaved
        self.savedTeam = team
        self.savedBetType = betType
    }
}

/// Shared add / edit form for a bet, including multi-leg parlays.
struct BetFormSheet: View {
    enum Mode {
        case add
        case edit(Bet)

        var isEdit: Bool {
            if case .edit = self { return true }
            return false
        }
    }

    let mode: Mode

    @Environment(AppStore.self) private var store
    @Environment(\.palette) private var palette
    @Environment(\.isDarkTheme) private var isDark
    @Environment(\.dismiss) private var dismiss

    @State private var placedDate = Date()
    @State private var sportsbook = ""
    @State private var leagues: [String] = []
    @State private var isFreeBet = false
    @State private var legs: [DraftLeg] = [DraftLeg()]
    @State private var editingLegID: String?
    @State private var stake = ""
    @State private var toWinInput = ""
    @State private var note = ""
    @State private var status: BetResult = .pending

    @State private var sportsbookPickerPresented = false
    @State private var leaguePickerPresented = false
    @State private var datePickerPresented = false
    @State private var premiumPresented = false
    @State private var validationMessage: String?
    @State private var didLoad = false

    private var calculatedOdds: String {
        Calculations.odds(stake: Double(stake) ?? 0, toWin: Double(toWinInput) ?? 0)
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 12) {
                    dateField
                    pickerRow
                    legsSection
                    freeBetToggle
                    amountRow
                    oddsField
                    noteField
                    if mode.isEdit { statusSection }
                    saveButton
                }
                .padding(20)
                .padding(.bottom, 12)
            }
            .scrollIndicators(.hidden)
            .background(palette.background)
            .navigationTitle(mode.isEdit ? "Edit Bet" : "Add Bet")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button {
                        dismiss()
                    } label: {
                        Image(systemName: "xmark").foregroundStyle(palette.textMuted)
                    }
                }
            }
        }
        .presentationDetents([.large])
        .presentationContentInteraction(.scrolls)
        .onAppear(perform: loadIfNeeded)
        .sheet(isPresented: $sportsbookPickerPresented) {
            OptionPickerSheet(
                title: "Select Sportsbook",
                options: enabledSportsbooks,
                isMultiSelect: false,
                selection: Binding(
                    get: { sportsbook.isEmpty ? [] : [sportsbook] },
                    set: { sportsbook = $0.first ?? "" }
                )
            )
        }
        .sheet(isPresented: $leaguePickerPresented) {
            OptionPickerSheet(
                title: "Select League(s)",
                options: enabledLeagues,
                isMultiSelect: true,
                selection: $leagues
            )
        }
        .sheet(isPresented: $datePickerPresented) {
            WheelDatePickerSheet(date: $placedDate)
        }
        .sheet(isPresented: $premiumPresented) {
            PremiumSheet()
        }
        .alert("Required", isPresented: .constant(validationMessage != nil)) {
            Button("OK") { validationMessage = nil }
        } message: {
            Text(validationMessage ?? "")
        }
    }

    // MARK: - Fields

    private var dateField: some View {
        Button {
            Haptics.light()
            datePickerPresented = true
        } label: {
            HStack(spacing: 10) {
                Image(systemName: "calendar")
                    .font(.system(size: 16))
                    .foregroundStyle(palette.textMuted)
                Text(placedDate.formatted(.dateTime.month(.wide).day().year()))
                    .font(.system(size: 15))
                    .foregroundStyle(palette.textPrimary)
                Spacer()
                Image(systemName: "chevron.down")
                    .font(.system(size: 13))
                    .foregroundStyle(palette.textMuted)
            }
            .fieldChrome(palette)
        }
        .buttonStyle(.plain)
    }

    private var pickerRow: some View {
        HStack(spacing: 10) {
            pickerButton(
                value: sportsbook,
                placeholder: "Sportsbook"
            ) {
                Haptics.light()
                sportsbookPickerPresented = true
            }

            pickerButton(
                value: leagues.joined(separator: ", "),
                placeholder: "League(s)"
            ) {
                Haptics.light()
                leaguePickerPresented = true
            }
        }
    }

    private func pickerButton(value: String, placeholder: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack {
                Text(value.isEmpty ? placeholder : value)
                    .font(.system(size: 15))
                    .foregroundStyle(value.isEmpty ? palette.placeholder : palette.textPrimary)
                    .lineLimit(1)
                Spacer(minLength: 8)
                Image(systemName: "chevron.down")
                    .font(.system(size: 13))
                    .foregroundStyle(palette.textMuted)
            }
            .fieldChrome(palette)
        }
        .buttonStyle(.plain)
    }

    private var legsSection: some View {
        VStack(spacing: 10) {
            ForEach($legs) { $leg in
                if !leg.saved || editingLegID == leg.id {
                    legEditor($leg)
                } else {
                    savedLegRow(leg)
                }
            }

            if legs.allSatisfy(\.saved) {
                Button {
                    Haptics.light()
                    let leg = DraftLeg()
                    withAnimation(.spring(response: 0.4, dampingFraction: 0.78)) {
                        legs.append(leg)
                    }
                    editingLegID = leg.id
                } label: {
                    HStack(spacing: 6) {
                        Image(systemName: "plus")
                            .font(.system(size: 14, weight: .bold))
                        Text("Add Leg")
                            .font(.system(size: 14, weight: .semibold))
                    }
                    .foregroundStyle(palette.teal)
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 10)
                    .background(palette.teal.opacity(0.12), in: .rect(cornerRadius: 8))
                }
                .buttonStyle(.plain)
            }
        }
    }

    private func legEditor(_ leg: Binding<DraftLeg>) -> some View {
        VStack(spacing: 10) {
            TextField("", text: leg.team, prompt: promptText("Player(s) / Team(s)"))
                .font(.system(size: 15))
                .foregroundStyle(palette.textPrimary)
                .fieldChrome(palette)

            TextField("", text: leg.betType, prompt: promptText("Line"))
                .font(.system(size: 15))
                .foregroundStyle(palette.textPrimary)
                .fieldChrome(palette)

            Button {
                saveLeg(leg.wrappedValue.id)
            } label: {
                Text("Save Leg")
                    .font(.system(size: 14, weight: .semibold))
                    .foregroundStyle(palette.teal)
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 10)
                    .background(palette.teal.opacity(0.12), in: .rect(cornerRadius: 8))
            }
            .buttonStyle(.plain)

            if leg.wrappedValue.wasEverSaved || legs.count > 1 {
                Button {
                    cancelLeg(leg.wrappedValue.id)
                } label: {
                    Text("Cancel")
                        .font(.system(size: 14, weight: .semibold))
                        .foregroundStyle(palette.orange)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 10)
                        .background(palette.orange.opacity(0.12), in: .rect(cornerRadius: 8))
                }
                .buttonStyle(.plain)
            }
        }
        .transition(.move(edge: .top).combined(with: .opacity))
    }

    private func savedLegRow(_ leg: DraftLeg) -> some View {
        HStack(spacing: 10) {
            VStack(alignment: .leading, spacing: 2) {
                Text(leg.team.isEmpty ? "No Team" : leg.team)
                    .font(.system(size: 15, weight: .semibold))
                    .foregroundStyle(palette.textPrimary)
                    .lineLimit(1)
                Text(leg.betType.isEmpty ? "No Bet Type" : leg.betType)
                    .font(.system(size: 13))
                    .foregroundStyle(palette.textMuted)
                    .lineLimit(1)
            }

            Spacer(minLength: 8)

            Button {
                Haptics.light()
                editingLegID = leg.id
                updateLeg(leg.id) { $0.saved = false }
            } label: {
                Image(systemName: "pencil")
                    .font(.system(size: 14))
                    .foregroundStyle(palette.orange)
                    .frame(width: 34, height: 34)
                    .contentShape(.rect)
            }
            .buttonStyle(.plain)

            Button {
                Haptics.light()
                removeLeg(leg.id)
            } label: {
                Image(systemName: "trash")
                    .font(.system(size: 14))
                    .foregroundStyle(palette.loss)
                    .frame(width: 34, height: 34)
                    .contentShape(.rect)
            }
            .buttonStyle(.plain)
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 12)
        .background(palette.card, in: .rect(cornerRadius: 10))
        .transition(.move(edge: .top).combined(with: .opacity))
    }

    private var freeBetToggle: some View {
        Button {
            Haptics.light()
            withAnimation(.snappy(duration: 0.2)) { isFreeBet.toggle() }
        } label: {
            Text("Free Bet")
                .font(.system(size: 14, weight: .semibold))
                .foregroundStyle(isFreeBet ? palette.orange : palette.textMuted)
                .padding(.horizontal, 16)
                .padding(.vertical, 10)
                .background(
                    isFreeBet ? palette.orange.opacity(0.1) : palette.inputBg,
                    in: .rect(cornerRadius: 10)
                )
                .overlay {
                    RoundedRectangle(cornerRadius: 10)
                        .strokeBorder(isFreeBet ? palette.orange : .clear, lineWidth: 1.5)
                }
        }
        .buttonStyle(.plain)
        .frame(maxWidth: .infinity)
    }

    private var amountRow: some View {
        HStack(spacing: 10) {
            TextField("", text: $stake, prompt: promptText("Risk ($)"))
                .keyboardType(.decimalPad)
                .font(.system(size: 15))
                .foregroundStyle(palette.textPrimary)
                .fieldChrome(palette)

            TextField("", text: $toWinInput, prompt: promptText("To Win ($)"))
                .keyboardType(.decimalPad)
                .font(.system(size: 15))
                .foregroundStyle(palette.textPrimary)
                .fieldChrome(palette)
        }
    }

    private var oddsField: some View {
        HStack {
            Text("Odds")
                .font(.system(size: 15))
                .foregroundStyle(palette.placeholder)
            Spacer()
            Text(calculatedOdds)
                .font(.system(size: 15, weight: .semibold))
                .foregroundStyle(palette.textPrimary)
                .contentTransition(.numericText())
        }
        .fieldChrome(palette)
    }

    private var noteField: some View {
        TextField("", text: $note, prompt: promptText("Notes (Optional)"))
            .font(.system(size: 15))
            .foregroundStyle(palette.textPrimary)
            .fieldChrome(palette)
    }

    private var statusSection: some View {
        HStack(spacing: 8) {
            ForEach([BetResult.win, .loss, .push, .pending], id: \.self) { option in
                let isSelected = status == option
                Button {
                    Haptics.light()
                    withAnimation(.snappy(duration: 0.2)) { status = option }
                } label: {
                    Text(option.label.uppercased())
                        .font(.system(size: 13, weight: .heavy))
                        .foregroundStyle(isSelected ? palette.color(for: option) : palette.textMuted)
                        .opacity(isSelected ? 1 : 0.4)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 10)
                        .background(
                            isSelected ? palette.background(for: option) : .clear,
                            in: .rect(cornerRadius: 10)
                        )
                }
                .buttonStyle(.plain)
            }
        }
    }

    private var saveButton: some View {
        Button {
            save()
        } label: {
            Text(mode.isEdit ? "Update Bet" : "Save Bet")
                .font(.system(size: 17, weight: .bold))
                .foregroundStyle(.white)
                .frame(maxWidth: .infinity)
                .padding(.vertical, 16)
                .background(palette.brandGradient, in: .rect(cornerRadius: 14))
        }
        .buttonStyle(.plain)
        .padding(.top, 12)
    }

    private func promptText(_ text: String) -> Text {
        Text(text).foregroundColor(palette.placeholder)
    }

    // MARK: - Leg helpers

    private func updateLeg(_ id: String, _ mutate: (inout DraftLeg) -> Void) {
        guard let index = legs.firstIndex(where: { $0.id == id }) else { return }
        mutate(&legs[index])
    }

    private func saveLeg(_ id: String) {
        guard let index = legs.firstIndex(where: { $0.id == id }) else { return }
        let leg = legs[index]
        guard !leg.team.isEmpty || !leg.betType.isEmpty else {
            validationMessage = "Please enter player/team or bet type"
            return
        }
        Haptics.light()
        withAnimation(.snappy(duration: 0.25)) {
            legs[index].saved = true
            legs[index].wasEverSaved = true
            legs[index].savedTeam = leg.team
            legs[index].savedBetType = leg.betType
        }
        editingLegID = nil
    }

    private func cancelLeg(_ id: String) {
        Haptics.light()
        guard let index = legs.firstIndex(where: { $0.id == id }) else { return }
        withAnimation(.snappy(duration: 0.25)) {
            if legs[index].wasEverSaved {
                legs[index].team = legs[index].savedTeam
                legs[index].betType = legs[index].savedBetType
                legs[index].saved = true
            } else if legs.count > 1 {
                legs.remove(at: index)
            }
        }
        editingLegID = nil
    }

    private func removeLeg(_ id: String) {
        guard legs.count > 1 else { return }
        withAnimation(.snappy(duration: 0.25)) {
            legs.removeAll { $0.id == id }
        }
        if editingLegID == id { editingLegID = nil }
    }

    // MARK: - Load & save

    private func loadIfNeeded() {
        guard !didLoad else { return }
        didLoad = true

        guard case let .edit(bet) = mode else { return }

        placedDate = bet.date
        sportsbook = bet.sportsbook ?? ""
        leagues = (bet.league ?? "")
            .split(separator: ",")
            .map { $0.trimmingCharacters(in: .whitespaces) }
            .filter { !$0.isEmpty }
        isFreeBet = bet.isFreeBet
        stake = Calculations.formatPlain(bet.amount)
        toWinInput = Calculations.formatPlain(bet.toWin)
        note = bet.note ?? ""
        status = bet.status

        if let parlayLegs = bet.parlayLegs, !parlayLegs.isEmpty {
            legs = parlayLegs.map {
                DraftLeg(id: $0.id, team: $0.team, betType: $0.betType, saved: true, wasEverSaved: true)
            }
        } else {
            legs = [DraftLeg(
                team: bet.team ?? "",
                betType: bet.betType,
                saved: true,
                wasEverSaved: true
            )]
        }
    }

    private func save() {
        guard !leagues.isEmpty else {
            validationMessage = "Please select at least one league"
            return
        }
        guard let primary = legs.first, !primary.betType.isEmpty else {
            validationMessage = "Please enter a bet type"
            return
        }
        guard let stakeValue = Double(stake), stakeValue > 0 else {
            validationMessage = "Please enter a valid stake"
            return
        }
        guard let toWinValue = Double(toWinInput), toWinValue > 0 else {
            validationMessage = "Please enter stake and to win amounts"
            return
        }

        let sports = Array(Set(leagues.compactMap { SportsData.leagueToSport[$0] })).sorted()
        let isParlay = legs.count > 1
        let parlayLegs: [ParlayLeg]? = isParlay
            ? legs.map { draft in
                let existing = existingLegStatus(draft.id)
                return ParlayLeg(id: draft.id, team: draft.team, betType: draft.betType, status: existing)
            }
            : nil

        Haptics.medium()

        switch mode {
        case .add:
            guard store.canAddBet else {
                Haptics.warning()
                premiumPresented = true
                return
            }
            store.addBet(Bet(
                sport: sports.joined(separator: ", "),
                league: leagues.isEmpty ? nil : leagues.joined(separator: ", "),
                team: primary.team.isEmpty ? nil : primary.team,
                betType: primary.betType,
                odds: calculatedOdds,
                amount: stakeValue,
                toWin: toWinValue,
                status: .pending,
                sportsbook: sportsbook.isEmpty ? nil : sportsbook,
                isParlay: isParlay,
                parlayLegs: parlayLegs,
                note: note.isEmpty ? nil : note,
                isFreeBet: isFreeBet,
                date: placedDate
            ))

        case let .edit(bet):
            store.updateBet(id: bet.id) { stored in
                stored.sport = sports.joined(separator: ", ")
                stored.league = leagues.isEmpty ? nil : leagues.joined(separator: ", ")
                stored.team = primary.team.isEmpty ? nil : primary.team
                stored.betType = primary.betType
                stored.odds = calculatedOdds
                stored.amount = stakeValue
                stored.toWin = toWinValue
                stored.status = status
                stored.sportsbook = sportsbook.isEmpty ? nil : sportsbook
                stored.isParlay = isParlay
                stored.parlayLegs = parlayLegs
                stored.note = note.isEmpty ? nil : note
                stored.isFreeBet = isFreeBet
                stored.date = placedDate
            }
        }

        dismiss()
    }

    /// Keeps a leg's settled result when re-saving an existing parlay.
    private func existingLegStatus(_ id: String) -> BetResult {
        guard case let .edit(bet) = mode else { return .pending }
        return bet.parlayLegs?.first { $0.id == id }?.status ?? .pending
    }

    // MARK: - Options

    private var enabledLeagues: [String] {
        SportsData.leagues.filter { store.settings.enabledLeagues.contains($0) } + ["Other"]
    }

    private var enabledSportsbooks: [String] {
        SportsData.sportsbooks
            .filter { store.settings.enabledSportsbooks.contains($0) }
            .sorted()
    }
}

/// Shared rounded input chrome for form fields.
private struct FieldChrome: ViewModifier {
    let palette: Palette

    func body(content: Content) -> some View {
        content
            .padding(.horizontal, 16)
            .padding(.vertical, 14)
            .background(palette.inputBg, in: .rect(cornerRadius: 12))
            .overlay {
                RoundedRectangle(cornerRadius: 12)
                    .strokeBorder(palette.inputBorder, lineWidth: 1)
            }
    }
}

extension View {
    fileprivate func fieldChrome(_ palette: Palette) -> some View {
        modifier(FieldChrome(palette: palette))
    }
}
