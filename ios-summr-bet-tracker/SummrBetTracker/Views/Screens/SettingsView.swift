//
//  SettingsView.swift
//  SummrBetTracker
//

import SwiftUI
import UniformTypeIdentifiers

/// Preferences, data import/export and the danger zone.
struct SettingsView: View {
    @Environment(AppStore.self) private var store
    @Environment(\.palette) private var palette
    @Environment(\.isDarkTheme) private var isDark

    @State private var premiumPresented = false
    @State private var onboardingPresented = false
    @State private var importerPresented = false
    @State private var exportPayload: String?
    @State private var deleteAllConfirmPresented = false
    @State private var importAlert: ImportAlert?
    @State private var unitSizeText = ""

    private struct ImportAlert: Identifiable {
        let id = UUID()
        let title: String
        let message: String
    }

    private var isUnits: Bool { store.settings.trackingMode == .units }

    var body: some View {
        ZStack {
            palette.background.ignoresSafeArea()

            ScrollView {
                VStack(spacing: 0) {
                    if !store.isPro {
                        proCard.entrance(delay: 0.06)
                    }

                    section("Preferences", delay: 0.16) {
                        themeRow
                        divider
                        defaultTabRow
                        divider
                        trackingModeRow
                        if isUnits {
                            divider
                            unitSizeRow
                        }
                        divider
                        navigationRow(
                            icon: "trophy",
                            title: "Leagues",
                            subtitle: countLabel(store.settings.enabledLeagues.count)
                        ) {
                            LeagueSelectionView()
                        }
                        divider
                        navigationRow(
                            icon: "chart.bar",
                            title: "Sportsbooks",
                            subtitle: countLabel(store.settings.enabledSportsbooks.count)
                        ) {
                            SportsbookSelectionView()
                        }
                    }

                    section("General", delay: 0.24) {
                        actionRow(icon: "book", title: "View Onboarding", subtitle: "Revisit setup & preferences") {
                            Haptics.light()
                            onboardingPresented = true
                        }
                    }

                    section("Data", delay: 0.32) {
                        actionRow(icon: "square.and.arrow.down", title: "Import Bets") {
                            Haptics.light()
                            importerPresented = true
                        }
                        divider
                        actionRow(icon: "square.and.arrow.up", title: "Export Bets") {
                            Haptics.medium()
                            exportPayload = store.exportPayload()
                        }
                    }

                    section("Danger Zone", delay: 0.32) {
                        Button {
                            Haptics.heavy()
                            deleteAllConfirmPresented = true
                        } label: {
                            HStack(spacing: 12) {
                                Image(systemName: "trash")
                                    .font(.system(size: 16))
                                    .foregroundStyle(palette.loss)
                                    .frame(width: 22)
                                Text("Delete All Bets")
                                    .font(.system(size: 15, weight: .medium))
                                    .foregroundStyle(palette.loss)
                                Spacer()
                            }
                            .padding(.horizontal, 16)
                            .padding(.vertical, 14)
                            .contentShape(.rect)
                        }
                        .buttonStyle(.plain)
                    }

                    if store.isPro {
                        HStack(spacing: 8) {
                            Image(systemName: "crown.fill")
                                .font(.system(size: 14))
                                .foregroundStyle(palette.orange)
                            Text("Pro Active")
                                .font(.system(size: 14, weight: .bold))
                                .foregroundStyle(palette.orange)
                        }
                        .padding(.vertical, 12)
                    }
                }
                .padding(16)
                .padding(.bottom, 24)
            }
            .scrollIndicators(.hidden)
        }
        .wordmarkNavigationTitle()
        .onAppear { unitSizeText = Calculations.formatPlain(store.settings.unitSize) }
        .sheet(isPresented: $premiumPresented) { PremiumSheet() }
        .fullScreenCover(isPresented: $onboardingPresented) {
            OnboardingView(isRevisit: true)
        }
        .fileImporter(
            isPresented: $importerPresented,
            allowedContentTypes: [.json, .plainText],
            allowsMultipleSelection: false
        ) { result in
            handleImport(result)
        }
        .sheet(item: $exportPayload) { payload in
            ExportShareSheet(payload: payload)
        }
        .confirmationDialog(
            "Delete all bets? This cannot be undone.",
            isPresented: $deleteAllConfirmPresented,
            titleVisibility: .visible
        ) {
            Button("Delete All", role: .destructive) {
                Haptics.warning()
                store.deleteAllBets()
            }
            Button("Cancel", role: .cancel) {}
        }
        .alert(item: $importAlert) { alert in
            Alert(title: Text(alert.title), message: Text(alert.message), dismissButton: .default(Text("OK")))
        }
    }

    // MARK: - Pro card

    private var proCard: some View {
        Button {
            Haptics.light()
            premiumPresented = true
        } label: {
            HStack {
                HStack(spacing: 12) {
                    Image(systemName: "crown.fill")
                        .font(.system(size: 18))
                        .foregroundStyle(palette.orange)
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Upgrade to Pro")
                            .font(.system(size: 15, weight: .bold))
                            .foregroundStyle(palette.textPrimary)
                        Text("\(store.bets.count)/\(AppStore.freeBetLimit) free bets used")
                            .font(.system(size: 12))
                            .foregroundStyle(palette.textMuted)
                    }
                }
                Spacer()
                Image(systemName: "chevron.right")
                    .font(.system(size: 14))
                    .foregroundStyle(palette.textMuted)
            }
            .padding(16)
            .cardChrome(palette, isDark: isDark, stroke: palette.teal.opacity(0.25), elevated: true)
            .padding(.bottom, 24)
        }
        .buttonStyle(.plain)
    }

    // MARK: - Section scaffolding

    private func section<Content: View>(
        _ title: String,
        delay: Double,
        @ViewBuilder content: () -> Content
    ) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(title.uppercased())
                .font(.system(size: 12, weight: .semibold))
                .kerning(1)
                .foregroundStyle(palette.textMuted)
                .padding(.leading, 4)

            VStack(spacing: 0) {
                content()
            }
            .cardChrome(palette, isDark: isDark, elevated: true)
        }
        .padding(.bottom, 24)
        .entrance(delay: delay)
    }

    private var divider: some View {
        Rectangle()
            .fill(palette.border)
            .frame(height: 1)
            .padding(.leading, 16)
    }

    private func countLabel(_ count: Int) -> String {
        count > 0 ? "\(count) selected" : "None selected"
    }

    // MARK: - Rows

    private var themeRow: some View {
        let current = store.settings.themePreference
        return row(
            icon: themeIcon(current),
            title: "Theme",
            subtitle: themeSubtitle(current)
        ) {
            HStack(spacing: 6) {
                segmentButton(icon: "iphone", isActive: current == .system) {
                    store.settings.themePreference = .system
                }
                segmentButton(icon: "moon.fill", isActive: current == .dark) {
                    store.settings.themePreference = .dark
                }
                segmentButton(icon: "sun.max.fill", isActive: current == .light) {
                    store.settings.themePreference = .light
                }
            }
        }
    }

    private func themeIcon(_ preference: ThemePreference) -> String {
        switch preference {
        case .light: "sun.max"
        case .dark: "moon"
        case .system: "iphone"
        }
    }

    private func themeSubtitle(_ preference: ThemePreference) -> String {
        switch preference {
        case .light: "Light"
        case .dark: "Dark"
        case .system: "Follow Device"
        }
    }

    private var defaultTabRow: some View {
        let current = store.settings.defaultTab
        return row(
            icon: current == .bets ? "checklist" : "square.grid.2x2",
            title: "Default Tab",
            subtitle: current == .bets ? "Bets" : "Dashboard"
        ) {
            HStack(spacing: 6) {
                segmentButton(icon: "square.grid.2x2", isActive: current == .dashboard) {
                    store.settings.defaultTab = .dashboard
                }
                segmentButton(icon: "checklist", isActive: current == .bets) {
                    store.settings.defaultTab = .bets
                }
            }
        }
    }

    private var trackingModeRow: some View {
        row(
            icon: isUnits ? "number" : "dollarsign",
            title: "Tracking Mode",
            subtitle: isUnits ? "Units" : "Dollars"
        ) {
            HStack(spacing: 6) {
                segmentButton(icon: "dollarsign", isActive: !isUnits) {
                    store.settings.trackingMode = .dollars
                }
                segmentButton(icon: "number", isActive: isUnits) {
                    store.settings.trackingMode = .units
                }
            }
        }
    }

    private var unitSizeRow: some View {
        row(icon: "dollarsign.circle", title: "Unit Size", subtitle: "Dollar value per unit") {
            HStack(spacing: 2) {
                Text("$")
                    .font(.system(size: 14, weight: .semibold))
                    .foregroundStyle(palette.textMuted)
                TextField("", text: $unitSizeText)
                    .keyboardType(.decimalPad)
                    .multilineTextAlignment(.center)
                    .font(.system(size: 14, weight: .semibold))
                    .foregroundStyle(palette.textPrimary)
                    .frame(width: 52)
                    .onSubmit(commitUnitSize)
            }
            .padding(.horizontal, 8)
            .padding(.vertical, 4)
            .background(palette.cardLight, in: .rect(cornerRadius: 8))
            .overlay {
                RoundedRectangle(cornerRadius: 8).strokeBorder(palette.border, lineWidth: 1)
            }
        }
    }

    private func commitUnitSize() {
        if let value = Double(unitSizeText), value > 0 {
            store.settings.unitSize = value
        }
        unitSizeText = Calculations.formatPlain(store.settings.unitSize)
    }

    private func row<Trailing: View>(
        icon: String,
        title: String,
        subtitle: String? = nil,
        @ViewBuilder trailing: () -> Trailing
    ) -> some View {
        HStack {
            HStack(spacing: 12) {
                Image(systemName: icon)
                    .font(.system(size: 16))
                    .foregroundStyle(palette.teal)
                    .frame(width: 22)
                VStack(alignment: .leading, spacing: 1) {
                    Text(title)
                        .font(.system(size: 15, weight: .medium))
                        .foregroundStyle(palette.textPrimary)
                    if let subtitle {
                        Text(subtitle)
                            .font(.system(size: 12))
                            .foregroundStyle(palette.textMuted)
                    }
                }
            }
            Spacer(minLength: 8)
            trailing()
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 14)
    }

    private func segmentButton(icon: String, isActive: Bool, action: @escaping () -> Void) -> some View {
        Button {
            Haptics.light()
            withAnimation(.snappy(duration: 0.2)) { action() }
        } label: {
            Image(systemName: icon)
                .font(.system(size: 14, weight: .semibold))
                .foregroundStyle(isActive ? palette.teal : palette.textMuted)
                .frame(width: 36, height: 32)
                .background(isActive ? palette.background : palette.cardLight, in: .rect(cornerRadius: 9))
                .overlay {
                    RoundedRectangle(cornerRadius: 9)
                        .strokeBorder(isActive ? palette.teal : .clear, lineWidth: 1.5)
                }
                .contentShape(.rect)
        }
        .buttonStyle(.plain)
    }

    private func actionRow(
        icon: String,
        title: String,
        subtitle: String? = nil,
        action: @escaping () -> Void
    ) -> some View {
        Button(action: action) {
            row(icon: icon, title: title, subtitle: subtitle) {
                Image(systemName: "chevron.right")
                    .font(.system(size: 14))
                    .foregroundStyle(palette.textMuted)
            }
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
    }

    private func navigationRow<Destination: View>(
        icon: String,
        title: String,
        subtitle: String,
        @ViewBuilder destination: () -> Destination
    ) -> some View {
        NavigationLink {
            destination()
        } label: {
            row(icon: icon, title: title, subtitle: subtitle) {
                Image(systemName: "chevron.right")
                    .font(.system(size: 14))
                    .foregroundStyle(palette.textMuted)
            }
        }
        .buttonStyle(.plain)
    }

    // MARK: - Import

    private func handleImport(_ result: Result<[URL], Error>) {
        switch result {
        case let .success(urls):
            guard let url = urls.first else { return }
            do {
                // Files picked from the Files app / iCloud are security-scoped.
                let scoped = url.startAccessingSecurityScopedResource()
                defer { if scoped { url.stopAccessingSecurityScopedResource() } }
                // Try a direct read first, then fall back to copying the file
                // into a temp location — the most reliable way to read a
                // security-scoped URL, and it triggers an iCloud download.
                let data: Data
                if let direct = try? Data(contentsOf: url) {
                    data = direct
                } else {
                    let temp = FileManager.default.temporaryDirectory
                        .appendingPathComponent("summr-import-\(UUID().uuidString).json")
                    try FileManager.default.copyItem(at: url, to: temp)
                    data = try Data(contentsOf: temp)
                    try? FileManager.default.removeItem(at: temp)
                }
                // Strip a UTF-8 BOM, which breaks JSON decoding.
                var bytes = data
                if bytes.starts(with: [0xEF, 0xBB, 0xBF]) {
                    bytes.removeFirst(3)
                }
                guard let text = String(data: bytes, encoding: .utf8) else {
                    importAlert = ImportAlert(title: "Import Failed", message: "That file isn't readable text.")
                    return
                }
                let outcome = store.importJSON(text)
                if outcome.imported > 0 {
                    Haptics.success()
                    let extra = outcome.errors.isEmpty ? "" : "\n\n" + outcome.errors.joined(separator: "\n")
                    importAlert = ImportAlert(
                        title: "Import Complete",
                        message: "Successfully imported \(outcome.imported) bet(s).\(extra)"
                    )
                } else {
                    Haptics.warning()
                    importAlert = ImportAlert(
                        title: "Import Failed",
                        message: outcome.errors.joined(separator: "\n")
                    )
                }
            } catch {
                print("[Import] Failed to open picked file: \(error.localizedDescription)")
                importAlert = ImportAlert(
                    title: "Import Failed",
                    message: "Couldn't open that file. Make sure it's downloaded to this device, then try again."
                )
            }

        case .failure:
            importAlert = ImportAlert(title: "Import Failed", message: "Could not open the file picker.")
        }
    }
}

/// Wraps the exported JSON in a share sheet.
private struct ExportShareSheet: View {
    let payload: String

    @Environment(\.palette) private var palette
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            VStack(spacing: 16) {
                Text("Your bet history is ready to share or save.")
                    .font(.system(size: 14))
                    .foregroundStyle(palette.textSecondary)
                    .multilineTextAlignment(.center)

                ShareLink(item: payload) {
                    HStack(spacing: 8) {
                        Image(systemName: "square.and.arrow.up")
                            .font(.system(size: 15, weight: .semibold))
                        Text("Share Export")
                            .font(.system(size: 15, weight: .bold))
                    }
                    .foregroundStyle(.white)
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 14)
                    .background(palette.teal, in: .rect(cornerRadius: 14))
                }

                Spacer()
            }
            .padding(20)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(palette.background)
            .navigationTitle("Export Bets")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Done") { dismiss() }
                        .foregroundStyle(palette.teal)
                }
            }
        }
        .presentationDetents([.height(240)])
    }
}

extension String: @retroactive Identifiable {
    public var id: String { self }
}

extension View {
    /// `alert` variant driven by an optional identifiable payload.
    fileprivate func alert<Item: Identifiable>(
        item: Binding<Item?>,
        content: @escaping (Item) -> Alert
    ) -> some View {
        alert(isPresented: Binding(
            get: { item.wrappedValue != nil },
            set: { if !$0 { item.wrappedValue = nil } }
        )) {
            if let value = item.wrappedValue {
                return content(value)
            }
            return Alert(title: Text(""))
        }
    }
}
