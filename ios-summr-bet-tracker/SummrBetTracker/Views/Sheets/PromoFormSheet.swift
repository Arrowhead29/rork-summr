//
//  PromoFormSheet.swift
//  SummrBetTracker
//

import SwiftUI

/// Add / edit form for a sportsbook promo.
struct PromoFormSheet: View {
    /// `nil` creates a new promo.
    var editingPromo: Promo?

    @Environment(AppStore.self) private var store
    @Environment(\.palette) private var palette
    @Environment(\.dismiss) private var dismiss

    @State private var sportsbook = ""
    @State private var leagues: [String] = []
    @State private var percentage = ""
    @State private var maxBet = ""
    @State private var details = ""

    @State private var sportsbookPickerPresented = false
    @State private var leaguePickerPresented = false
    @State private var deleteConfirmPresented = false
    @State private var validationMessage: String?
    @State private var didLoad = false

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 12) {
                    pickerButton(value: sportsbook, placeholder: "Sportsbook") {
                        Haptics.light()
                        sportsbookPickerPresented = true
                    }

                    pickerButton(value: leagues.joined(separator: ", "), placeholder: "League(s)") {
                        Haptics.light()
                        leaguePickerPresented = true
                    }

                    HStack(spacing: 10) {
                        HStack {
                            TextField("", text: $percentage, prompt: promptText("Percentage"))
                                .keyboardType(.decimalPad)
                            Text("%")
                                .font(.system(size: 15, weight: .medium))
                                .foregroundStyle(palette.textMuted)
                        }
                        .font(.system(size: 15))
                        .foregroundStyle(palette.textPrimary)
                        .promoFieldChrome(palette)

                        HStack {
                            Image(systemName: "dollarsign")
                                .font(.system(size: 13))
                                .foregroundStyle(palette.textMuted)
                            TextField("", text: $maxBet, prompt: promptText("Max Bet"))
                                .keyboardType(.decimalPad)
                        }
                        .font(.system(size: 15))
                        .foregroundStyle(palette.textPrimary)
                        .promoFieldChrome(palette)
                    }

                    TextField("", text: $details, prompt: promptText("Details"), axis: .vertical)
                        .font(.system(size: 15))
                        .foregroundStyle(palette.textPrimary)
                        .lineLimit(3...6)
                        .promoFieldChrome(palette)

                    Button {
                        save()
                    } label: {
                        Text(editingPromo == nil ? "Save Promo" : "Update Promo")
                            .font(.system(size: 16, weight: .bold))
                            .foregroundStyle(.white)
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 15)
                            .background(palette.brandGradient, in: .rect(cornerRadius: 14))
                    }
                    .buttonStyle(.plain)
                    .padding(.top, 12)
                }
                .padding(20)
            }
            .scrollIndicators(.hidden)
            .background(palette.background)
            .navigationTitle(editingPromo == nil ? "Add Promo" : "Edit Promo")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                if editingPromo != nil {
                    ToolbarItem(placement: .topBarLeading) {
                        Button {
                            Haptics.medium()
                            deleteConfirmPresented = true
                        } label: {
                            Image(systemName: "trash").foregroundStyle(palette.loss)
                        }
                    }
                }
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
                title: "Sportsbook",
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
                title: "Leagues",
                options: enabledLeagues,
                isMultiSelect: true,
                selection: $leagues
            )
        }
        .confirmationDialog(
            "Delete this promo?",
            isPresented: $deleteConfirmPresented,
            titleVisibility: .visible
        ) {
            Button("Delete", role: .destructive) {
                if let editingPromo {
                    Haptics.warning()
                    store.deletePromo(id: editingPromo.id)
                }
                dismiss()
            }
            Button("Cancel", role: .cancel) {}
        }
        .alert("Required", isPresented: .constant(validationMessage != nil)) {
            Button("OK") { validationMessage = nil }
        } message: {
            Text(validationMessage ?? "")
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
            .promoFieldChrome(palette)
        }
        .buttonStyle(.plain)
    }

    private func promptText(_ text: String) -> Text {
        Text(text).foregroundColor(palette.placeholder)
    }

    private func loadIfNeeded() {
        guard !didLoad, let promo = editingPromo else {
            didLoad = true
            return
        }
        didLoad = true
        sportsbook = promo.sportsbook
        leagues = promo.leagues
        percentage = promo.percentage > 0 ? Calculations.formatPlain(promo.percentage) : ""
        maxBet = promo.maxBet > 0 ? Calculations.formatPlain(promo.maxBet) : ""
        details = promo.details
    }

    private func save() {
        guard !sportsbook.isEmpty else {
            validationMessage = "Please select a sportsbook"
            return
        }

        Haptics.medium()
        let percentValue = Double(percentage) ?? 0
        let maxBetValue = Double(maxBet) ?? 0
        let trimmedDetails = details.trimmingCharacters(in: .whitespacesAndNewlines)

        if let editingPromo {
            store.updatePromo(id: editingPromo.id) { promo in
                promo.sportsbook = sportsbook
                promo.leagues = leagues
                promo.percentage = percentValue
                promo.maxBet = maxBetValue
                promo.details = trimmedDetails
            }
        } else {
            store.addPromo(Promo(
                sportsbook: sportsbook,
                leagues: leagues,
                percentage: percentValue,
                maxBet: maxBetValue,
                details: trimmedDetails
            ))
        }
        dismiss()
    }

    private var enabledLeagues: [String] {
        SportsData.leagues.filter { store.settings.enabledLeagues.contains($0) } + ["Other"]
    }

    private var enabledSportsbooks: [String] {
        SportsData.sportsbooks
            .filter { store.settings.enabledSportsbooks.contains($0) }
            .sorted()
    }
}

private struct PromoFieldChrome: ViewModifier {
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
    fileprivate func promoFieldChrome(_ palette: Palette) -> some View {
        modifier(PromoFieldChrome(palette: palette))
    }
}
